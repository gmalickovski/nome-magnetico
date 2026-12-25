import { captureBeginCheckout, getFunnelCaminho, getPostHogDistinctId, getPostHogSessionId, hasAnalyticsConsent } from './analytics';
import { hasAdsConsent, observePaidAttribution } from './paid-attribution';

export interface CreateCheckoutBody {
  product_type: string;
  couponCode?: string;
  expected_final_cents?: number;
  chosen_signature?: string;
  analysis_id?: string;
  source?: 'card_pdf' | 'paywall_free';
  utm_source?: string;
  utm_campaign?: string;
}

export type CreateCheckoutResult =
  | { ok: true; url: string }
  | { ok: true; bypass: true; redirectUrl: string }
  | { ok: false; error: string; alreadyActive?: boolean; redirectUrl?: string; emailNotConfirmed?: boolean }
  | {
      ok: false;
      priceChanged: true;
      message: string;
      pricing: { cents: number; formatted: string; hasDiscount: boolean; discountedFormatted?: string };
      finalCents: number;
    };

export async function postCreateCheckout(body: CreateCheckoutBody): Promise<CreateCheckoutResult> {
  if (typeof window !== 'undefined' && document.documentElement.dataset.paidAttribution === '1') {
    await Promise.race([observePaidAttribution(), new Promise((resolve) => window.setTimeout(resolve, 400))]);
  }
  const distinctId = getPostHogDistinctId();
  const sessionId = distinctId ? getPostHogSessionId() : undefined;
  const res = await fetch('/api/create-checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...body,
      analytics_consent: hasAnalyticsConsent() ? true : undefined,
      ads_consent: hasAdsConsent() ? true : undefined,
      ...(distinctId ? { ph_distinct_id: distinctId, ph_session_id: sessionId, ph_analytics_consent: true, caminho: getFunnelCaminho() } : {}),
    }),
  });
  const data = (await res.json()) as {
    url?: string;
    bypass?: boolean;
    redirectUrl?: string;
    error?: string;
    code?: string;
    price_changed?: boolean;
    message?: string;
    pricing?: { cents: number; formatted: string; hasDiscount: boolean; discountedFormatted?: string };
    effective?: { final_cents: number };
    final_cents?: number;
  };

  if (data.price_changed && data.effective?.final_cents) {
    return {
      ok: false,
      priceChanged: true,
      message: data.message ?? 'O valor foi atualizado.',
      pricing: data.pricing ?? { cents: data.effective.final_cents, formatted: '', hasDiscount: false },
      finalCents: data.effective.final_cents,
    };
  }

  if (!res.ok) {
    if (data.code === 'already_active') {
      return {
        ok: false,
        error: data.error ?? 'Produto já ativo',
        alreadyActive: true,
        redirectUrl: data.redirectUrl,
      };
    }
    if (res.status === 403 && data.error === 'email_not_confirmed') {
      return {
        ok: false,
        error: 'Confirme seu e-mail antes de concluir o pagamento.',
        emailNotConfirmed: true,
      };
    }
    return { ok: false, error: data.error ?? 'Erro ao criar sessão' };
  }
  if (data.bypass && data.redirectUrl) {
    return { ok: true, bypass: true, redirectUrl: data.redirectUrl };
  }
  if (!data.url) {
    return { ok: false, error: 'URL de pagamento não retornada' };
  }
  if (distinctId && typeof data.final_cents === 'number') {
    captureBeginCheckout(body.product_type, 'card', data.final_cents / 100, sessionId);
  }
  return { ok: true, url: data.url };
}

/** Confirma mudança de preço com o usuário e reenvia com expected_final_cents. */
export function checkoutFailureMessage(
  result: Extract<CreateCheckoutResult, { ok: false }>,
): string {
  if ('priceChanged' in result && result.priceChanged) return result.message;
  if ('emailNotConfirmed' in result && result.emailNotConfirmed) {
    return result.error ?? 'Confirme seu e-mail antes de concluir o pagamento.';
  }
  if ('error' in result) return result.error;
  return 'Erro ao criar sessão';
}

export function isCheckoutEmailNotConfirmed(
  result: Extract<CreateCheckoutResult, { ok: false }>,
): boolean {
  return Boolean('emailNotConfirmed' in result && result.emailNotConfirmed);
}

export async function postCreateCheckoutWithPriceConfirm(
  body: CreateCheckoutBody,
  formatPrice: (cents: number) => string,
): Promise<CreateCheckoutResult> {
  const first = await postCreateCheckout(body);
  if (!('priceChanged' in first) || !first.priceChanged) {
    return first;
  }

  const label = formatPrice(first.finalCents);
  const proceed = window.confirm(`${first.message}\n\nNovo valor: ${label}\n\nContinuar para o pagamento?`);
  if (!proceed) {
    return { ok: false, error: 'Checkout cancelado — o valor na página foi atualizado.' };
  }

  return postCreateCheckout({
    ...body,
    expected_final_cents: first.finalCents,
  });
}
