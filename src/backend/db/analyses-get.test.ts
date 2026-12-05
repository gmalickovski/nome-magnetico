import assert from 'node:assert/strict';
import { beforeEach, describe, it, mock } from 'node:test';

let resposta: { data: unknown; error: { code?: string; message?: string } | null } = { data: null, error: null };

mock.module('./supabase', {
  namedExports: {
    supabase: {
      from() {
        const chain = {
          select: () => chain,
          eq: () => chain,
          single: () => Promise.resolve(resposta),
        };
        return chain;
      },
    },
  },
});

const { getAnalysis, AnalysisLookupError, isAnalysisNotFoundError } = await import('./analyses');

describe('getAnalysis (DEV-379)', () => {
  beforeEach(() => {
    resposta = { data: null, error: null };
  });

  it('devolve a linha quando existe', async () => {
    resposta = { data: { id: 'a1', user_id: 'u1' }, error: null };
    assert.deepEqual(await getAnalysis('a1'), { id: 'a1', user_id: 'u1' });
  });

  it('linha inexistente continua null', async () => {
    resposta = { data: null, error: { code: 'PGRST116', message: 'no rows' } };
    assert.equal(await getAnalysis('a1'), null);
  });

  it('id que não é UUID continua null', async () => {
    resposta = { data: null, error: { code: '22P02', message: 'invalid input syntax for type uuid' } };
    assert.equal(await getAnalysis('xyz'), null);
  });

  it('erro de banco lança AnalysisLookupError em vez de virar "não encontrada"', async () => {
    resposta = { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };
    await assert.rejects(() => getAnalysis('a1'), (err: unknown) => {
      assert.ok(err instanceof AnalysisLookupError);
      assert.equal((err as InstanceType<typeof AnalysisLookupError>).code, '57014');
      return true;
    });
  });

  it('isAnalysisNotFoundError só aceita os códigos de inexistência', () => {
    assert.equal(isAnalysisNotFoundError({ code: 'PGRST116' }), true);
    assert.equal(isAnalysisNotFoundError({ code: 'PGRST301' }), false);
    assert.equal(isAnalysisNotFoundError(null), false);
  });
});
