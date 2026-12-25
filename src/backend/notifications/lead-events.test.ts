import assert from 'node:assert/strict';
import { after, beforeEach, describe, it, mock } from 'node:test';
import { createServer } from 'node:http';
import { accountCreatedLead, accessLead, shouldPublishAccessLead } from './lead-events';

const future = '2099-01-01T00:00:00Z';
const customer = { id: 'fixture-user', email: ' Client@EXAMPLE.TEST ', nome: 'Maria da Silva', role: 'user' };
let existing = false;
let profileError = false;
let duplicateSignUp = false;
let lookupError = false;
let subscriptionRows: Record<string, unknown>[] = [];
const tables: string[] = [];
const received: { data: any; auth?: string; path?: string }[] = [];
let responseStatus = 200;
const receiver = createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk);
  received.push({ data: JSON.parse(Buffer.concat(chunks).toString()), auth: req.headers.authorization, path: req.url });
  res.writeHead(responseStatus, { 'Content-Type': 'application/json' });
  res.end('{}');
});
await new Promise<void>(resolve => receiver.listen(0, '127.0.0.1', resolve));
const port = (receiver.address() as { port: number }).port;
const url = `http://127.0.0.1:${port}/webhook-test/nm-email-marketing-teste-v2`;
const env = { N8N_WEBHOOK_MARKETING: url, N8N_EVENTS_WEBHOOK_SECRET: 'fixture-only-header', SUPABASE_URL: 'http://127.0.0.1:1', PUBLIC_SUPABASE_ANON_KEY: 'fixture-anon', APP_URL: 'http://127.0.0.1:1' };
const previousEnv = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
after(async () => {
  await new Promise<void>(resolve => receiver.close(() => resolve()));
  for (const [k, v] of Object.entries(previousEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
});

mock.module('@supabase/supabase-js', { namedExports: { createClient: () => ({ auth: { signUp: async () => ({ data: { user: { ...customer, identities: duplicateSignUp ? [] : [{}] } }, error: null }) } }) } });
mock.module('../db/supabase', { namedExports: {
  supabase: {
    from: (table: string) => {
      tables.push(table);
      if (table === 'subscriptions') return { select: () => ({ eq: async () => ({ data: subscriptionRows, error: null }) }) };
      assert.equal(table, 'profiles'); // nenhuma análise/consentimento histórico é consultado
      return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: existing ? customer : null, error: lookupError ? new Error('fixture') : null }), single: async () => ({ data: customer, error: null }) }) }), update: () => ({ eq: async () => ({ error: null }) }) };
    },
    rpc: async () => ({ error: profileError ? new Error('fixture-profile') : null }),
    auth: { admin: { updateUserById: async () => ({ error: null }) } },
  },
  createUserClient: () => { throw new Error('not used'); },
} });
mock.module('../../sentry/fluxo', { namedExports: { captureFluxoException: () => {}, reportRouteError: () => {} } });
const { notifyLeadEvent, publishAccessAttributes, notify } = await import('./notify');
const { sendFreeAnalysisMarketingEvent } = await import('../marketing/free-analysis-completed');
const { POST: register } = await import('../../pages/api/auth/register');
const { POST: ensure } = await import('../../pages/api/auth/ensure-profile');
const createRequest = () => new Request('http://localhost/api/auth/register', { method: 'POST', body: JSON.stringify({ nome: 'Maria da Silva', email: 'Client@EXAMPLE.TEST', password: 'fixture-password', opt_in: true }) });
function row(id: string, refunded_at: string | null = null) { return { id, product_type: 'nome_social', starts_at: '2026-01-01', ends_at: future, refunded_at, payment_provider: 'stripe' }; }
const input = { event: 'marketing.payment_confirmed' as const, origem: 'compra' as const, userId: customer.id, productType: 'nome_social', subscription: { id: 'paid', starts_at: '2026-01-01', ends_at: future } };

