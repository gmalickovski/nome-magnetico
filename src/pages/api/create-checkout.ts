import type { APIRoute } from 'astro';
import { z } from 'zod';
import { createCheckoutSession, type ProductType } from '../../backend/payments/stripe';
import { randomUUID } from 'node:crypto';
import { releaseCouponReservation, reserveCouponUse } from '../../backend/payments/coupon-reservations';
import { supabase } from '../../backend/db/supabase';
import { effectiveResultToPriceInfo, validateAccessCoupon } from '../../backend/payments/prices';
import { getEffectivePriceCore } from '../../backend/pricing/service';
import { effectiveFinalBelowFloor } from '../../backend/pricing/effective-price';
import {
  parseRenewalEtapa,
  RENEWAL_ETAPAS,
  renewalUtmCampaign,
} from '../../backend/payments/renewal';
import { getGaClientIdFromRequest } from '../../backend/analytics/ga4';
import { createPaidCheckoutReference, readPaidCampaignProperties } from '../../backend/analytics/paid-attribution';
import {
  captureServerEvent,
  resolveCheckoutDistinctId,
  sanitizePostHogSessionId,
} from '../../backend/analytics/posthog-server';
import { PRODUCT_TYPES, SELLABLE_PRODUCT_TYPES } from '../../shared/product-labels';
import { logError } from '../../backend/utils/error-logger';
import { captureFluxoException, reportRouteError } from '../../sentry/fluxo';
import { getPublicBaseUrl } from '../../utils/public-url';
import { hasActiveProductSubscription } from '../../backend/db/subscriptions';
import { processTestCheckoutSuccess } from '../../backend/payments/test-checkout-success';
import {
  CHECKOUT_ALREADY_ACTIVE_CODE,
  checkoutAlreadyActiveMessage,
  productAnalysisAppPath,
  shouldBlockCheckoutForActiveProduct,
} from '../../backend/payments/checkout-access';
import { guardConfirmedEmail } from '../../backend/auth/requireConfirmedEmail';
import type { User } from '@supabase/supabase-js';

import { CHAT_CAMINHOS } from '../../shared/analytics-funnel';

const schema = z.object({
  product_type: z.enum(PRODUCT_TYPES),
  couponCode: z.string().optional(),
  ph_distinct_id: z.string().optional(),
  ph_session_id: z.string().trim().max(200).optional(),
  analytics_consent: z.boolean().optional(),
  ads_consent: z.boolean().optional(),
  ph_analytics_consent: z.literal(true).optional(),
  /** DEV-345: caminho do chat; valor fora da lista é ignorado. */
  caminho: z.enum(CHAT_CAMINHOS).optional().catch(undefined),
  renewal: z.union([z.literal(1), z.literal('1'), z.literal(true)]).optional(),
  etapa: z.string().max(32).optional(),
  /** Centavos exibidos na página — se divergir, devolve price_changed antes do Stripe */
  expected_final_cents: z.number().int().positive().optional(),
  chosen_signature: z.string().trim().max(80).optional(),
  analysis_id: z.string().uuid().optional(),
  source: z.enum(['card_pdf', 'paywall_free']).optional(),
  utm_source: z.string().trim().max(64).optional(),
  utm_campaign: z.string().trim().max(64).optional(),
});

const jsonHeaders = { 'Content-Type': 'application/json' };

function json(body: object, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: jsonHeaders });
}

