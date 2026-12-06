/**
 * error-logger.ts — Registra erros operacionais do Nome Magnético na tabela error_logs
 * e avisa o Sentry (tag `type` = tipo do erro, tag `fluxo` = fluxo do produto).
 * O monitor do HQ não existe mais; a leitura é no Sentry e no admin.
 *
 * Tipos suportados:
 *   'pdf_generation'   — falha ao gerar PDF
 *   'ai_loop'          — Loop Guard ativado (respostas similares ou máx. tentativas)
 *   'ai_timeout'       — IA não respondeu a tempo
 *   'checkout_stripe'  — erro crítico no checkout Stripe
 *   'checkout_pix'     — legado (PIX custom removido; cobrança só via Checkout Stripe)
 *   'other'            — demais erros
 */

import * as Sentry from '@sentry/astro';
import { supabase } from '../db/supabase';
import { fluxoPorTipoDeErro, type Fluxo } from '../../sentry/fluxo';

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
  /** Erro original (preserva o stack no Sentry). Sem ele, usa `message`. */
  error?: unknown;
  /** Sobrescreve o fluxo deduzido do `type`. */
  fluxo?: Fluxo;
  /** `false` quando a rota já reportou ao Sentry por conta própria (evita evento duplicado). */
  sentry?: boolean;
}

const SENTRY_LEVEL: Record<ErrorSeverity, 'info' | 'warning' | 'error' | 'fatal'> = {
  info: 'info',
  warning: 'warning',
  error: 'error',
  critical: 'fatal',
};

function reportToSentry(params: ErrorLogParams): void {
  if (params.sentry === false) return;
  try {
    const fluxo = params.fluxo ?? fluxoPorTipoDeErro(params.type);
    Sentry.withScope((scope) => {
      scope.setTag('type', params.type);
      if (fluxo) scope.setTag('fluxo', fluxo);
      scope.setLevel(SENTRY_LEVEL[params.severity ?? 'error']);
      // Só escalares: nunca `details` inteiro (pode ter texto de análise).
      if (params.analysisId) scope.setExtra('analysis_id', params.analysisId);
      if (params.durationMs != null) scope.setExtra('duration_ms', params.durationMs);
      Sentry.captureException(params.error ?? new Error(params.message));
    });
  } catch {
    // Sentry nunca pode quebrar o fluxo principal.
  }
}

/**
 * Registra um erro na tabela `error_logs` do Supabase.
 * Falha silenciosa — nunca lança exceção para não interromper o fluxo principal.
 */
export async function logError(params: ErrorLogParams): Promise<void> {
  reportToSentry(params);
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
