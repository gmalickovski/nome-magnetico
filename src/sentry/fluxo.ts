/**
 * Tag `fluxo` para erros dos caminhos críticos (DEV-378 / DEV-379).
 * As funções de rota e de escopo são puras; o capture só entra quando o helper é chamado.
 */
import * as Sentry from '@sentry/astro';

export type Fluxo =
  | 'checkout'
  | 'stripe_webhook'
  | 'resultado_gratis'
  | 'notify_expiring'
  | 'notify_transacional'
  | 'leads'
  | 'suporte_contato'
  | 'nomes_dia_a_dia'
  | 'nomes_artistico'
  | 'nomes_bebe'
  | 'questionario'
  | 'pdf'
  | 'painel_analise'
  | 'ia'
  | 'conta'
  | 'ops';

export const FLUXOS: readonly Fluxo[] = [
  'checkout',
  'stripe_webhook',
  'resultado_gratis',
  'notify_expiring',
  'notify_transacional',
  'leads',
  'suporte_contato',
  'nomes_dia_a_dia',
  'nomes_artistico',
  'nomes_bebe',
  'questionario',
  'pdf',
  'painel_analise',
  'ia',
  'conta',
  'ops',
];

/** Valores escalares. Não colocar e-mail, nome, token ou corpo de análise. */
export type FluxoExtra = Record<string, string | number | boolean | null>;

function normalizePath(pathname: string): string {
  const path = pathname.split('?')[0]?.split('#')[0] ?? pathname;
  if (path.length > 1 && path.endsWith('/')) return path.slice(0, -1);
  return path;
}

