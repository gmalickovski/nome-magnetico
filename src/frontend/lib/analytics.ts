/**
 * Wrapper tipado para eventos customizados do Nome Magnetico no GA4.
 *
 * FUNIL PRINCIPAL (novo fluxo email-first, desde jun/2026):
 *   sessão
 *   → analise_gratis_submit  (form /analise-gratuita: nome + data + email → envia PDF por e-mail, sem cadastro)
 *   → pdf_downloaded         (usuário baixa PDF pela área logada, se criar conta depois)
 *   → begin_checkout         (trackBeginCheckout no POST /api/create-checkout — Smart Bidding)
 *   → purchase               (server-side Measurement Protocol — fonte de verdade de receita)
 *
 * PostHog (em paralelo, taxonomia Growth): $pageview via SDK, analise_gratis_submit,
 * begin_checkout (payment_method, value, currency) no POST /api/create-checkout,
 * cta_click, scroll_depth, resultado_view, view_offer e purchase uma vez no webhook Stripe
 * (uuid v5 + $insert_id). O distinct_id do browser vai no body do create-checkout.
 * O GA4 não muda.
 *
 * NOTA: preliminary_analysis_submit foi removido do fluxo principal em jun/2026.
 * O antigo fluxo de "preview + criação de conta" foi substituído pelo fluxo email-first.
 */

import { readLocalStorage } from '../../utils/browser-storage';
import { eventoLevaCaminho, parseChatCaminho, type ChatCaminho } from '../../shared/analytics-funnel.js';

const CAMINHO_STORAGE_KEY = 'nm-chat-caminho';

type AnalyticsEvent =
  // --- Funil principal ---
  | 'analise_gratis_submit'       // Lead capturado: form email-first submetido com sucesso (nome + data + email)
  | 'analise_gratis_preview_view'
  | 'upsell_modal_click'
  | 'pdf_downloaded'               // Download de PDF confirmado
  | 'begin_checkout'               // Início do checkout (padrão GA4 e-commerce)
  | 'purchase_complete'            // Retorno visual pós-checkout (UX only — receita vem do Measurement Protocol server-side)

  // --- Blog ---
  | 'blog_view'                    // Acesso à home do blog /blog
  | 'blog_article_view'            // Leitura de artigo individual /blog/[slug]
  | 'blog_cta_click'               // Clique em CTA dentro de artigo (params: destination_url, origin_article)
  | 'blog_cta_lp_click'            // Clique em CTA do blog para landing page

  // --- CTAs e navegação ---
  | 'cta_hero_click'
  | 'cta_produto_click'
  | 'cta_nome_social_hero'
  | 'analise_resultado_cta_click'

  // --- Checkout ---
  | 'checkout_start'               // Evento interno (mantido para série histórica; use begin_checkout para GA4)
  | 'checkout_redirect_start'
  | 'checkout_failed'
  | 'coupon_applied'

  // --- Pricing e visualizações ---
  | 'pricing_view'
  | 'precos_view'
  | 'lp_view'

  // --- Upsell ---
  | 'upsell_view'
  | 'report_generated'
  | 'cta_pdf_download_upsell_nome_social'
  | 'cta_resultado_gratis_upsell_contextual'
  | 'cta_resultado_gratis_upsell_excelente'
  | 'cta_resultado_gratis_upsell_excelente_melhorias'
  | 'cta_resultado_gratis_upsell_aceitavel'
  | 'cta_resultado_gratis_upsell'

  // --- Legado (não disparados no fluxo atual — mantidos para não quebrar chamadas existentes) ---
  | 'preliminary_analysis_submit'; // DEPRECATED jun/2026: substituído por analise_gratis_submit no novo fluxo email-first

interface EventData {
  produto?: 'nome_social' | 'analise_gratuita';
  posicao?: string;
  preco?: number;
  promocao?: string | null;
  codigo_cupom?: string;
  desconto?: number;
  valor?: number;
  tempo_segundos?: number;
  origem?: string;
  erro?: string;
  [key: string]: unknown;
}

