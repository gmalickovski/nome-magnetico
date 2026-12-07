/**
 * Tag `fluxo` para erros dos caminhos críticos.
 * A função de rota é pura; o capture só entra quando o helper é chamado.
 */
import * as Sentry from '@sentry/astro';

export type Fluxo =
  | 'health'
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
  | 'pdf_sumario'
  | 'painel_analise'
  | 'ia'
  | 'conta'
  | 'ops';

/** Valores escalares. Não colocar e-mail, nome, token ou corpo de análise. */
export type FluxoExtra = Record<string, string | number | boolean | null>;

function normalizePath(pathname: string): string {
  const path = pathname.split('?')[0]?.split('#')[0] ?? pathname;
  if (path.length > 1 && path.endsWith('/')) return path.slice(0, -1);
  return path;
}

/**
 * Mapeia o pathname para o fluxo crítico.
 * `/api/analyze` gera a análise gratuita (a mesma rota também atende Nome Social).
 * `/api/analyze-live` é o cálculo ao vivo da prévia grátis.
 */
export function fluxoForPath(pathname: string): Fluxo | undefined {
  const path = normalizePath(pathname);

  if (path === '/api/create-checkout') return 'checkout';
  if (path === '/api/stripe-webhook') return 'stripe_webhook';
  if (path === '/api/internal/notify-expiring') return 'notify_expiring';
  if (path === '/api/save-lead' || path === '/obrigado') return 'leads';
  if (path === '/api/analyze' || path === '/api/analyze-live') return 'resultado_gratis';
  if (path === '/app/resultado' || path.startsWith('/app/resultado/')) return 'resultado_gratis';
  if (path === '/api/support/contact') return 'suporte_contato';

  if (path === '/api/artistic-names') return 'nomes_artistico';
  if (path === '/api/baby-names') return 'nomes_bebe';
  if (path === '/api/regenerate-suggestions' || path === '/api/recalculate-v3') return 'nomes_dia_a_dia';

  if (
    path === '/api/decide-live' ||
    path === '/api/adaptive-interview' ||
    path === '/api/evaluate-name' ||
    path === '/api/score-live' ||
    path === '/api/chat-reading-summary'
  ) {
    return 'questionario';
  }

  if (
    path === '/api/generate-pdf' ||
    path === '/api/download-pdf' ||
    path === '/api/analyze-chat-pdf' ||
    path === '/api/chat-resume/mark-pdf'
  ) {
    return 'pdf';
  }

  if (
    path === '/app/analises' ||
    path.startsWith('/app/analises/') ||
    path === '/api/analysis-status' ||
    path === '/api/chat-resume' ||
    path === '/api/delete-analysis' ||
    path.startsWith('/api/analyses/')
  ) {
    return 'painel_analise';
  }

  if (
    path === '/api/request-refund' ||
    path === '/api/redeem-trial' ||
    path.startsWith('/api/user/') ||
    path.startsWith('/api/auth/') ||
    path.startsWith('/acesso/')
  ) {
    return 'conta';
  }

  if (
    path.startsWith('/api/ops/') ||
    path.startsWith('/api/cms/') ||
    path.startsWith('/api/internal/')
  ) {
    return 'ops';
  }

  return undefined;
}

/** Mantém só escalares (defesa em profundidade: o tipo já exige, mas o JS não). */
function applyExtra(scope: Sentry.Scope, extra?: FluxoExtra): void {
  if (!extra) return;
  for (const [key, value] of Object.entries(extra)) {
    if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
      scope.setExtra(key, typeof value === 'string' ? value.slice(0, 200) : value);
    }
  }
}

export function captureFluxoException(fluxo: Fluxo, error: unknown, extra?: FluxoExtra): void {
  Sentry.withScope((scope) => {
    scope.setTag('fluxo', fluxo);
    applyExtra(scope, extra);
    Sentry.captureException(error);
  });
}

/**
 * Jeito único de reportar erro de rota que responde 500 (ou 503 inesperado).
 * Erro 4xx de validação NÃO passa por aqui.
 * `extra` só com escalares: rota, caminho do chat, produto, fase, id da análise.
 * Nunca e-mail, nome, data de nascimento ou texto de análise.
 */
export function reportRouteError(fluxo: Fluxo, error: unknown, extra?: FluxoExtra): void {
  try {
    captureFluxoException(fluxo, error, extra);
  } catch {
    // Reportar nunca pode derrubar a resposta da rota.
  }
}

/** Aviso (não erro) com a tag do fluxo, ex.: fallback de provedor de IA. Sem prompt. */
export function captureFluxoWarning(fluxo: Fluxo, message: string, extra?: FluxoExtra): void {
  try {
    Sentry.withScope((scope) => {
      scope.setTag('fluxo', fluxo);
      scope.setLevel('warning');
      applyExtra(scope, extra);
      Sentry.captureMessage(message);
    });
  } catch {
    // idem
  }
}

/** Fluxo padrão de cada tipo do `logError` (`error_logs.type`). */
export function fluxoPorTipoDeErro(type: string): Fluxo | undefined {
  switch (type) {
    case 'pdf_generation':
      return 'pdf';
    case 'ai_loop':
    case 'ai_timeout':
      return 'ia';
    case 'checkout_stripe':
    case 'checkout_pix':
      return 'checkout';
    default:
      return undefined;
  }
}
