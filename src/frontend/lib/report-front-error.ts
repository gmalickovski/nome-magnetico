/**
 * Reporta ao Sentry as falhas do navegador que hoje só viram aviso na tela (DEV-380).
 *
 * Regras:
 * - Tag `fluxo`, `caminho` (dia_a_dia | artistico | bebe), `etapa` e `status_http`. Nada de nome,
 *   data de nascimento, e-mail ou texto de análise.
 * - Falha de rede pura (sem internet, aba fechada, abort) NÃO vai como erro.
 * - Resposta 4xx (validação, limite) NÃO vai; 5xx e exceção de JavaScript vão.
 * - O front nunca importa `src/backend/`; este arquivo só depende de `@sentry/astro`.
 */
import * as Sentry from '@sentry/astro';

/**
 * Mesmos nomes do `Fluxo` do servidor (`src/sentry/fluxo.ts`, DEV-379), para um alerta por
 * fluxo pegar navegador e servidor juntos. Não criar valor que o servidor não tenha.
 */
export const FLUXOS_FRONT = [
  'nomes_dia_a_dia',
  'nomes_artistico',
  'nomes_bebe',
  'questionario',
  'pdf',
  'painel_analise',
] as const;

export type FluxoFront = (typeof FLUXOS_FRONT)[number];

export type CaminhoChat = 'dia_a_dia' | 'artistico' | 'bebe';

export interface FrontErrorContext {
  fluxo: FluxoFront;
  /** Etapa curta em snake_case, ex.: `gerar_nomes`, `regerar`, `baixar_pdf`. */
  etapa: string;
  caminho?: CaminhoChat | null;
  /** Status HTTP quando houver; também lido de `err.status`. */
  status?: number | null;
}

/** Erro com o status da resposta, para o catch decidir se reporta. */
export class HttpStatusError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'HttpStatusError';
    this.status = status;
  }
}

export function httpError(message: string, status: number): HttpStatusError {
  return new HttpStatusError(message, status);
}

const NETWORK_MESSAGE = /failed to fetch|load failed|networkerror|network request failed|network error|the internet connection appears to be offline|fetch failed/i;

/** Sem internet, aba fechada, requisição cancelada: não é erro do app. */
export function isNetworkFailure(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; message?: string };
  if (e.name === 'AbortError') return true;
  if (e.name === 'TypeError' && typeof e.message === 'string' && NETWORK_MESSAGE.test(e.message)) return true;
  return false;
}

export function statusOf(err: unknown, explicit?: number | null): number | null {
  if (typeof explicit === 'number') return explicit;
  const s = (err as { status?: unknown } | null)?.status;
  return typeof s === 'number' ? s : null;
}

/** Decide se a falha deve ir ao Sentry (função pura, testável). */
export function shouldReportFrontError(err: unknown, status?: number | null): boolean {
  if (isNetworkFailure(err)) return false;
  const s = statusOf(err, status);
  if (s !== null && s < 500) return false;
  return true;
}

/** Devolve `true` quando mandou ao Sentry. Nunca lança. */
export function reportFrontError(err: unknown, ctx: FrontErrorContext): boolean {
  try {
    const status = statusOf(err, ctx.status);
    if (!shouldReportFrontError(err, status)) return false;
    Sentry.withScope((scope) => {
      scope.setTag('fluxo', ctx.fluxo);
      scope.setTag('etapa', ctx.etapa);
      if (ctx.caminho) scope.setTag('caminho', ctx.caminho);
      if (status !== null) scope.setTag('status_http', String(status));
      Sentry.captureException(err instanceof Error ? err : new Error(`front:${ctx.etapa}`));
    });
    return true;
  } catch {
    return false;
  }
}
