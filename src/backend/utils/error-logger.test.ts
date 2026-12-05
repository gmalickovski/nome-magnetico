import assert from 'node:assert/strict';
import { beforeEach, describe, it, mock } from 'node:test';

type Call = { kind: 'error' | 'warning'; fluxo: string; ctx: Record<string, unknown>; payload: unknown };
const calls: Call[] = [];

mock.module('../db/supabase', {
  namedExports: {
    supabase: { from: () => ({ insert: () => Promise.resolve({ error: null }) }) },
  },
});

mock.module('../../sentry/fluxo', {
  namedExports: {
    reportRouteError: (fluxo: string, error: unknown, ctx: Record<string, unknown>) => {
      calls.push({ kind: 'error', fluxo, ctx, payload: error });
    },
    reportFluxoWarning: (fluxo: string, message: string, ctx: Record<string, unknown>) => {
      calls.push({ kind: 'warning', fluxo, ctx, payload: message });
    },
  },
});

const { logError, fluxoForErrorType } = await import('./error-logger');

describe('logError → Sentry (DEV-379)', () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it('mapeia type para fluxo', () => {
    assert.equal(fluxoForErrorType('pdf_generation'), 'pdf');
    assert.equal(fluxoForErrorType('ai_timeout'), 'ia');
    assert.equal(fluxoForErrorType('ai_loop'), 'ia');
    assert.equal(fluxoForErrorType('checkout_stripe'), 'checkout');
    assert.equal(fluxoForErrorType('other'), undefined);
  });

  it('erro vai como exceção, com o type como tag e a exceção original', async () => {
    const original = new Error('render falhou');
    await logError({
      type: 'pdf_generation',
      message: 'render falhou',
      analysisId: 'a1',
      error: original,
      details: { productType: 'nome_social', stack: 'muito texto', objeto: { a: 1 } },
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].kind, 'error');
    assert.equal(calls[0].fluxo, 'pdf');
    assert.equal(calls[0].payload, original);
    assert.equal(calls[0].ctx.fase, 'pdf_generation');
    assert.equal(calls[0].ctx.analysisId, 'a1');
    const extra = calls[0].ctx.extra as Record<string, unknown>;
    assert.equal(extra.error_log_type, 'pdf_generation');
    assert.equal(extra.productType, 'nome_social');
    assert.equal('stack' in extra, false);
    assert.equal('objeto' in extra, false);
  });

  it('warning vai como aviso; info não vai', async () => {
    await logError({ type: 'ai_loop', severity: 'warning', message: 'limite' });
    await logError({ type: 'other', severity: 'info', message: 'nada' });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].kind, 'warning');
    assert.equal(calls[0].fluxo, 'ia');
  });

  it('respeita fluxo explícito e alreadyReported', async () => {
    await logError({ type: 'other', message: 'x', fluxo: 'nomes_dia_a_dia' });
    await logError({ type: 'checkout_stripe', message: 'y', alreadyReported: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].fluxo, 'nomes_dia_a_dia');
  });
});
