/**
 * error-logger.ts — Registra erros operacionais do Nome Magnético na tabela error_logs
 * e avisa o Sentry com o mesmo `type` como tag (DEV-379). A tabela fica como histórico
 * consultável no Supabase; o Sentry é quem alerta.
 *
 * Tipos suportados:
 *   'pdf_generation'   — falha ao gerar PDF
 *   'ai_loop'          — Loop Guard ativado (respostas similares ou máx. tentativas)
 *   'ai_timeout'       — IA não respondeu a tempo
 *   'checkout_stripe'  — erro crítico no checkout Stripe
 *   'checkout_pix'     — legado (PIX custom removido; cobrança só via Checkout Stripe)
 *   'other'            — demais erros
 */

import { supabase } from '../db/supabase';
import { reportFluxoWarning, reportRouteError, type Fluxo } from '../../sentry/fluxo';

export type ErrorType =
  | 'pdf_generation'
  | 'ai_loop'
  | 'ai_timeout'
  | 'checkout_stripe'
  | 'checkout_pix'
  | 'other';

export type ErrorSeverity = 'info' | 'warning' | 'error' | 'critical';

export interface ErrorLogParams {
  type: ErrorType;
  message: string;
  severity?: ErrorSeverity;
  userId?: string | null;
  analysisId?: string | null;
  details?: Record<string, unknown>;
  durationMs?: number;
  /** Exceção original, para o Sentry receber a stack. */
  error?: unknown;
  /** Fluxo do Sentry. Sem ele, vem do `type` (pdf, ia, checkout). */
  fluxo?: Fluxo;
  /** true quando a rota já reportou a mesma falha ao Sentry (evita evento duplicado). */
  alreadyReported?: boolean;
}

/** Fluxo do Sentry a partir do tipo do log. `other` sem `fluxo` explícito vai como `ops`. */
export function fluxoForErrorType(type: ErrorType): Fluxo | undefined {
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

function escalarDetalhes(details: Record<string, unknown> | undefined): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(details ?? {})) {
    if (key === 'stack') continue;
    if (value === null || typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') {
      out[key] = value;
    }
  }
  return out;
}

/** Envia o log ao Sentry. Nunca lança. Exportado para teste. */
export function reportErrorLogToSentry(params: ErrorLogParams): void {
  if (params.alreadyReported) return;
  const severity = params.severity ?? 'error';
  if (severity === 'info') return;
  try {
    const fluxo = params.fluxo ?? fluxoForErrorType(params.type) ?? 'ops';
    const ctx = {
      fase: params.type,
      analysisId: params.analysisId ?? null,
      extra: { error_log_type: params.type, severity, ...escalarDetalhes(params.details) },
    };
    if (severity === 'warning') {
      reportFluxoWarning(fluxo, `[${params.type}] ${params.message}`, ctx);
    } else {
      const err = params.error instanceof Error ? params.error : new Error(`[${params.type}] ${params.message}`);
      reportRouteError(fluxo, err, ctx);
    }
  } catch {
    // reporte é best-effort
  }
}

/**
 * Registra um erro na tabela `error_logs` do Supabase.
 * Falha silenciosa — nunca lança exceção para não interromper o fluxo principal.
 */
export async function logError(params: ErrorLogParams): Promise<void> {
  reportErrorLogToSentry(params);
  try {
    const { error } = await supabase.from('error_logs').insert({
      type: params.type,
      severity: params.severity ?? 'error',
      user_id: params.userId ?? null,
      analysis_id: params.analysisId ?? null,
      message: params.message,
      details: params.details ?? null,
      duration_ms: params.durationMs ?? null,
      resolved: false,
    });
    if (error) {
      console.error('[ErrorLogger] Falha ao salvar error_log:', error.message);
    }
  } catch (err) {
    console.error('[ErrorLogger] Exceção ao salvar error_log:', err);
  }
}
