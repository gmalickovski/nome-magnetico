import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';

type Scope = {
  tags: Record<string, string>;
  extras: Record<string, unknown>;
  level?: string;
  setTag(k: string, v: string): void;
  setExtra(k: string, v: unknown): void;
  setLevel(l: string): void;
};

const captured: Array<{ kind: 'exception' | 'message'; payload: unknown; scope: Scope }> = [];
let current: Scope;

mock.module('@sentry/astro', {
  namedExports: {
    withScope: (cb: (s: Scope) => void) => {
      current = {
        tags: {},
        extras: {},
        setTag(k, v) { this.tags[k] = v; },
        setExtra(k, v) { this.extras[k] = v; },
        setLevel(l) { this.level = l; },
      };
      cb(current);
    },
    captureException: (e: unknown) => captured.push({ kind: 'exception', payload: e, scope: current }),
    captureMessage: (m: string) => captured.push({ kind: 'message', payload: m, scope: current }),
  },
});

const { reportRouteError, captureFluxoWarning } = await import('./fluxo');

describe('reportRouteError', () => {
  it('manda ao Sentry com a tag fluxo e só escalares', () => {
    captured.length = 0;
    reportRouteError('nomes_artistico', new Error('boom'), {
      rota: 'artistic-names',
      fase: 'gerar',
      // @ts-expect-error: o JS não impede objeto; o helper descarta
      nome: { completo: 'Fulano de Tal' },
    });
    assert.equal(captured.length, 1);
    assert.equal(captured[0].scope.tags.fluxo, 'nomes_artistico');
    assert.equal(captured[0].scope.extras.rota, 'artistic-names');
    assert.equal('nome' in captured[0].scope.extras, false);
  });

  it('aviso sai com nível warning e a tag do fluxo', () => {
    captured.length = 0;
    captureFluxoWarning('ia', 'fallback', { tarefa: 'analise' });
    assert.equal(captured[0].kind, 'message');
    assert.equal(captured[0].scope.level, 'warning');
    assert.equal(captured[0].scope.tags.fluxo, 'ia');
  });
});
