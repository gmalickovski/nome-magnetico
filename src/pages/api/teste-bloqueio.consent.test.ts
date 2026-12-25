import assert from 'node:assert/strict';
import { it, mock } from 'node:test';

// A rota real com preflight real; banco, cálculo/render, Storage e entrega isolados.
const env = { APP_URL: 'https://fixture.test', TURNSTILE_SECRET_KEY: '' };
Object.assign(process.env, env);
const receiptAt = Date.parse('2026-12-22T23:59:00-03:00');
const afterPdf = receiptAt + 120_000; // muda o dia civil no Brasil
let finishPdf: (() => void) | undefined;
let finishLead: (() => void) | undefined;
let inserted: Record<string, unknown>[] = [];
let sent: { event: string; payload: Record<string, unknown> }[] = [];

mock.module('../../backend/db/supabase', { namedExports: { supabase: {
  from(table: string) {
    if (table === 'public_analysis_rate_limits') return {
      select: () => ({ eq: () => ({ gte: async () => ({ count: 0, error: null }) }) }),
      insert: async () => ({ error: null }),
    };
    assert.equal(table, 'free_analyses_leads');
    return {
      select: () => ({ eq: (column: string, email: string) => ({ order: () => ({ limit: async () => ({
        data: inserted.filter(row => row[column] === email).map(() => ({
          id: 'fixture-lead', created_at: new Date(receiptAt).toISOString(),
        })),
        error: null,
      }) }) }) }),
      insert: (record: Record<string, unknown>) => {
        inserted.push(record);
        return { select: () => ({ single: async () => ({ data: { id: 'fixture-lead' }, error: null }) }) };
      },
      update: (record: Record<string, unknown>) => ({ eq: async () => {
        if (record.status === 'complete' || record.status === 'error') finishLead?.();
        return { error: null };
      } }),
    };
  },
  storage: { from: () => ({ upload: async () => ({ error: null }) }) },
} } });
mock.module('../../backend/public-free-analysis/preview', { namedExports: { buildFreeAnalysisPreview: () => ({ score: 70, potencialMax: 90 }) } });
mock.module('../../backend/public-free-analysis/generate-free-lead-pdf', { namedExports: {
  buildFreeLeadAnalysisRecord: () => ({ record: {}, scoreLegado: 70, score: 70,
    avaliacaoV3: { score_v3: 70, nivel: { codigo: 'fixture', rotulo: 'Fixture' }, marcaDaData: [] } }),
  renderFreeLeadPdfBase64: async () => {
    await new Promise<void>(resolve => { finishPdf = resolve; });
    return 'Zml4dHVyZQ==';
  },
} });
mock.module('../../backend/numerology/score', { namedExports: { persistenciaScoreFields: () => {} } });
mock.module('../../backend/analytics/paid-attribution', { namedExports: { readPaidCampaignProperties: async () => ({}) } });
mock.module('../../backend/analytics/posthog-server', { namedExports: { getPostHogServer: () => null, captureServerEvent: async () => {}, posthogEventUuid: () => 'fixture' } });
mock.module('../../backend/analytics/free-analysis-submit', { namedExports: { captureFreeAnalysisSubmit: async () => {} } });
mock.module('../../backend/security/signedDownloadUrl', { namedExports: { signDownloadPdfPath: () => '/pdf/fixture' } });
mock.module('../../sentry/fluxo', { namedExports: { captureFluxoException: () => {} } });
mock.module('../../backend/notifications/notify', { namedExports: { notify: async (event: string, payload: Record<string, unknown>) => {
  sent.push({ event, payload });
  return true;
} } });
const { POST } = await import('./teste-bloqueio');

