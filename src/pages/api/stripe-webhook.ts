import type { APIRoute } from 'astro';
import type Stripe from 'stripe';
import { readServerEnv } from '../../backend/env/runtime';
import { buildPaymentConfirmedPayload } from '../../backend/notifications/payment-confirmed-payload';
import { constructWebhookEvent, createCheckoutSession, PRODUCT_NAMES, stripe } from '../../backend/payments/stripe';
import { resolvePaidCheckoutMethods } from '../../backend/payments/checkout-payment-method';
import { confirmCouponReservation, releaseCouponReservation } from '../../backend/payments/coupon-reservations';
import { getEffectivePriceCore } from '../../backend/pricing/service';
import {
  failedPaymentDeduplicator,
  isValidHttpsCheckoutUrl,
  hasNoConcatenatedUtm,
  MOTIVO_CART_ABANDONED,
  paymentFailedDisplayFirstName,
  resolvePaymentMethodFromIntent,
} from '../../backend/payments/cart-recovery';
import {
  emitCartAbandonedIfEligible,
  isRecoveryCheckout,
} from '../../backend/payments/cart-recovery-emit';
import {
  createSubscription,
  refundSubscription,
  getSubscriptionByPaymentIntent,
} from '../../backend/db/subscriptions';
import { getProfile } from '../../backend/db/users';
import { notify, publishAccessAttributes } from '../../backend/notifications/notify';
import { recordAccessCouponUse } from '../../backend/payments/prices';
import type { ProductType } from '../../backend/payments/stripe';
import { confirmEmailAfterPayment } from '../../backend/auth/confirmEmail';
import {
  captureServerEvent,
  posthogEventUuid,
  resolveCheckoutDistinctId,
} from '../../backend/analytics/posthog-server';
import { sendGa4Purchase } from '../../backend/analytics/ga4-mp';
import { paidAttributionEnabled } from '../../backend/analytics/paid-attribution';
import { drainPurchaseDeliveries, enqueuePurchase } from '../../backend/analytics/purchase-delivery';
import { parsePurchaseKind } from '../../backend/payments/renewal';
import { captureFluxoException } from '../../sentry/fluxo';
import { invalidateUserSubscriptionsCache } from '../../backend/cache/memo';
import { buildDashboardRefundPayload, isAppInitiatedRefund } from '../../backend/payments/refund-notify';
import { getPublicBaseUrl } from '../../utils/public-url';
import { productAnalysisAppPath } from '../../backend/payments/checkout-access';
import { shouldNotifyAdminSlackForProvider } from '../../backend/payments/admin-slack';
import { supabase } from '../../backend/db/supabase';
import { parseChatCheckoutMetadata } from '../../backend/payments/chat-checkout-metadata';
import { notifyStripeChargeback } from '../../backend/payments/chargeback';
import { parseChatCaminho } from '../../shared/analytics-funnel';