const POSTHOG_CLIENT_EVENTS = new Set<AnalyticsEvent>([
  'analise_gratis_submit',
  'analise_gratis_preview_view',
  'upsell_modal_click',
  'pdf_downloaded',
  'purchase_complete',
  'cta_hero_click',
  'cta_produto_click',
  'cta_nome_social_hero',
  'analise_resultado_cta_click',
  'checkout_start',
  'checkout_redirect_start',
  'checkout_failed',
  'coupon_applied',
  'pricing_view',
  'precos_view',
  'lp_view',
  'upsell_view',
  'cta_pdf_download_upsell_nome_social',
  'cta_resultado_gratis_upsell_contextual',
  'cta_resultado_gratis_upsell_excelente',
  'cta_resultado_gratis_upsell_excelente_melhorias',
  'cta_resultado_gratis_upsell_aceitavel',
  'cta_resultado_gratis_upsell',
]);

export type CheckoutPaymentMethod = 'card' | 'pix';

function isAdminBrowser(): boolean {
  return readLocalStorage('nm-user-role') === 'admin';
}

function capturePostHog(event: AnalyticsEvent, data?: EventData): void {
  if (!POSTHOG_CLIENT_EVENTS.has(event)) return;
  const deprecated = event === 'checkout_start' || event === 'checkout_redirect_start';
  capturePostHogEvent(event, deprecated ? { ...data, deprecated: true, replaced_by: 'begin_checkout' } : data);
}

/** Envia evento ao PostHog só se o SDK (ou o stub pós-consentimento) existir. */
export function capturePostHogEvent(event: string, properties?: Record<string, unknown>): void {
  if (typeof window === 'undefined' || isAdminBrowser() || !hasAnalyticsConsent()) return;
  try {
    const caminho = eventoLevaCaminho(event) ? getFunnelCaminho() : undefined;
    window.posthog?.capture?.(event, caminho ? { caminho, ...properties } : properties);
  } catch {
    // analytics não pode quebrar a UI
  }
}

/** Guarda o caminho do chat na aba (só com consentimento) para acompanhar o funil até o checkout. */
export function setFunnelCaminho(value: string): void {
  if (typeof window === 'undefined' || !hasAnalyticsConsent()) return;
  const caminho = parseChatCaminho(value);
  if (!caminho) return;
  try { window.sessionStorage.setItem(CAMINHO_STORAGE_KEY, caminho); } catch {}
}

export function getFunnelCaminho(): ChatCaminho | undefined {
  if (typeof window === 'undefined' || !hasAnalyticsConsent()) return undefined;
  try { return parseChatCaminho(window.sessionStorage.getItem(CAMINHO_STORAGE_KEY)); } catch { return undefined; }
}

/** Entrada no checkout (página ou modal). Espera o PostHog carregar, se preciso. */
export function captureCheckoutViewed(productType: string, surface: 'pagina' | 'modal'): void {
  if (typeof window === 'undefined' || !hasAnalyticsConsent()) return;
  const send = () => capturePostHogEvent('checkout_viewed', { product_type: productType, surface });
  window.nmWhenPostHogReady?.(send);
}

/** Volta do Stripe com sucesso (só UX; a receita vem do purchase do webhook). Espera o PostHog carregar. */
export function capturePurchaseReturn(productType: string | null): void {
  if (typeof window === 'undefined' || !hasAnalyticsConsent()) return;
  const send = () => capturePostHogEvent('purchase_complete', productType ? { product_type: productType } : {});
  window.nmWhenPostHogReady?.(send);
}

/** Início real do checkout, no POST /api/create-checkout. */
export function captureBeginCheckout(
  productType: string,
  paymentMethod: CheckoutPaymentMethod,
  value: number,
  sessionId?: string,
): void {
  capturePostHogEvent('begin_checkout', {
    product_type: productType,
    payment_method: paymentMethod,
    value,
    currency: 'BRL',
    ...(sessionId ? { $session_id: sessionId } : {}),
  });
}

/** Oferta/preço exibido. Uma vez por pageview. */
export function captureViewOffer(): void {
  if (typeof window === 'undefined' || !hasAnalyticsConsent() || isAdminBrowser()) return;

  // The providers load independently. A missing PostHog SDK must not suppress GA4.
  if (!window.__nm_ga4_view_offer_fired && typeof window.gtag === 'function') {
    window.__nm_ga4_view_offer_fired = true;
    try {
      window.gtag('event', 'view_offer');
    } catch {
      window.__nm_ga4_view_offer_fired = false;
    }
  }

  if (window.__nm_view_offer_fired) return;
  const send = () => {
    if (window.__nm_view_offer_fired || isAdminBrowser() || !hasAnalyticsConsent()) return;
    if (typeof window.posthog?.capture !== 'function') return;
    window.__nm_view_offer_fired = true;
    try {
      window.posthog.capture('view_offer');
    } catch {
      window.__nm_view_offer_fired = false;
    }
  };

  window.nmWhenPostHogReady?.(send);
}

