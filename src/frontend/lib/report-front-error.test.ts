import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';

type Scope = { tags: Record<string, string>; setTag(k: string, v: string): void; setExtra(): void };
const captured: Array<{ err: unknown; scope: Scope }> = [];
let current: Scope;

mock.module('@sentry/astro', {
  namedExports: {
    withScope: (cb: (s: Scope) => void) => {
      current = { tags: {}, setTag(k, v) { this.tags[k] = v; }, setExtra() {} };
      cb(current);
    },
    captureException: (err: unknown) => captured.push({ err, scope: current }),
  },
});

const { FLUXOS_FRONT, reportFrontError, httpError, isNetworkFailure, shouldReportFrontError } = await import('./report-front-error');

describe('reportFrontError (DEV-380)', () => {
  it('HTTP 500 vai ao Sentry com fluxo, caminho, etapa e status', () => {
    captured.length = 0;
    const sent = reportFrontError(httpError('Erro ao criar os nomes artísticos', 500), {
      fluxo: 'nomes_artistico',
      etapa: 'gerar_nomes',
      caminho: 'artistico',
    });
    assert.equal(sent, true);
    assert.deepEqual(captured[0].scope.tags, {
      fluxo: 'nomes_artistico',
      etapa: 'gerar_nomes',
      caminho: 'artistico',
      status_http: '500',
    });
  });

  it('exceção de JavaScript vai', () => {
    captured.length = 0;
    assert.equal(reportFrontError(new TypeError("Cannot read properties of undefined (reading 'x')"), { fluxo: 'questionario', etapa: 'x' }), true);
    assert.equal(captured.length, 1);
  });

  it('falha de rede pura não vai', () => {
    captured.length = 0;
    for (const msg of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.']) {
      assert.equal(isNetworkFailure(new TypeError(msg)), true, msg);
      assert.equal(reportFrontError(new TypeError(msg), { fluxo: 'pdf', etapa: 'baixar_pdf' }), false, msg);
    }
    const abort = new DOMException('aborted', 'AbortError');
    assert.equal(shouldReportFrontError(abort), false);
    assert.equal(captured.length, 0);
  });

  it('resposta 4xx não vai', () => {
    captured.length = 0;
    for (const status of [400, 403, 410, 429]) {
      assert.equal(reportFrontError(httpError('limite', status), { fluxo: 'questionario', etapa: 'avaliar_nome_digitado' }), false);
    }
    assert.equal(reportFrontError(new Error('x'), { fluxo: 'pdf', etapa: 'y', status: 404 }), false);
    assert.equal(captured.length, 0);
  });

  it('503 vai', () => {
    assert.equal(shouldReportFrontError(httpError('capacidade', 503)), true);
  });
});

describe('FLUXOS_FRONT', () => {
  it('usa só os fluxos que o servidor também tem', () => {
    assert.deepEqual([...FLUXOS_FRONT].sort(), [
      'nomes_artistico',
      'nomes_bebe',
      'nomes_dia_a_dia',
      'painel_analise',
      'pdf',
      'questionario',
    ]);
  });
});