export async function createCheckoutResponse(args: {
  request: Request;
  user: Pick<User, 'id' | 'email' | 'email_confirmed_at'> | null;
  url: URL;
  renewal?: boolean;
  etapa?: string | null;
  // Apenas a rota de renovação passa este contexto depois de validar assinatura e titularidade.
  validatedRenewalToken?: string;
  productType?: ProductType;
}): Promise<Response> {
  const { request, url } = args;
  const user = args.user;

  if (!user) {
    return json({ error: 'Autenticação necessária' }, 401);
  }

  const emailGate = guardConfirmedEmail(user);
  if (emailGate) return emailGate;

  let payload: unknown = {};
  if (!args.productType) {
    try {
      payload = await request.json();
    } catch {
      return json({ error: 'Body inválido' }, 400);
    }
  } else if (request.headers.get('content-type')?.split(';', 1)[0] === 'application/x-www-form-urlencoded') {
    // Renovação usa o POST nativo e o produto continua vindo exclusivamente da intenção validada.
    // Telemetria inválida ou indisponível nunca deve impedir a cobrança.
    try {
      const form = await request.formData();
      const consent = form.get('analytics_consent') === '1' ? { analytics_consent: true } : {};
      payload = consent;
      const distinctId = form.get('ph_distinct_id');
      if (form.get('ph_analytics_consent') === '1' && typeof distinctId === 'string') {
        payload = {
          ...consent,
          ph_analytics_consent: true,
          ph_distinct_id: resolveCheckoutDistinctId({ phDistinctId: distinctId, analyticsConsent: true }),
          ph_session_id: sanitizePostHogSessionId(form.get('ph_session_id')),
        };
      }
    } catch { /* POST de renovação funciona sem telemetria. */ }
  }

  const payloadObject =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const queryEtapa = url.searchParams.get('etapa');
  const queryRenewal = url.searchParams.get('renewal') === '1';
  const merged = {
    ...payloadObject,
    ...(queryEtapa && queryEtapa.trim() ? { etapa: queryEtapa } : {}),
    ...(queryRenewal ? { renewal: '1' as const } : {}),
    ...(args.productType ? { product_type: args.productType } : {}),
    ...(args.renewal ? { renewal: '1' as const } : {}),
    ...(args.etapa && args.etapa.trim() ? { etapa: args.etapa } : {}),
  };

  const parsed = schema.safeParse(merged);
  if (!parsed.success) {
    return json({ error: 'Produto inválido' }, 400);
  }

  const {
    product_type,
    couponCode,
    expected_final_cents: expectedFinalCents,
    chosen_signature: rawChosenSignature,
    analysis_id: rawAnalysisId,
    source: rawSource,
    utm_source: rawUtmSource,
    utm_campaign: rawUtmCampaign,
  } = parsed.data;
  const chosenSignature = rawChosenSignature?.trim() ? rawChosenSignature.trim().slice(0, 80) : undefined;
  const chatSource = rawSource;
  const isFromAppChat = Boolean(chatSource || rawUtmSource === 'app_chat');

  let verifiedAnalysisId: string | undefined;
  if (rawAnalysisId) {
    try {
      const { data: ownedAnalysis } = await supabase
        .from('analyses')
        .select('id')
        .eq('id', rawAnalysisId)
        .eq('user_id', user.id)
        .maybeSingle();
      if (ownedAnalysis?.id) {
        verifiedAnalysisId = ownedAnalysis.id;
      }
    } catch {
      verifiedAnalysisId = undefined;
    }
  }
  const isRenewal =
    args.renewal === true ||
    queryRenewal ||
    parsed.data.renewal === 1 ||
    parsed.data.renewal === '1' ||
    parsed.data.renewal === true;

  if (!isRenewal && !(SELLABLE_PRODUCT_TYPES as readonly string[]).includes(product_type)) {
    return json({ error: 'Produto inválido' }, 400);
  }

  const etapaInput = parsed.data.etapa?.trim() ?? '';
  const etapa = etapaInput ? parseRenewalEtapa(etapaInput) : null;
  if (isRenewal && etapaInput && !etapa) {
    console.error('[create-checkout] Etapa de renovação inválida:', {
      etapa: etapaInput,
      allowed: RENEWAL_ETAPAS,
      userId: user.id,
    });
    return json(
      {
        error:
          'Este link de renovação expirou ou não é válido. Você pode renovar seu acesso direto pela página de compra.',
      },
      400,
    );
  }

  const phDistinctId = resolveCheckoutDistinctId({
    phDistinctId: parsed.data.ph_distinct_id,
    analyticsConsent: parsed.data.analytics_consent !== false && parsed.data.ph_analytics_consent,
  });
  const phSessionId = phDistinctId ? sanitizePostHogSessionId(parsed.data.ph_session_id) : undefined;
  const baseUrl = getPublicBaseUrl();

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_test, test_ends_at')
    .eq('id', user.id)
    .single();

  const isAdmin = profile?.role === 'admin';
  const isTest =
    profile?.is_test === true &&
    (profile.test_ends_at === null || new Date(profile.test_ends_at) > new Date());

  const hasActiveProduct = await hasActiveProductSubscription(user.id, product_type);
  if (shouldBlockCheckoutForActiveProduct(isRenewal, hasActiveProduct)) {
    const redirectUrl = productAnalysisAppPath(product_type);
    return json(
      {
        error: checkoutAlreadyActiveMessage(product_type),
        code: CHECKOUT_ALREADY_ACTIVE_CODE,
        redirectUrl,
      },
      409,
    );
  }

  if (isAdmin || isTest) {
    const stripeSessionId = `bypass_${isAdmin ? 'admin' : 'test'}_${Date.now()}`;
    await processTestCheckoutSuccess({
      userId: user.id,
      productType: product_type,
      stripeSessionId,
      purchaseKind: isRenewal ? 'renewal' : 'new',
      amountPaid: 0,
    });

    if (isFromAppChat && (chosenSignature || verifiedAnalysisId || chatSource)) {
      try {
        await supabase.from('chat_checkout_choices').upsert(
          {
            user_id: user.id,
            analysis_id: verifiedAnalysisId ?? null,
            chosen_signature: chosenSignature ?? null,
            source: chatSource ?? null,
            stripe_session_id: stripeSessionId,
          },
          { onConflict: 'stripe_session_id', ignoreDuplicates: true },
        );
      } catch (err) {
        console.error('[create-checkout] Falha ao gravar chat_checkout_choices no bypass:', err);
      }
    }

    const bypassRedirect =
      isFromAppChat && product_type === 'nome_social'
        ? '/app/analise/nome-social?checkout=success&produto=nome_social&resume=1'
        : '/app?acesso=liberado';
    return json({ bypass: true, redirectUrl: bypassRedirect }, 200);
  }

  let couponReservationId: string | undefined;
  try {
    let couponValidation = null;
    if (couponCode?.trim() && !isRenewal) {
      couponValidation = await validateAccessCoupon({
        couponCode,
        productType: product_type,
        userId: user.id,
        userEmail: user.email,
      });
      if (!couponValidation) {
        reportRouteError('checkout', new Error('checkout_coupon_validation_unavailable'), {
          rota: '/api/create-checkout',
          fase: 'validar_cupom',
          produto: product_type,
          status_http: 503,
        });
        return json({ error: 'Não foi possível validar o cupom. Tente novamente.' }, 503);
      }
      if (!couponValidation.valid) {
        return json({ error: couponValidation.error ?? 'Cupom inválido ou expirado' }, 400);
      }
    }

    let effective;
    try {
      effective = await getEffectivePriceCore({
        productType: product_type,
        couponValidation,
        renewalTablePrice: isRenewal,
        requireCatalog: true,
        requirePromotion: !!couponValidation,
      });
    } catch (err) {
      console.error('[create-checkout] Falha ao calcular preço:', err);
      reportRouteError('checkout', new Error('checkout_price_calculation_failed'), {
        rota: '/api/create-checkout',
        fase: 'calcular_preco',
        produto: product_type,
        status_http: 503,
      });
      return json({ error: couponValidation ? 'Não foi possível validar o cupom. Tente novamente.' : 'Não foi possível calcular o preço. Tente novamente.' }, 503);
    }

    if (effectiveFinalBelowFloor(effective.final_cents, effective.min_cents)) {
      return json({ error: 'Preço abaixo do mínimo permitido para este produto.' }, 400);
    }

    if (
      typeof expectedFinalCents === 'number' &&
      expectedFinalCents !== effective.final_cents
    ) {
      return json(
        {
          price_changed: true,
          message: 'O valor foi atualizado desde que você abriu a página.',
          pricing: effectiveResultToPriceInfo(effective),
          effective,
        },
        200,
      );
    }

    const unitAmount = effective.final_cents;
    if (!isRenewal && couponCode?.trim() && effective.discountSource === 'none') {
      return json({ error: 'Cupom inválido ou expirado' }, 400);
    }

    const campaign = isRenewal && etapa ? renewalUtmCampaign(etapa) : undefined;
    const renewalParams = new URLSearchParams();
    if (etapa) {
      renewalParams.set('etapa', etapa);
      if (args.renewal && args.validatedRenewalToken) {
        renewalParams.set('r', args.validatedRenewalToken);
      }
    }
    const renewalQuery = renewalParams.size ? `?${renewalParams}` : '';
    const isLegacyChatUtm = rawUtmSource === 'app_chat';
    const resolvedUtmCampaign = campaign ?? (isLegacyChatUtm ? undefined : rawUtmCampaign || undefined);
    const resolvedUtmSource = campaign ? 'brevo' : isLegacyChatUtm ? undefined : rawUtmSource || undefined;
    const resolvedUtmMedium = campaign ? 'email' : undefined;
    const successUrl =
      isFromAppChat && product_type === 'nome_social'
        ? `${baseUrl}/app?checkout=success&produto=nome_social&resume=1`
        : `${baseUrl}/app?checkout=success&produto=${product_type}`;

    if (effective.discountSource === 'coupon' && couponValidation?.accessCodeId) {
      couponReservationId = randomUUID();
      const reservation = await reserveCouponUse({
        reservationId: couponReservationId,
        accessCodeId: couponValidation.accessCodeId,
        userId: user.id,
        userEmail: user.email,
        productType: product_type,
      });
      if (!reservation) {
        return json({ error: 'Este cupom está em uso ou não está mais disponível para esta compra.' }, 409);
      }
      couponReservationId = reservation;
    }

    // O cookie HttpOnly pode sobreviver a uma revogação que recebeu 429/503.
    const allowPaid = !isRenewal && parsed.data.analytics_consent && parsed.data.ads_consent;
    const paidAttributionRef = allowPaid ? await createPaidCheckoutReference(request) : undefined;
    const gaClientId = !paidAttributionRef && parsed.data.analytics_consent
      ? getGaClientIdFromRequest(request)
      : undefined;
    const session = await createCheckoutSession({
      userId: user.id,
      userEmail: user.email ?? '',
      productType: product_type,
      unitAmount,
      baseCents: effective.base_cents,
      promoId: effective.promo_id,
      discountSource: effective.discountSource,
      successUrl,
      cancelUrl: isRenewal
        ? `${baseUrl}/app/renovar${renewalQuery}`
        : `${baseUrl}/comprar?checkout=cancel`,
      singleUseCheckout: couponValidation?.singleUseCheckout,
      couponCode: couponReservationId ? couponValidation?.code : undefined,
      couponReservationId,
      gaClientId,
      gaAnalyticsConsent: Boolean(gaClientId),
      paidAttributionRef,
      phDistinctId,
      phSessionId,
      phCaminho: phDistinctId ? parsed.data.caminho : undefined,
      purchaseKind: isRenewal ? 'renewal' : 'new',
      utmCampaign: resolvedUtmCampaign,
      utmSource: resolvedUtmSource,
      utmMedium: resolvedUtmMedium,
      chosenSignature,
      analysisId: verifiedAnalysisId,
      source: chatSource,
    });

    if (couponReservationId && !session.url) {
      throw new Error('Stripe não devolveu uma URL de checkout para a reserva');
    }
    if (phDistinctId && session.url) {
      await captureServerEvent({
        distinctId: phDistinctId,
        event: 'checkout_started',
        sessionId: phSessionId,
        properties: {
          ...(allowPaid ? await readPaidCampaignProperties(request) : {}),
          product_type,
          stripe_session_id: session.id,
          base_cents: effective.base_cents,
          final_cents: effective.final_cents,
          promo_id: effective.promo_id ?? '',
          promo_code: isRenewal ? '' : effective.promoCode ?? couponCode?.trim() ?? '',
          discount_source: effective.discountSource,
          currency: 'BRL',
          value: Number((effective.final_cents / 100).toFixed(2)),
          deprecated: true,
          replaced_by: 'begin_checkout',
        },
      }).catch((err) => console.error('[create-checkout] PostHog checkout_started:', err));
    }

    return json({ url: session.url, final_cents: unitAmount, base_cents: effective.base_cents }, 200);
  } catch (err: unknown) {
    // Sem resposta de sucesso, o cliente ainda não recebeu a URL do Stripe.
    if (couponReservationId) {
      await releaseCouponReservation(couponReservationId).catch((releaseError) => {
        captureFluxoException('checkout', releaseError);
      });
    }
    const stripeErr = err as { statusCode?: number; code?: string; type?: string; message?: string; param?: string };
    console.error('[create-checkout] Erro:', {
      statusCode: stripeErr.statusCode,
      type: stripeErr.type,
      code: stripeErr.code,
      param: stripeErr.param,
      message: stripeErr.message,
    });

    if (stripeErr.statusCode === 400) {
      const couponCodes = ['coupon_not_applicable', 'promotion_code_minimum_amount_not_met', 'resource_missing'];
      const isCouponError =
        couponCodes.includes(stripeErr.code ?? '') ||
        stripeErr.param === 'discounts' ||
        stripeErr.param === 'coupon' ||
        stripeErr.param === 'promotion_code';

      if (isCouponError) {
        return json(
          { error: 'Cupom inválido ou incompatível com este produto. Tente outro código.' },
          400,
        );
      }
    }

    captureFluxoException('checkout', err, {
      status_http: stripeErr.statusCode ?? null,
      codigo_erro: stripeErr.code ?? null,
    });

    await logError({
      type: 'checkout_stripe',
      severity: 'critical',
      userId: user.id,
      message: stripeErr.message ?? 'Erro desconhecido ao criar sessão Stripe',
      sentry: false, // já reportado por captureFluxoException acima
      details: {
        statusCode: stripeErr.statusCode,
        stripeType: stripeErr.type,
        stripeCode: stripeErr.code,
        param: stripeErr.param,
      },
    });

    return json({ error: 'Erro ao criar sessão de pagamento' }, 500);
  }
}

export const POST: APIRoute = async ({ request, locals, url }) => {
  return createCheckoutResponse({
    request,
    user: locals.user,
    url,
  });
};