function isOrUnder(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`);
}

const QUESTIONARIO = new Set([
  '/api/decide-live',
  '/api/adaptive-interview',
  '/api/evaluate-name',
  '/api/score-live',
  '/api/chat-reading-summary',
]);

const PAINEL = new Set([
  '/api/analysis-status',
  '/api/chat-resume',
  '/api/chat-resume/mark-pdf',
  '/api/recalculate-v3',
  '/api/delete-analysis',
]);

const CONTA = new Set(['/api/request-refund', '/api/redeem-trial', '/acesso/resgatar']);
const CHECKOUT = new Set(['/api/create-checkout', '/api/validate-coupon', '/api/pricing']);

/**
 * Mapeia o pathname para o fluxo crítico.
 * `/api/analyze` gera a análise gratuita (a mesma rota também atende Nome Social);
 * a rota marca `nomes_dia_a_dia` por conta própria quando a análise é paga.
 * `/api/analyze-live` é o cálculo ao vivo da prévia grátis.
 */
export function fluxoForPath(pathname: string): Fluxo | undefined {
  const path = normalizePath(pathname);

  if (CHECKOUT.has(path)) return 'checkout';
  if (path === '/api/stripe-webhook') return 'stripe_webhook';
  if (path === '/api/internal/notify-expiring') return 'notify_expiring';
  if (path === '/api/save-lead' || path === '/obrigado') return 'leads';
  if (path === '/api/analyze' || path === '/api/analyze-live') return 'resultado_gratis';
  if (path === '/app/resultado' || path.startsWith('/app/resultado/')) return 'resultado_gratis';
  if (path === '/api/support/contact') return 'suporte_contato';

  if (path === '/api/regenerate-suggestions') return 'nomes_dia_a_dia';
  if (path === '/api/artistic-names') return 'nomes_artistico';
  if (path === '/api/baby-names') return 'nomes_bebe';
  if (QUESTIONARIO.has(path)) return 'questionario';
  if (path === '/api/generate-pdf' || path === '/api/download-pdf') return 'pdf';
  if (PAINEL.has(path) || isOrUnder(path, '/api/analyses') || isOrUnder(path, '/app/analises')) {
    return 'painel_analise';
  }
  if (path === '/api/internal/ai-polish') return 'ia';
  if (
    CONTA.has(path) ||
    isOrUnder(path, '/api/user') ||
    isOrUnder(path, '/api/auth') ||
    isOrUnder(path, '/api/access') ||
    isOrUnder(path, '/api/client-messages')
  ) {
    return 'conta';
  }
  if (isOrUnder(path, '/api/support/tickets')) return 'suporte_contato';
  if (isOrUnder(path, '/api/internal/mcp') || isOrUnder(path, '/api/internal/client-mcp') || isOrUnder(path, '/api/internal/support')) {
    return 'ops';
  }
  if (isOrUnder(path, '/api/ops') || isOrUnder(path, '/ops') || isOrUnder(path, '/api/admin')) return 'ops';

  return undefined;
}

/** Contexto de um erro de rota. Só escalares, nunca dado pessoal. */
export interface RouteErrorContext {
  /** Rota ou módulo que falhou, ex.: `/api/baby-names`. */
  rota?: string;
  /** Caminho do chat: `dia_a_dia`, `artistico` ou `bebe`. */
  caminho?: string | null;
  productType?: string | null;
  /** Etapa interna que falhou, ex.: `render`, `ia`, `busca`. */
  fase?: string;
  /** Id da análise (UUID). Vai como `registro_id`, porque o scrub filtra chaves com "analys". */
  analysisId?: string | null;
  /** Status HTTP devolvido, quando houver. */
  status?: number;
  /** Outros escalares. Chaves sensíveis são descartadas. */
  extra?: FluxoExtra;
}

export interface RouteErrorScope {
  tags: Record<string, string>;
  extra: FluxoExtra;
}

const UNSAFE_EXTRA_KEY =
  /(email|e-mail|nome|name|nasc|birth|cpf|telefone|phone|senha|password|token|cookie|texto|prompt|conteudo|content)/i;
const SAFE_TAG_VALUE = /^[\w./:@-]{1,80}$/;
const MAX_EXTRA_STRING = 200;

function safeTag(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return SAFE_TAG_VALUE.test(trimmed) ? trimmed : undefined;
}

/** Monta tags e extras do evento. Pura, para testar sem o SDK. */
export function buildRouteErrorScope(fluxo: Fluxo, ctx: RouteErrorContext = {}): RouteErrorScope {
  const tags: Record<string, string> = { fluxo };
  const rota = safeTag(ctx.rota);
  const caminho = safeTag(ctx.caminho);
  const productType = safeTag(ctx.productType);
  const fase = safeTag(ctx.fase);
  if (rota) tags.rota = rota;
  if (caminho) tags.caminho = caminho;
  if (productType) tags.product_type = productType;
  if (fase) tags.fase = fase;

  const extra: FluxoExtra = {};
  const registro = safeTag(ctx.analysisId);
  if (registro) extra.registro_id = registro;
  if (typeof ctx.status === 'number' && Number.isFinite(ctx.status)) {
    tags.http_status = String(ctx.status);
  }
  for (const [key, value] of Object.entries(ctx.extra ?? {})) {
    if (UNSAFE_EXTRA_KEY.test(key)) continue;
    if (typeof value === 'string') {
      if (value.length > MAX_EXTRA_STRING) continue;
      extra[key] = value;
    } else if (value === null || typeof value === 'number' || typeof value === 'boolean') {
      extra[key] = value;
    }
  }
  return { tags, extra };
}

export function captureFluxoException(fluxo: Fluxo, error: unknown, extra?: FluxoExtra): void {
  Sentry.withScope((scope) => {
    scope.setTag('fluxo', fluxo);
    if (extra) {
      for (const [key, value] of Object.entries(extra)) {
        scope.setExtra(key, value);
      }
    }
    Sentry.captureException(error);
  });
}

/** Erro do Supabase e afins chegam como objeto simples: vira Error para o Sentry agrupar pela mensagem. */
export function toReportableError(error: unknown): Error {
  if (error instanceof Error) return error;
  if (error && typeof error === 'object') {
    const obj = error as { message?: unknown; code?: unknown; name?: unknown };
    const msg = typeof obj.message === 'string' ? obj.message : 'erro sem mensagem';
    const err = new Error(typeof obj.code === 'string' ? `${obj.code}: ${msg}` : msg);
    if (typeof obj.name === 'string' && obj.name) err.name = obj.name;
    return err;
  }
  return new Error(typeof error === 'string' ? error : 'erro desconhecido');
}

/**
 * Reporta ao Sentry uma falha inesperada de rota (a que responde 5xx).
 * Erro 4xx de validação não deve passar por aqui.
 * Nunca lança: falha do SDK não pode mudar a resposta da rota.
 */
export function reportRouteError(fluxo: Fluxo, error: unknown, ctx: RouteErrorContext = {}): void {
  try {
    const { tags, extra } = buildRouteErrorScope(fluxo, ctx);
    Sentry.withScope((scope) => {
      for (const [key, value] of Object.entries(tags)) scope.setTag(key, value);
      for (const [key, value] of Object.entries(extra)) scope.setExtra(key, value);
      Sentry.captureException(toReportableError(error));
    });
  } catch {
    // reporte é best-effort
  }
}

/**
 * Aviso (nível warning) sem exceção, ex.: fallback de provedor de IA.
 * Mesmo escopo de `reportRouteError`.
 */
export function reportFluxoWarning(fluxo: Fluxo, message: string, ctx: RouteErrorContext = {}): void {
  try {
    const { tags, extra } = buildRouteErrorScope(fluxo, ctx);
    Sentry.withScope((scope) => {
      scope.setLevel('warning');
      for (const [key, value] of Object.entries(tags)) scope.setTag(key, value);
      for (const [key, value] of Object.entries(extra)) scope.setExtra(key, value);
      Sentry.captureMessage(message);
    });
  } catch {
    // reporte é best-effort
  }
}