it('aceite público conserva o instante da requisição apesar de PDF demorado; recusa não bloqueia transacional', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: receiptAt });
  const utms = { utm_source: 'teste', utm_medium: 'email', utm_campaign: 'virada' };
  const proof = '2026-12-23T02:59:00.000Z';
  for (const opt_in of [true, false, undefined]) {
    inserted = [];
    sent = [];
    finishPdf = undefined;
    t.mock.timers.setTime(receiptAt);
    const completed = new Promise<void>(resolve => { finishLead = resolve; });
    const request = new Request('https://fixture.test/api/teste-bloqueio', {
      method: 'POST', headers: { origin: 'https://fixture.test', 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome_completo: 'Pessoa Teste', data_nascimento: '01/01/1990', email: ' Fixture+Teste@Example.TEST ', opt_in, ...utms }),
    });
    const response = await POST({ request, clientAddress: '127.0.0.1' } as never);
    assert.equal(response.status, 200);
    assert.doesNotMatch(await response.text(), /opt_in_email|fixture\+teste/i);
    assert.equal(inserted.length, 1);
    assert.equal(inserted[0].email, 'fixture@example.test');
    const row = inserted[0];
    assert.equal(row.opt_in_email, opt_in === true ? 'fixture+teste@example.test' : null);
    assert.equal(row.opt_in, opt_in === true);
    assert.equal(row.opt_in_data, opt_in === true ? proof : null);
    assert.equal(row.opt_in_origem, 'analise_gratuita_publica');
    assert.equal(row.opt_in_versao, 'analise-gratuita-email-v1');
    for (const [key, value] of Object.entries(utms)) assert.equal(row[key], value);
    for (let i = 0; i < 10 && !finishPdf; i++) await Promise.resolve();
    const release = finishPdf as (() => void) | undefined;
    assert.ok(release, 'deve chegar ao render do PDF antes da mudança do relógio');
    // Uma nova tentativa com outra escolha e a mesma chave não altera a prova em processamento.
    const retry = (email: string) => POST({ clientAddress: '127.0.0.1', request: new Request(request.url, {
      method: 'POST', headers: request.headers,
      body: JSON.stringify({ nome_completo: 'Pessoa Teste', data_nascimento: '01/01/1990', email, opt_in: !opt_in }),
    }) } as never);
    const original = { ...row };
    assert.equal((await retry('fixture@example.test')).status, 429);
    t.mock.timers.setTime(afterPdf);
    release();
    await completed;
    assert.equal(sent[0]?.event, 'free_analysis.requested');
    assert.equal(sent[0].payload.email, 'fixture@example.test');
    t.mock.timers.setTime(afterPdf + 3_600_000);
    assert.equal((await retry('fixture+outro@example.test')).status, 409);
    assert.deepEqual(inserted, [original]);
    assert.equal(sent.length, opt_in === true ? 2 : 1);
    const marketing = sent.filter(e => e.event === 'marketing.free_analysis_completed');
    assert.equal(marketing.length, opt_in === true ? 1 : 0);
    if (opt_in === true) {
      const data = marketing[0].payload;
      assert.equal(data.email, row.opt_in_email);
      assert.equal(data.analise_id, 'fixture-lead');
      assert.notEqual(data.email, row.email);
      assert.equal(data.opt_in, true);
      assert.equal(data.origem, 'analise_gratis');
      assert.equal(data.opt_in_data, proof);
      assert.equal(data.opt_in_data, row.opt_in_data);
      for (const key of Object.keys(utms)) assert.equal(data[key], row[key]);
      assert.notEqual(data.opt_in_data, new Date(afterPdf).toISOString());
      assert.equal(data.analise_data, '2026-12-23');
    }
  }
  t.mock.timers.reset();
});

it('o cliente não pode escolher outro endereço para a prova de aceite', async () => {
  inserted = [];
  sent = [];
  const request = new Request('https://fixture.test/api/teste-bloqueio', {
    method: 'POST', headers: { origin: 'https://fixture.test', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nome_completo: 'Pessoa Teste', data_nascimento: '01/01/1990',
      email: 'fixture+teste@example.test', opt_in: true, opt_in_email: 'fixture@example.test',
    }),
  });
  const response = await POST({ request, clientAddress: '127.0.0.1' } as never);
  assert.equal(response.status, 400);
  assert.deepEqual(inserted, []);
  assert.deepEqual(sent, []);
});
