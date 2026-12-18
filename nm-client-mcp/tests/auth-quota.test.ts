import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { hashToken, authenticateClientToken, withClientQuota } from '../src/auth/tokens.js';
import { setMockDbClient } from '../src/db/client.js';

describe('nm-client-mcp Auth & Quota Verification (DEV-208)', () => {
  beforeEach(() => {
    setMockDbClient(null);
  });

  it('gera hash SHA-256 consistente para o token', () => {
    const hash = hashToken('nm_client_test_token_123');
    assert.equal(typeof hash, 'string');
    assert.equal(hash.length, 64);
    assert.equal(hash, hashToken('  nm_client_test_token_123  '));
  });

  it('rejeita cabeçalho ausente ou malformatado', async () => {
    const res1 = await authenticateClientToken(null);
    assert.equal(res1.ok, false);
    assert.equal(res1.status, 401);

    const res2 = await authenticateClientToken('Basic abc');
    assert.equal(res2.ok, false);
    assert.equal(res2.status, 401);
  });

  it('autentica token válido com assinatura ativa e cota disponível', async () => {
    const mockDb = {
      rpc: async (fn: string, args: any) => {
        if (fn === 'verify_client_access') {
          return {
            data: {
              ok: true,
              user_id: 'u123',
              subscription_id: 'sub456',
              quota_limit: 50,
              used_count: 5,
              remaining_quota: 45,
            },
            error: null,
          };
        }
        return { data: null, error: new Error('rpc not found') };
      },
    };

    setMockDbClient(mockDb);

    const res = await authenticateClientToken('Bearer nm_client_valid_token');
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.principal.userId, 'u123');
      assert.equal(res.principal.subscriptionId, 'sub456');
      assert.equal(res.principal.remainingQuota, 45);
    }
  });

  it('retorna 429 quando a cota de uso do plano é excedida', async () => {
    const mockDb = {
      rpc: async (fn: string) => {
        if (fn === 'verify_client_access') {
          return {
            data: {
              ok: false,
              error: 'Cota de uso excedida para este plano',
            },
            error: null,
          };
        }
        return { data: null, error: new Error('rpc not found') };
      },
    };

    setMockDbClient(mockDb);

    const res = await authenticateClientToken('Bearer nm_client_quota_full');
    assert.equal(res.ok, false);
    assert.equal(res.status, 429);
    assert.match(res.error, /Cota/);
  });

  it('retorna 403 quando a assinatura está expirada ou cancelada', async () => {
    const mockDb = {
      rpc: async (fn: string) => {
        if (fn === 'verify_client_access') {
          return {
            data: {
              ok: false,
              error: 'Acesso da assinatura expirado',
            },
            error: null,
          };
        }
        return { data: null, error: new Error('rpc not found') };
      },
    };

    setMockDbClient(mockDb);

    const res = await authenticateClientToken('Bearer nm_client_expired');
    assert.equal(res.ok, false);
    assert.equal(res.status, 403);
    assert.match(res.error, /expirado/);
  });
});

describe('DEV-478 · cota por resultado da ferramenta', () => {
  const session = { tokenHash: hashToken('fixture'), userId: 'fixture', subscriptionId: 'purchase' };
  function mockQuota(remaining: number) {
    const costs: number[] = [];
    setMockDbClient({
      async rpc(name: string, args: { p_token_hash: string; p_cost: number }) {
        assert.equal(name, 'verify_client_access');
        assert.equal(args.p_token_hash, session.tokenHash);
        costs.push(args.p_cost);
        if (remaining < args.p_cost) return { data: { ok: false, error: 'Cota excedida' } };
        remaining -= args.p_cost;
        return { data: { ok: true, user_id: 'fixture', subscription_id: 'purchase', remaining_quota: remaining } };
      },
    });
    return costs;
  }

  it('SSE e reconexão só consultam saldo e negam saldo esgotado', async () => {
    const costs = mockQuota(1);
    assert.ok((await authenticateClientToken('Bearer fixture')).ok);
    assert.ok((await authenticateClientToken('Bearer fixture')).ok);
    assert.deepEqual(costs, [0, 0]);
    const empty = mockQuota(0);
    const denied = await authenticateClientToken('Bearer fixture');
    assert.ok(!denied.ok);
    assert.equal(denied.status, 429);
    assert.deepEqual(empty, [0]);
  });

  it('falha da aplicação não debita e a sessão sem saldo não executa', async () => {
    const costs = mockQuota(1);
    await assert.rejects(withClientQuota(session, async () => { throw Error('404'); }), /404/);
    assert.deepEqual(costs, [0]);
    assert.equal(await withClientQuota(session, async () => 85), 85);
    await assert.rejects(withClientQuota(session, async () => assert.fail()), /Cota/);
    assert.deepEqual(costs, [0, 0, 1, 0]);
  });

  it('somente um resultado sai quando duas leituras disputam a última unidade', async () => {
    const costs = mockQuota(1);
    const both = await Promise.allSettled([1, 2].map(value => withClientQuota(session, async () => value)));
    assert.equal(both.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(both.filter(r => r.status === 'rejected' && /Cota/.test(r.reason.message)).length, 1);
    assert.deepEqual(costs, [0, 0, 1, 1]);
  });

  it('não entrega resultado após revogação durante a leitura', async () => {
    mockQuota(1);
    await assert.rejects(withClientQuota(session, async () => {
      setMockDbClient({ rpc: async () => ({ data: { ok: false, error: 'Compra cancelada' } }) });
      return 85;
    }), /cancelada/);
  });
});
