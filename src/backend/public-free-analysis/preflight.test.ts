import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { HONEYPOT_FIELD } from './guards';
import { runFreeAnalysisPreflight } from './preflight';
const TEST_ORIGIN = 'https://analise.test';

let savedAppUrl: string | undefined;

beforeEach(() => {
  savedAppUrl = process.env.APP_URL;
  process.env.APP_URL = TEST_ORIGIN;
});

afterEach(() => {
  if (savedAppUrl === undefined) delete process.env.APP_URL;
  else process.env.APP_URL = savedAppUrl;
});

function buildRequest(
  body: Record<string, unknown>,
  origin = TEST_ORIGIN,
) {
  return new Request(`${origin}/api/teste-bloqueio`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      origin,
    },
    body: JSON.stringify(body),
  });
}

function mockSupabase(options?: {
  hourCount?: number;
  dayCount?: number;
  leadCreatedAt?: string | null;
}) {
  const hourCount = options?.hourCount ?? 0;
  const dayCount = options?.dayCount ?? 0;
  const leadCreatedAt = options?.leadCreatedAt ?? null;
  let rateCall = 0;

  return {
    from(table: string) {
      if (table === 'public_analysis_rate_limits') {
        return {
          select() {
            return {
              eq() {
                return {
                  gte: async () => {
                    rateCall += 1;
                    const count = rateCall === 1 ? hourCount : dayCount;
                    return { count, error: null };
                  },
                };
              },
            };
          },
        };
      }
      if (table === 'free_analyses_leads') {
        return {
          select() {
            return {
              eq() {
                return {
                  order() {
                    return {
                      limit: async () => ({
                        data: leadCreatedAt
                          ? [{ id: 'lead-1', created_at: leadCreatedAt }]
                          : [],
                        error: null,
                      }),
                    };
                  },
                };
              },
            };
          },
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  } as unknown as SupabaseClient;
}

const validBody = {
  nome_completo: 'Maria Silva',
  data_nascimento: '15/03/1990',
  email: 'maria@email.com',
  [HONEYPOT_FIELD]: '',
};

describe('runFreeAnalysisPreflight', () => {
  it('happy path', async () => {
    const result = await runFreeAnalysisPreflight(
      buildRequest(validBody),
      mockSupabase(),
      { allowLocalhostOrigins: false },
    );
    assert.equal('ok' in result && result.ok, true);
    if ('ok' in result && result.ok) {
      assert.equal(result.dedupEmail, 'maria@email.com');
      assert.equal(result.marketingEmail, 'maria@email.com');
      assert.equal(result.posthog_distinct_id, undefined);
    }
  });

  it('separa chave antispam da identidade lower(trim(email)) do contato', async () => {
    const result = await runFreeAnalysisPreflight(
      buildRequest({ ...validBody, email: '  MARIA+Teste@Email.COM  ', opt_in: true }),
      mockSupabase(),
    );
    assert.ok('ok' in result && result.ok);
    assert.equal(result.dedupEmail, 'maria@email.com');
    assert.equal(result.marketingEmail, 'maria+teste@email.com');
  });

  it('carrega apenas o identificador opaco para o funil do PostHog', async () => {
    const id = '019af9f2-48f0-7a88-9a68-3c0202feb366';
    const result = await runFreeAnalysisPreflight(
      buildRequest({ ...validBody, analytics_consent: true, posthog_distinct_id: id }),
      mockSupabase(),
    );
    assert.ok('ok' in result);
    assert.equal(result.posthog_distinct_id, id);
    assert.equal(result.ads_consent, false);

    for (const analytics_consent of [false, undefined]) {
      const declined = await runFreeAnalysisPreflight(
        buildRequest({ ...validBody, analytics_consent, ads_consent: true, posthog_distinct_id: id }), mockSupabase(),
      );
      assert.ok('ok' in declined);
      assert.equal(declined.posthog_distinct_id, undefined);
      assert.equal(declined.ads_consent, false);
    }

    const invalid = await runFreeAnalysisPreflight(
      buildRequest({ ...validBody, posthog_distinct_id: validBody.email }),
      mockSupabase(),
    );
    assert.ok('status' in invalid);
    assert.equal(invalid.status, 400);
  });

  it('honeypot retorna 200 falso', async () => {
    const result = await runFreeAnalysisPreflight(
      buildRequest({ ...validBody, [HONEYPOT_FIELD]: 'http://bot' }),
      mockSupabase(),
      { allowLocalhostOrigins: false },
    );
    assert.equal('status' in result && result.status, 200);
    if ('body' in result) {
      assert.equal(result.body.success, true);
    }
  });

  it('origem inválida retorna 403', async () => {
    const result = await runFreeAnalysisPreflight(
      buildRequest(validBody, 'https://evil.example'),
      mockSupabase(),
      { allowLocalhostOrigins: false },
    );
    assert.equal('status' in result && result.status, 403);
  });

  it('input inválido retorna 400', async () => {
    const result = await runFreeAnalysisPreflight(
      buildRequest({ ...validBody, email: 'invalido' }),
      mockSupabase(),
      { allowLocalhostOrigins: false },
    );
    assert.equal('status' in result && result.status, 400);
  });

  it('rate limit por IP retorna 429', async () => {
    const result = await runFreeAnalysisPreflight(
      buildRequest(validBody),
      mockSupabase({ hourCount: 3, dayCount: 3 }),
      { allowLocalhostOrigins: false },
    );
    assert.equal('status' in result && result.status, 429);
    if ('body' in result) {
      assert.equal(result.body.code, 'public_rate_limit');
    }
  });

  it('e-mail duplicado antigo retorna 409', async () => {
    const old = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const result = await runFreeAnalysisPreflight(
      buildRequest(validBody),
      mockSupabase({ leadCreatedAt: old }),
      { allowLocalhostOrigins: false },
    );
    assert.equal('status' in result && result.status, 409);
    if ('body' in result) {
      assert.equal(result.body.error, 'already_requested');
    }
  });

  it('deduplica e-mail com tag +', async () => {
    const old = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const result = await runFreeAnalysisPreflight(
      buildRequest({ ...validBody, email: 'maria+promo@email.com' }),
      mockSupabase({ leadCreatedAt: old }),
      { allowLocalhostOrigins: false },
    );
    assert.equal('status' in result && result.status, 409);
  });

  it('repassa opt_in true quando enviado', async () => {
    const result = await runFreeAnalysisPreflight(
      buildRequest({ ...validBody, opt_in: true }),
      mockSupabase(),
      { allowLocalhostOrigins: false },
    );
    assert.ok('ok' in result && result.ok);
    if ('ok' in result && result.ok) {
      assert.equal(result.opt_in, true);
    }
  });

  it('repassa opt_in false quando enviado', async () => {
    const result = await runFreeAnalysisPreflight(
      buildRequest({ ...validBody, opt_in: false }),
      mockSupabase(),
      { allowLocalhostOrigins: false },
    );
    assert.ok('ok' in result && result.ok);
    if ('ok' in result && result.ok) {
      assert.equal(result.opt_in, false);
    }
  });

  it('rejeita opt_in não booleano', async () => {
    const result = await runFreeAnalysisPreflight(
      buildRequest({ ...validBody, opt_in: 'sim' }),
      mockSupabase(),
      { allowLocalhostOrigins: false },
    );
    assert.equal('status' in result && result.status, 400);
  });
});