describe('DEV-388 · app → receptor TESTE v2, sem rede externa', () => {
  beforeEach(() => { Object.assign(process.env, env); existing = false; profileError = false; duplicateSignUp = false; lookupError = false; subscriptionRows = [row('paid')]; tables.length = 0; received.length = 0; responseStatus = 200; });
  it('normaliza e-mail e separa nome; nunca converte cadastro em consentimento', () => {
    assert.deepEqual(accountCreatedLead(customer.email, customer.nome), { event: 'marketing.account_created', data: { email: 'client@example.test', nome: 'Maria', sobrenome: 'da Silva', opt_in: false, origem: 'cadastro' } });
    assert.equal(accountCreatedLead('bad', 'X'), null);
  });
  it('emite cadastro real da rota após perfil gravado; ignora opt_in não reconhecido pelo formulário', async () => {
    const response = await register({request: createRequest()} as never);
    assert.equal(response.status, 200);
    assert.deepEqual(received, [{ data: accountCreatedLead(customer.email, customer.nome), auth: env.N8N_EVENTS_WEBHOOK_SECRET, path: '/webhook-test/nm-email-marketing-teste-v2' }]);
  });
  it('não emite cadastro duplicado, signup mascarado nem perfil com erro', async () => {
    existing = true; assert.equal((await register({request: createRequest()} as never)).status, 400);
    existing = false; duplicateSignUp = true; assert.equal((await register({request: createRequest()} as never)).status, 400);
    duplicateSignUp = false; lookupError = true; assert.equal((await register({request: createRequest()} as never)).status, 503);
    lookupError = false; profileError = true; await register({request: createRequest()} as never);
    assert.equal(received.length, 0);
  });
  it('perfil novo de login existente em outro app emite uma vez; login comum não regride', async () => {
    const ctx = { request: new Request('http://localhost/api/auth/ensure-profile', {method:'POST'}), locals: { user: { id: customer.id, email: 'client@example.test', user_metadata: { nome: customer.nome } } } };
    assert.equal((await ensure(ctx as never)).status, 200);
    existing = true; assert.equal((await ensure(ctx as never)).status, 200);
    assert.equal(received.length, 1);
    lookupError = true; assert.equal((await ensure(ctx as never)).status, 500);
    assert.equal(received.length, 1);
  });
  it('compra usa perfil e estado persistido, sem ler opt-in histórico; envelope mínimo', async () => {
    existing = true;
    await publishAccessAttributes(input);
    assert.deepEqual(received[0]?.data, { event: 'marketing.payment_confirmed', data: { email: 'client@example.test', nome: 'Maria', origem: 'pagamento' } });
    assert.deepEqual(tables.sort(), ['profiles', 'subscriptions']);
    assert.equal(received[0]?.auth, env.N8N_EVENTS_WEBHOOK_SECRET);
  });
  it('estorno confirmado emite apenas e-mail, inclusive em repetição; não mexe em opt-in', async () => {
    existing = true; subscriptionRows = [row('paid', '2026-01-02')];
    const refund = { ...input, event:'marketing.access_refunded' as const, origem: 'reembolso' as const };
    await publishAccessAttributes(refund); await publishAccessAttributes(refund);
    assert.equal(received.length, 2);
    for (const event of received) assert.deepEqual(event.data, { event: 'marketing.access_refunded', data: { email: 'client@example.test' } });
  });
  it('ignora compra de registro já estornado; estorno antigo não regride outro acesso comercial ativo', async () => {
    existing = true; subscriptionRows = [row('paid', '2026-01-02'), row('newer')];
    await publishAccessAttributes(input);
    await publishAccessAttributes({ ...input, event:'marketing.access_refunded', origem:'reembolso' });
    assert.equal(received.length, 0);
    assert.equal(shouldPublishAccessLead('marketing.access_refunded', 'x', [], new Date()), false);
    subscriptionRows = [{ ...row('paid'), payment_provider: 'test' }]; await publishAccessAttributes(input);
    assert.equal(received.length, 0);
  });
  it('bloqueio integral mantém a âncora, preserva outro direito e nunca reutiliza opt-in', async () => {
    existing = true;
    const blocked = { ...row('paid'), refund_blocked: true };
    const refund = { ...input, event: 'marketing.access_refunded' as const, origem: 'reembolso' as const };
    subscriptionRows = [blocked];
    await publishAccessAttributes(input);
    assert.equal(received.length, 0);
    for (const payment_provider of ['stripe', 'asaas', 'trial']) {
      subscriptionRows = [blocked, { ...row('another'), payment_provider, product_type: 'nome_bebe' }];
      await publishAccessAttributes(refund);
      assert.equal(received.length, 0);
    }
    subscriptionRows = [blocked, { ...row('old'), refund_blocked: true }, { ...row('later'), starts_at: future }];
    await publishAccessAttributes(refund);
    assert.deepEqual(received.map(r => r.data), [{ event: 'marketing.access_refunded', data: { email: 'client@example.test' } }]);
  });
  it('mantém envelope legado de análise grátis e isola a credencial de teste', async () => {
    await sendFreeAnalysisMarketingEvent({
      email: ' Fixture+Lead@Example.TEST ', nomeCompleto: 'Pessoa Teste', analiseId: 'fixture-lead',
      score: 70, concluidaEm: '2026-12-23T02:00:00Z', optIn: true,
      optInEm: '2026-12-22T18:45:00-03:00', analysisUrl: 'https://example.test/resultado',
      offerUrl: 'https://example.test/oferta', checkoutUrl: 'https://example.test/checkout',
    });
    assert.equal(received[0].data.event, 'marketing.free_analysis_completed');
    assert.equal(received[0].data.payload.opt_in, true);
    assert.equal(received[0].data.payload.opt_in_data, '2026-12-22T21:45:00.000Z');
    assert.equal(received[0].data.payload.email, 'fixture+lead@example.test');
    assert.equal(received[0].data.payload.origem, 'analise_gratis');
    assert.equal(received[0].auth, env.N8N_EVENTS_WEBHOOK_SECRET);
    assert.equal(received[0].data.data, undefined);
  });
  it('não envia análise grátis com aceite sem prova, origem errada, data falsa ou header ausente', async () => {
    const valid = { email: 'fixture@example.test', opt_in: true, opt_in_data: '2026-12-22T18:45:00-03:00', origem: 'analise_gratis' };
    for (const invalid of [
      { ...valid, opt_in_data: undefined }, { ...valid, opt_in_data: '2026-12-22' },
      { ...valid, opt_in: 'true' }, { ...valid, opt_in: false }, { ...valid, origem: 'pagamento' },
    ]) assert.equal(await notify('marketing.free_analysis_completed', invalid), false);
    delete process.env.N8N_EVENTS_WEBHOOK_SECRET;
    assert.equal(await notify('marketing.free_analysis_completed', valid), false);
    assert.equal(received.length, 0);
  });
  it('falha de webhook não invalida cadastro; não repete entrega; sem header não dispara', async () => {
    responseStatus = 503;
    assert.equal((await register({request:createRequest()} as never)).status, 200);
    assert.equal(received.length, 1);
    delete process.env.N8N_EVENTS_WEBHOOK_SECRET;
    assert.equal(await notifyLeadEvent(accessLead('marketing.payment_confirmed', customer.email, customer.nome)), false);
    assert.equal(received.length, 1);
  });
});