export function hasAnalyticsConsent(): boolean {
  return readLocalStorage('nm-cookie-consent') === 'all';
}

/** begin_checkout padrão GA4 (value, currency, payment_method). Consentimento igual ao gtag do layout. */
export function trackBeginCheckout(params: {
  value: number;
  currency?: 'BRL';
  payment_method: string;
}): void {
  if (typeof window === 'undefined') return;
  if (isAdminBrowser()) return;
  if (!hasAnalyticsConsent()) return;

  try {
    if (typeof window.gtag === 'function') {
      window.gtag('event', 'begin_checkout', {
        value: params.value,
        currency: params.currency ?? 'BRL',
        payment_method: params.payment_method,
      });
    }
  } catch {}
}

export function track(event: AnalyticsEvent, data?: EventData, options?: { postHog?: boolean }): void {
  if (typeof window === 'undefined') return;
  if (isAdminBrowser()) return;

  try {
    // O begin_checkout de e-commerce sai só por trackBeginCheckout, no POST /api/create-checkout.
    if (event !== 'begin_checkout' && hasAnalyticsConsent() && typeof window.gtag === 'function') {
      window.gtag('event', event, data);
    }
  } catch {}

  try {
    if (options?.postHog !== false) capturePostHog(event, data);
  } catch {}
}

/** distinct_id atual do PostHog, enviado ao criar a sessão Stripe. */
export function getPostHogDistinctId(): string | undefined {
  if (typeof window === 'undefined' || isAdminBrowser() || !hasAnalyticsConsent()) return undefined;
  try {
    const raw = window.posthog?.get_distinct_id?.();
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    return trimmed ? trimmed.slice(0, 200) : undefined;
  } catch {
    return undefined;
  }
}

export function getPostHogSessionId(): string | undefined {
  if (typeof window === 'undefined' || isAdminBrowser() || !hasAnalyticsConsent()) return undefined;
  try {
    return window.posthog?.get_session_id?.();
  } catch {
    return undefined;
  }
}

/** Liga o navegador anônimo ao id do Supabase. O purchase do webhook usa o distinct_id gravado no checkout. */
export function identifyUser(userId: string): void {
  if (typeof window === 'undefined' || !hasAnalyticsConsent() || !userId || isAdminBrowser()) return;
  try {
    if (typeof window.nmIdentifyPostHog === 'function') {
      window.nmIdentifyPostHog(userId);
      return;
    }
    window.__nm_pending_identify = { userId };
    if (hasAnalyticsConsent()) window.sessionStorage.setItem('nm-posthog-pending-identify', userId);
  } catch {}
}

export function resetAnalytics(): void {
  if (typeof window === 'undefined') return;
  try {
    window.__nm_pending_identify = undefined;
    if (hasAnalyticsConsent()) window.posthog?.reset?.();
  } catch {}
  try { window.sessionStorage.removeItem('nm-posthog-pending-identify'); } catch {}
}

declare global {
  interface Window {
    gtag?: (command: string, action: string | Date, params?: Record<string, unknown>) => void;
    dataLayer?: unknown[];
    nmWhenPostHogReady?: (send: () => void) => void;
    __nm_posthog_ready?: boolean;
    __nm_posthog_events?: boolean;
    __nm_view_offer_fired?: boolean;
    __nm_ga4_view_offer_fired?: boolean;
    __nm_pending_identify?: { userId: string };
    nmIdentifyPostHog?: (userId: string) => void;
    posthog?: {
      capture: (event: string, properties?: Record<string, unknown>) => void;
      identify: (
        distinctId: string,
        properties?: Record<string, unknown>,
        propertiesSetOnce?: Record<string, unknown>,
      ) => void;
      reset: () => void;
      startSessionRecording?: () => void;
      stopSessionRecording?: () => void;
      set_config?: (config: Record<string, unknown>) => void;
      get_distinct_id?: () => string;
      get_session_id?: () => string;
    };
  }
}