export const POST: APIRoute = async ({ request }) => {
  const signature = request.headers.get('stripe-signature');
  if (!signature) {
    return new Response('Assinatura ausente', { status: 400 });
  }

  const body = await request.text();

  let event: Stripe.Event;
  try {
    event = constructWebhookEvent(body, signature);
  } catch (err) {
    console.error('[stripe-webhook] Assinatura inválida:', err);
    return new Response('Assinatura inválida', { status: 400 });
  }

  // Log estruturado de todo evento recebido (tipo e id), sem PII
  console.log(
    JSON.stringify({
      scope: 'stripe-webhook',
      event_type: event.type,
      event_id: event.id,
    }),
  );

  async function resolveRecoveryCheckoutUrl(params: {
    userId: string;
    userEmail: string;
    productType: ProductType;
    unitAmount: number;
    baseCents?: number;
    promoId?: string | null;
    discountSource?: 'none' | 'promotion' | 'coupon';
    couponCode?: string;
    chosenSignature?: string;
    analysisId?: string;
    source?: 'card_pdf' | 'paywall_free';
  }): Promise<string | null> {
    const baseUrl = getPublicBaseUrl();
    try {
      // O checkout anterior pode ter liberado a reserva. A recuperação usa o preço vigente.
      const pricing = params.discountSource === 'coupon' || params.couponCode
        ? await getEffectivePriceCore({ productType: params.productType })
        : null;
      const session = await createCheckoutSession({
        userId: params.userId,
        userEmail: params.userEmail,
        productType: params.productType,
        unitAmount: pricing ? pricing.final_cents : params.unitAmount,
        baseCents: pricing ? pricing.base_cents : params.baseCents,
        promoId: pricing ? pricing.promo_id : params.promoId,
        discountSource: pricing ? pricing.discountSource : params.discountSource,
        successUrl: `${baseUrl}/obrigado?session_id={CHECKOUT_SESSION_ID}&produto=${params.productType}`,
        cancelUrl: `${baseUrl}/comprar?checkout=cancel`,
        chosenSignature: params.chosenSignature,
        analysisId: params.analysisId,
        source: params.source,
        recovery: true,
      });

      const url = session.url ?? null;
      if (url && isValidHttpsCheckoutUrl(url) && hasNoConcatenatedUtm(url)) {
        return url;
      }
      return null;
    } catch (err) {
      console.error('[stripe-webhook] Erro ao gerar nova sessão para recuperação:', err);
      return null;
    }
  }

  // Tipo base para sessões de checkout
  type CheckoutSession = {
    metadata?: {
      user_id?: string;
      product_type?: string;
      coupon_code?: string;
      coupon_reservation_id?: string;
      base_cents?: string;
      final_cents?: string;
      promo_id?: string;
      ga_client_id?: string;
      ga_analytics_consent?: string;
      paid_attribution_ref?: string;
      ph_distinct_id?: string;
      ph_session_id?: string;
      ph_caminho?: string;
      ph_analytics_consent?: string;
      purchase_kind?: string;
      chosen_signature?: string;
      analysis_id?: string;
      source?: string;
      discount_source?: string;
      recovery?: string;
    };
    id: string;
    payment_intent?: string | { id: string } | null;
    amount_total?: number | null;
    currency?: string;
    customer_email?: string;
    customer_details?: { email?: string | null } | null;
    status?: Stripe.Checkout.Session.Status | null;
    payment_status?: string;
    payment_method_types?: string[] | null;
  };

  /**
   * PostHog do checkout. Não lança e não altera a liberação de acesso.
   * purchase só entra pelos ramos pagos; o uuid é determinístico por evento + sessão.
   */
  async function captureCheckoutPostHog(
    eventName: 'purchase' | 'payment_confirmed' | 'checkout_error' | 'checkout_abandoned',
    session: CheckoutSession,
    paymentMethod?: string,
  ): Promise<void> {
    try {
      const distinctId = resolveCheckoutDistinctId({
        phDistinctId: session.metadata?.ph_distinct_id,
        analyticsConsent: session.metadata?.ph_analytics_consent === '1',
      });

      if (!distinctId) {
        return;
      }

      // Com snapshot, a permissão do checkout pode ter sido revogada antes do Pix.
      // Os eventos legados também precisam respeitar o consent_epoch atual.
      const checkoutId = session.metadata?.paid_attribution_ref;
      if (checkoutId) {
        if (!paidAttributionEnabled()) return;
        const { data: context, error } = await supabase.rpc('nm_paid_delivery_context', {
          p_checkout_id: checkoutId,
          p_paid_at: new Date(event.created * 1000).toISOString(),
        });
        if (error || !context) return;
      }

      const product = session.metadata?.product_type?.trim() || undefined;
      const plan =
        product && product in PRODUCT_NAMES ? PRODUCT_NAMES[product as ProductType] : product;
      const cents = typeof session.amount_total === 'number' ? session.amount_total : 0;
      const metaBase = session.metadata?.base_cents ? Number(session.metadata.base_cents) : null;
      const metaFinal = session.metadata?.final_cents ? Number(session.metadata.final_cents) : null;
      const properties: Record<string, string | number | boolean> = {
        value: Number((cents / 100).toFixed(2)),
        currency: (session.currency || 'brl').toUpperCase(),
        session_id: session.id,
        stripe_session_id: session.id,
        base_cents: metaBase ?? cents,
        final_cents: metaFinal ?? cents,
        promo_id: session.metadata?.promo_id ?? '',
        promo_code: session.metadata?.coupon_code ?? '',
      };
      if (paymentMethod) properties.payment_method = paymentMethod;
      const caminho = parseChatCaminho(session.metadata?.ph_caminho);
      if (caminho) properties.caminho = caminho;
      if (product) {
        properties.product = product;
        properties.product_type = product;
      }
      if (plan) properties.plan = plan;
      if (eventName === 'payment_confirmed') {
        properties.deprecated = true;
        properties.replaced_by = 'purchase';
      }
      if (eventName === 'purchase') {
        properties.purchase_kind = parsePurchaseKind(session.metadata?.purchase_kind);
        const parsedChatMeta = parseChatCheckoutMetadata(session.metadata);
        if (parsedChatMeta?.source) {
          properties.source = parsedChatMeta.source;
        }
      }

      await captureServerEvent({
        distinctId,
        event: eventName,
        properties,
        sessionId: session.metadata?.ph_session_id,
        uuid: posthogEventUuid(eventName, session.id),
      });
    } catch (err) {
      console.error('[stripe-webhook] Falha ao enviar PostHog:', eventName, err);
    }
  }

  let accessPersistenceFailedSessionId: string | undefined;

  /**
   * Processa pagamento confirmado: cria subscription, notifica usuário e sistemas.
   * Reutilizado por checkout.session.completed (cartão) e async_payment_succeeded (PIX).
   */
  async function processPaymentSuccess(
    session: CheckoutSession,
    paymentMethod: 'card' | 'pix' | null,
    confirmedPaymentMethod: 'card' | 'pix' | null,
  ): Promise<void> {
    const userId = session.metadata?.user_id;
    const productType = session.metadata?.product_type as ProductType;

    if (!userId || !productType) {
      console.error('[stripe-webhook] Metadados ausentes na sessão');
      return;
    }

    const paymentIntentId =
      typeof session.payment_intent === 'string'
        ? session.payment_intent
        : session.payment_intent?.id;

    const purchaseKind = parsePurchaseKind(session.metadata?.purchase_kind);
    const { subscription, created } = await createSubscription({
      userId,
      productType,
      stripeSessionId: session.id,
      stripePaymentIntentId: paymentIntentId,
      amountPaid: session.amount_total ?? undefined,
      currency: session.currency ?? 'brl',
      purchaseKind,
    }).catch((err: unknown) => {
      // Uma entrega aceita pelo Stripe não deve esconder uma falha antes do
      // acesso durável. Não vincular esse retry à atribuição de marketing.
      accessPersistenceFailedSessionId = session.id;
      throw err;
    });
    invalidateUserSubscriptionsCache(userId);
    // Repare a escolha e a confirmação de e-mail mesmo se a compra já existir.
    const chatChoice = parseChatCheckoutMetadata(session.metadata);
    if (chatChoice) {
      try {
        const { error: choiceErr } = await supabase
          .from('chat_checkout_choices')
          .upsert(
            {
              user_id: userId,
              analysis_id: chatChoice.analysisId,
              chosen_signature: chatChoice.chosenSignature,
              source: chatChoice.source,
              stripe_session_id: session.id,
            },
            { onConflict: 'stripe_session_id', ignoreDuplicates: true },
          );
        if (choiceErr) {
          console.error('[stripe-webhook] Falha ao gravar chat_checkout_choices:', choiceErr);
        }
      } catch (err) {
        console.error('[stripe-webhook] Erro ao gravar chat_checkout_choices:', err);
      }
    }

    await confirmEmailAfterPayment(userId);

    // Não repita os efeitos reservados à primeira gravação da compra.
    if (!created) {
      console.log('[stripe-webhook] Sessão já processada:', session.id);
      return;
    }

    // Falha no Brevo não interrompe o resto.
    try {
      await publishAccessAttributes({
        event: 'marketing.payment_confirmed',
        origem: 'compra',
        userId,
        productType,
        subscription,
      });
    } catch (err) {
      console.error('[stripe-webhook] Falha ao enviar atributos de acesso:', err);
    }

    if (!session.metadata?.coupon_reservation_id) {
      await recordAccessCouponUse({
        couponCode: session.metadata?.coupon_code,
        userId,
        userEmail: session.customer_email,
        productType,
      }).catch((err) => console.error('[stripe-webhook] Falha ao registrar cupom:', err));
    }

    if (paymentMethod && session.amount_total && session.amount_total > 0) {
      await captureCheckoutPostHog('payment_confirmed', session, paymentMethod);
      if (!session.metadata?.paid_attribution_ref) {
        await captureCheckoutPostHog('purchase', session, paymentMethod);
        const legacyGaClientId = session.metadata?.ga_client_id;
        const canSendLegacyGa = session.metadata?.ga_analytics_consent === '1';
        if (legacyGaClientId && canSendLegacyGa) {
          const value = session.amount_total / 100;
          await sendGa4Purchase({
            clientId: legacyGaClientId,
            transactionId: session.id,
            value,
            currency: (session.currency || 'BRL').toUpperCase(),
            items: [{ item_id: productType, item_name: PRODUCT_NAMES[productType], price: value }],
            paidAt: new Date(event.created * 1000),
            paymentProvider: 'stripe',
            productType,
            purchaseKind,
          });
        }
      }
    }

    const profile = await getProfile(userId);
    const baseUrl = getPublicBaseUrl();
    const accessUrl = `${baseUrl}${productAnalysisAppPath(productType)}`;

    // Único envio ao n8n: notify() monta o envelope { event, payload, timestamp } com Authorization.
    const paymentPayload = buildPaymentConfirmedPayload({
      session,
      profile,
      userId,
      productType,
      productName: PRODUCT_NAMES[productType],
      accessUrl,
      paymentIntentId,
      paymentMethod: confirmedPaymentMethod,
    });

    if (paymentPayload) {
      const paymentConfirmedOk = await notify('payment.confirmed', paymentPayload);
      if (!paymentConfirmedOk) {
        console.error(
          JSON.stringify({
            scope: 'stripe-webhook',
            event: 'payment.confirmed',
            ok: false,
            userId,
            productType,
            stripeSessionId: session.id,
          }),
        );
        captureFluxoException('notify_transacional', new Error('payment.confirmed_notify_failed'), {
          product_type: productType,
        });
      }
    } else {
      console.error(
        JSON.stringify({
          scope: 'stripe-webhook',
          event: 'payment.confirmed',
          ok: false,
          reason: 'no_recipient_email',
          userId,
          stripeSessionId: session.id,
        }),
      );
    }

    if (shouldNotifyAdminSlackForProvider(subscription.payment_provider)) {
      const adminNotifyOk = await notify('admin.new_payment', {
        userId,
        productType,
        amount: session.amount_total ?? undefined,
      });
      if (!adminNotifyOk) {
        console.warn(
          JSON.stringify({
            scope: 'stripe-webhook',
            event: 'admin.new_payment',
            ok: false,
            userId,
            productType,
          }),
        );
      }
    }

  }

  async function recordPaidConversion(session: CheckoutSession, paymentMethod: 'card' | 'pix') {
    const checkoutId = session.metadata?.paid_attribution_ref;
    const product = session.metadata?.product_type as ProductType | undefined;
    const userId = session.metadata?.user_id;
    const amountCents = session.amount_total;
    if (!paidAttributionEnabled() || !checkoutId || !product || !userId ||
        session.payment_status !== 'paid' || !amountCents || amountCents <= 0) return;

    // O snapshot pode conter só GA4. Não substitua um SDK ausente pela conta do comprador.
    const anonymousId = resolveCheckoutDistinctId({
      phDistinctId: session.metadata?.ph_distinct_id,
      analyticsConsent: session.metadata?.ph_analytics_consent === '1',
    });
    const distinctId = anonymousId && /^[a-zA-Z0-9_-]{1,200}$/.test(anonymousId) ? anonymousId : undefined;
    const source = parseChatCheckoutMetadata(session.metadata)?.source ?? undefined;
    // Roda também na reentrega se a primeira gravação falhou após criar o acesso.
    await enqueuePurchase(session.id, checkoutId, new Date(event.created * 1000), {
      distinctId,
      paymentMethod,
      product,
      amountCents,
      currency: (session.currency || 'BRL').toUpperCase(),
      kind: parsePurchaseKind(session.metadata?.purchase_kind),
      source,
      baseCents: Number(session.metadata?.base_cents) || undefined,
      finalCents: Number(session.metadata?.final_cents) || undefined,
    });
    try {
      await drainPurchaseDeliveries(session.id);
    } catch {
      console.warn('[paid-attribution] Conversão salva para reenvio');
    }
  }

  try {
    if (
      event.type === 'checkout.session.completed' ||
      event.type === 'checkout.session.async_payment_succeeded' ||
      event.type === 'checkout.session.async_payment_failed'
    ) {
      const session = event.data.object as CheckoutSession;
      const reservationId = session.metadata?.coupon_reservation_id;
      if (reservationId) {
        try {
          if (event.type === 'checkout.session.async_payment_failed') {
            await releaseCouponReservation(reservationId);
          } else if (event.type === 'checkout.session.async_payment_succeeded' || session.payment_status !== 'unpaid') {
            await confirmCouponReservation(reservationId, session.id);
          }
        } catch (err) {
          captureFluxoException('stripe_webhook', err, { tipo_evento: event.type });
          return new Response('Falha temporária ao atualizar reserva de cupom', { status: 503 });
        }
      }
    }

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as CheckoutSession;

        // PIX: payment_status = 'unpaid' enquanto aguarda confirmação bancária.
        // O acesso só é liberado em checkout.session.async_payment_succeeded.
        if (session.payment_status === 'unpaid') {
          console.log('[stripe-webhook] PIX pendente — aguardando async_payment_succeeded', session.id);
          break;
        }

        // paid → liberar acesso imediatamente. Normalmente cartão, mas o Pix pago com o
        // cliente na página também chega aqui já paid (DEV-356): o método vem do PaymentIntent.
        // Outros status síncronos (ex.: no_payment_required) seguem liberando acesso,
        // mas o purchase só sai quando o pagamento está paid.
        const paidMethod = session.payment_status === 'paid'
          ? await resolvePaidCheckoutMethods(session, (id) =>
              stripe.paymentIntents.retrieve(id, { expand: ['payment_method'] }))
          : null;
        await processPaymentSuccess(session, paidMethod?.analyticsMethod ?? null, paidMethod?.confirmedMethod ?? null);
        if (paidMethod) await recordPaidConversion(session, paidMethod.analyticsMethod);
        break;
      }

      // PIX confirmado pelo banco → liberar acesso
      case 'checkout.session.async_payment_succeeded': {
        const session = event.data.object as CheckoutSession;
        console.log('[stripe-webhook] PIX confirmado:', session.id);
        await processPaymentSuccess(session, 'pix', 'pix');
        await recordPaidConversion(session, 'pix');
        break;
      }

      // PIX expirou ou falhou → notificar usuário e emitir cart.abandoned
      case 'checkout.session.async_payment_failed': {
        const session = event.data.object as CheckoutSession;
        if (isRecoveryCheckout(session.metadata)) {
          console.log(
            JSON.stringify({
              scope: 'stripe-webhook',
              event_type: 'checkout.session.async_payment_failed',
              event_id: event.id,
              action: 'skip_recovery_loop',
              session_id: session.id,
            }),
          );
          await captureCheckoutPostHog('checkout_error', session, 'pix');
          break;
        }
        const userId = session.metadata?.user_id;
        const failedProductType = (session.metadata?.product_type ?? 'nome_social') as ProductType;
        const paymentIntentId = typeof session.payment_intent === 'string'
          ? session.payment_intent
          : session.payment_intent?.id;
        const paymentId = paymentIntentId || session.id;

        if (failedPaymentDeduplicator.shouldProcess([session.id, paymentIntentId, userId ? `${userId}:${failedProductType}` : null])) {
          if (userId) {
            const profile = await getProfile(userId);
            if (profile) {
              const amountCents = typeof session.amount_total === 'number' ? session.amount_total : undefined;
              await notify('payment.failed', {
                email: profile.email,
                firstName: paymentFailedDisplayFirstName(profile),
                productType: failedProductType,
                productName: PRODUCT_NAMES[failedProductType] ?? 'Nome Social',
                reason_type: 'expired',
                payment_id: paymentId,
                reason: 'pix_expired',
                payment_method: 'pix',
                amount: amountCents,
                user_id: userId,
              });

              await emitCartAbandonedIfEligible({
                userId,
                productType: failedProductType,
                profile,
                paymentId,
                reasonType: 'expired',
                paymentMethod: 'pix',
                motivo: MOTIVO_CART_ABANDONED.pix_expired,
                sessionMetadata: session.metadata,
                amountTotalCents: session.amount_total,
                resolveRecoveryCheckoutUrl,
              });
            }
          }
        }
        await captureCheckoutPostHog('checkout_error', session, 'pix');
        break;
      }

      // Sessão expirou sem pagamento (cliente abandonou o Checkout).
      case 'checkout.session.expired': {
        const session = event.data.object as CheckoutSession;
        if (session.status !== 'expired' || session.payment_status !== 'unpaid') break;
        const reservationId = session.metadata?.coupon_reservation_id;
        if (reservationId) {
          try {
            await releaseCouponReservation(reservationId);
          } catch (err) {
            captureFluxoException('stripe_webhook', err, { tipo_evento: event.type });
            return new Response('Falha temporária ao atualizar reserva de cupom', { status: 503 });
          }
        }

        // Habilitar a entrega de expiração no Stripe só libera reservas por padrão.
        // Recuperação e analytics são uma operação separada, com consentimento próprio.
        if (readServerEnv('STRIPE_EXPIRED_CART_RECOVERY_ENABLED') !== '1') break;

        if (isRecoveryCheckout(session.metadata)) {
          console.log(
            JSON.stringify({
              scope: 'stripe-webhook',
              event_type: 'checkout.session.expired',
              event_id: event.id,
              action: 'skip_recovery_loop',
              session_id: session.id,
            }),
          );
          await captureCheckoutPostHog('checkout_abandoned', session);
          break;
        }

        const userId = session.metadata?.user_id;
        const failedProductType = (session.metadata?.product_type ?? 'nome_social') as ProductType;
        const paymentIntentId = typeof session.payment_intent === 'string'
          ? session.payment_intent
          : session.payment_intent?.id;
        const paymentId = session.id;

        // Ponto 5 da revisão: emissão de cart.abandoned é exclusiva para nome_social
        // Ponto 3: não emitir se o usuário já tem assinatura ativa no mesmo produto
        if (failedPaymentDeduplicator.shouldProcess([session.id, paymentIntentId, userId ? `${userId}:${failedProductType}` : null])) {
          if (userId) {
            const profile = await getProfile(userId);
            if (profile) {
              await emitCartAbandonedIfEligible({
                userId,
                productType: failedProductType,
                profile,
                paymentId,
                reasonType: 'expired',
                motivo: MOTIVO_CART_ABANDONED.checkout_expired,
                sessionMetadata: session.metadata,
                amountTotalCents: session.amount_total,
                resolveRecoveryCheckoutUrl,
              });
            }
          }
        }
        await captureCheckoutPostHog('checkout_abandoned', session);
        break;
      }

      case 'charge.dispute.created': {
        try {
          await notifyStripeChargeback(event);
        } catch {
          const error = new Error('chargeback_dispatch_failed');
          captureFluxoException('stripe_webhook', error, { tipo_evento: event.type });
          return new Response('Falha temporária no envio do alerta', { status: 503 });
        }
        break;
      }

      // Reembolso manual feito diretamente no Dashboard Stripe.
      case 'charge.refunded': {
        const charge = event.data.object as {
          payment_intent?: string | null;
          amount_refunded?: number | null;
          amount_captured?: number | null;
          captured?: boolean;
          refunded?: boolean;
          refunds?: { data?: Array<{ id: string; metadata?: Record<string, string> | null }> };
        };
        // Stripe inclui reembolsos parciais neste evento. Compare com o valor capturado,
        // não com o autorizado: são diferentes quando houve captura parcial.
        if (charge.captured === true && charge.refunded === false
          && typeof charge.amount_refunded === 'number' && Number.isSafeInteger(charge.amount_refunded)
          && typeof charge.amount_captured === 'number' && Number.isSafeInteger(charge.amount_captured)
          && charge.amount_refunded > 0 && charge.amount_refunded < charge.amount_captured) {
          break;
        }

        const paymentIntentId = typeof charge.payment_intent === 'string'
          ? charge.payment_intent
          : null;

        if (paymentIntentId) {
          const subscription = await getSubscriptionByPaymentIntent(paymentIntentId);
          if (subscription) {
            const stripeRefundId = charge.refunds?.data?.[0]?.id ?? null;
            await refundSubscription(subscription.id, stripeRefundId, 'Reembolso via Stripe Dashboard');
            invalidateUserSubscriptionsCache(subscription.user_id);
            console.log('[stripe-webhook] Acesso revogado por reembolso manual:', subscription.id);
            // DEV-163: avisa o cliente (n8n) só quando o reembolso não veio do próprio app.
            if (!isAppInitiatedRefund(charge)) {
              try {
                const refundProfile = await getProfile(subscription.user_id);
                if (refundProfile) {
                  await notify(
                    'payment.refunded',
                    buildDashboardRefundPayload({
                      charge,
                      profile: refundProfile,
                      userId: subscription.user_id,
                      productType: subscription.product_type,
                      productName: PRODUCT_NAMES[subscription.product_type as ProductType],
                      amountPaidCents: subscription.amount_paid,
                      skipAdminSlack: !shouldNotifyAdminSlackForProvider(subscription.payment_provider),
                    }),
                  );
                }
              } catch (err) {
                console.error('[stripe-webhook] Falha ao avisar reembolso:', err);
              }
            }
            try {
              await publishAccessAttributes({
                event: 'marketing.access_refunded',
                origem: 'reembolso',
                userId: subscription.user_id,
                productType: subscription.product_type,
                subscription,
              });
            } catch (err) {
              console.error('[stripe-webhook] Falha ao enviar atributos de acesso:', err);
            }
          }
        }
        break;
      }

      case 'payment_intent.payment_failed': {
        const pi = event.data.object as Stripe.PaymentIntent;
        if (isRecoveryCheckout(pi.metadata)) {
          console.log(
            JSON.stringify({
              scope: 'stripe-webhook',
              event_type: 'payment_intent.payment_failed',
              event_id: event.id,
              action: 'skip_recovery_loop',
              payment_intent_id: pi.id,
            }),
          );
          break;
        }
        const userId = pi.metadata?.user_id;
        const failedProductType = (pi.metadata?.product_type ?? 'nome_social') as ProductType;
        const paymentId = pi.id;

        if (failedPaymentDeduplicator.shouldProcess([pi.id, userId ? `${userId}:${failedProductType}` : null])) {
          if (userId) {
            const profile = await getProfile(userId);
            if (profile) {
              const lastErr = pi.last_payment_error;
              const isPixExpired = lastErr?.code === 'payment_intent_payment_attempt_expired';
              const paymentMethod: 'pix' | 'card' = resolvePaymentMethodFromIntent(pi);
              const reasonType: 'expired' | 'declined' = isPixExpired ? 'expired' : 'declined';
              const reasonMessage = lastErr?.decline_code ?? lastErr?.message ?? 'payment_failed';
              const amountCents = typeof pi.amount === 'number' ? pi.amount : undefined;

              await notify('payment.failed', {
                email: profile.email,
                firstName: paymentFailedDisplayFirstName(profile),
                productType: failedProductType,
                productName: PRODUCT_NAMES[failedProductType] ?? 'Nome Social',
                reason_type: reasonType,
                payment_id: paymentId,
                reason: reasonMessage,
                payment_method: paymentMethod,
                amount: amountCents,
                user_id: userId,
              });

              const motivo = isPixExpired
                ? MOTIVO_CART_ABANDONED.pix_expired
                : MOTIVO_CART_ABANDONED.card_declined;

              await emitCartAbandonedIfEligible({
                userId,
                productType: failedProductType,
                profile,
                paymentId,
                reasonType,
                paymentMethod,
                motivo,
                sessionMetadata: pi.metadata,
                amountTotalCents: pi.amount,
                resolveRecoveryCheckoutUrl,
              });
            }
          }
        }
        break;
      }
    }
  } catch (err) {
    console.error('[stripe-webhook] Erro ao processar evento:', event.type, err);
    // Assinatura inválida já devolveu 400 acima. Aqui é falha de Stripe/Supabase/n8n.
    if (accessPersistenceFailedSessionId !== undefined) {
      captureFluxoException('stripe_webhook', err, {
        tipo_evento: event.type,
        etapa: 'gravar_acesso',
        // Preserve apenas o identificador público da sessão, não segredos do Stripe.
        ...(/^cs_(?:test|live)_[A-Za-z0-9]{1,150}$/.test(accessPersistenceFailedSessionId)
          ? { checkout_session_id: accessPersistenceFailedSessionId }
          : {}),
      });
      return new Response('Falha temporária ao registrar o acesso pago', { status: 503 });
    }
    captureFluxoException('stripe_webhook', err, { tipo_evento: event.type });
    if ((event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') &&
        event.data.object.payment_status === 'paid' && event.data.object.metadata?.paid_attribution_ref) {
      return new Response('Falha temporária ao registrar o pagamento', { status: 503 });
    }
    // Fora das etapas retriáveis acima, manter o aceite e registrar o erro.
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
