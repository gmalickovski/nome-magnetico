import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openLab, eligible, reconcile } from './receptor.mjs';
import { accountCreatedLead, accessLead } from '../../src/backend/notifications/lead-events.ts';

const email = 'fixture+lab@example.test';
const account = accountCreatedLead(email, 'Pessoa Teste');
const paid = accessLead('marketing.payment_confirmed', email, 'Pessoa Teste');
const refund = accessLead('marketing.access_refunded', email, '');
const instant = '2026-12-23T02:59:00.000Z';
const proof = {
  id: 'a',
  opt_in_email: email,
  opt_in: true,
  opt_in_data: instant,
  opt_in_origem: 'analise_gratuita_publica',
  opt_in_versao: 'analise-gratuita-email-v1',
};

function fixture(t, overrides = {}) {
  const path = mkdtempSync(join(tmpdir(), 'brevo-'));
  const source = { email, revision: 1, customer: false, proof };
  const contact = { lists: [8], blacklisted: false, unsubscribed: false, ...overrides };
  const open = () => openLab(join(path, 'jobs.sqlite'), source, contact);
  const f = {
    source,
    contact,
    lab: open(),
    restart() {
      f.lab.close();
      f.lab = open();
    },
  };
  t.after(() => {
    f.lab.close();
    rmSync(path, { recursive: true });
  });
  return f;
}

test('cadastro, compra, estorno e recompra usam a revisão vigente, inclusive fora de ordem', (t) => {
  const { lab, source, contact } = fixture(t, { lists: [8, 9, 21], OPT_IN: true, OPT_IN_DATA: '2025-01-01' });
  for (const [event, customer] of [
    [account, false],
    [paid, true],
    [account, true],
    [refund, false],
    [paid, false],
    [paid, true],
    [refund, true],
  ]) {
    if (source.customer !== customer) Object.assign(source, { customer, revision: source.revision + 1 });
    lab.receive(event);
    lab.receive(event);
    lab.tick(0);
    assert.deepEqual(contact.lists, [8, customer ? 9 : 21]);
    assert.equal(contact.ESTAGIO, customer ? 'cliente' : 'cadastrado_sem_compra');
    assert.equal(contact.OPT_IN_DATA, '2025-01-01');
    assert.equal(contact.OPT_IN, true);
  }
  assert.equal(lab.receipts().length, 4);
});

const free = {
  event: 'marketing.free_analysis_completed',
  payload: {
    email,
    analise_id: 'a',
    origem: 'analise_gratis',
    opt_in: true,
    opt_in_data: instant,
  },
};

test('prova incompleta ou divergente não usa hora de entrega, nem cria tarefa DOI', (t) => {
  const { lab, source } = fixture(t);
  for (const change of [
    ...[
      undefined,
      null,
      '2026-12-22',
      '2026-12-22T10:00:00',
      '2026-02-30T00:00:00Z',
      'ontem',
      '2026-12-23T03:00:00Z',
    ].map((opt_in_data) => ({ opt_in_data })),
    { opt_in: 'true' },
    { opt_in: false },
    { origem: '' },
    { analise_id: 'b' },
  ])
    assert.equal(lab.receive({ ...free, payload: { ...free.payload, ...change } }), 204);
  for (const change of [
    { opt_in_email: 'fixture@example.test' },
    { opt_in_versao: null },
    { opt_in_origem: '' },
    { opt_in: false },
    { opt_in_data: null },
  ]) {
    source.proof = { ...proof, ...change };
    assert.equal(lab.receive(free), 204);
  }
  assert.equal(lab.receive({ ...free, data: account.data }), 400);
  assert.equal(lab.receive({ payload: free.payload }), 400);
  assert.equal(lab.receipts().length, 0);
});

test('estágio não concede nem revoga permissão, mesmo com campos extras', (t) => {
  const { lab, source, contact } = fixture(t);
  for (const event of [account, paid, refund]) {
    source.revision++;
    source.customer = event === paid;
    lab.receive({ ...event, data: { ...event.data, opt_in: true, opt_in_data: instant } });
    lab.tick(0);
    assert.equal(contact.OPT_IN, undefined);
    assert.equal(eligible(contact, 'mapa'), false);
    assert.deepEqual(contact.lists, [8, source.customer ? 9 : 21]);
  }
});

test('revalida descadastro, blacklist, prova e data anterior ao processar', (t) => {
  for (const change of [
    { unsubscribed: true },
    { blacklisted: true },
    { blacklisted: undefined },
    { OPT_IN_DATA: '2026-12-24' },
    { revoked: true },
  ]) {
    const { lab, source, contact } = fixture(t, { OPT_IN: false });
    lab.receive(free);
    if (change.revoked) source.proof = null;
    else Object.assign(contact, change);
    const before = structuredClone(contact);
    lab.tick(0);
    assert.deepEqual(contact, before);
    assert.equal(lab.receipts()[0].state, 'skipped');
    assert.equal(
      eligible({ ...contact, OPT_IN: true, confirmedProducts: ['mapa'], unsubscribed: true }, 'mapa'),
      false,
    );
  }
});

test('recibo sobrevive ao reinício, reentrega não duplica, reparo é somente leitura', (t) => {
  const f = fixture(t);
  Object.assign(f.source, { revision: 2, customer: true });
  const original = structuredClone(f.source);
  assert.equal(f.lab.receive(paid), 202);
  f.restart();
  f.lab.tick(0, 'before');
  f.restart();
  assert.deepEqual(reconcile(f.source, f.contact), { lists: 1, stage: 1 });
  assert.deepEqual(f.contact.lists, [8]);
  f.lab.receive(paid);
  f.lab.tick(0);
  assert.equal(f.lab.receipts()[0].attempts, 1);
  f.lab.tick(1, 'after');
  f.restart();
  f.lab.tick(3);
  assert.deepEqual(
    f.lab.receipts().map((r) => [r.state, r.attempts]),
    [['done', 3]],
  );
  assert.deepEqual(f.contact.lists, [8, 9]);
  assert.deepEqual(reconcile(f.source, f.contact), { lists: 0, stage: 0 });
  assert.deepEqual(f.source, original);
});

test('falha persistente vai para revisão, leitura incerta e trabalho obsoleto não rebaixam', (t) => {
  const { lab, source, contact } = fixture(t);
  lab.receive(account);
  lab.tick(0, 'before');
  Object.assign(source, { customer: true, revision: 2 });
  lab.receive(paid);
  lab.tick(0);
  lab.tick(1);
  assert.deepEqual(contact.lists, [8, 9]);
  source.customer = null;
  assert.equal(lab.receive(refund), 503);
  assert.deepEqual(reconcile(source, contact), { unknown: 1 });
  lab.receive(free);
  for (const now of [0, 1, 3, 9]) lab.tick(now, 'before');
  assert.deepEqual(
    lab.receipts().map((r) => r.state),
    ['skipped', 'done', 'review'],
  );
});

test('produtor real → POST interceptado → recibo, projeção e separação por produto', async (t) => {
  const { lab, contact, source } = fixture(t);
  const endpoint = 'https://fixture.test/leads';
  process.env.N8N_WEBHOOK_MARKETING = endpoint;
  process.env.N8N_EVENTS_WEBHOOK_SECRET = 'local-fixture';
  const seen = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, endpoint);
    assert.equal(init.method, 'POST');
    assert.equal(init.headers.Authorization, 'local-fixture');
    const body = JSON.parse(init.body);
    seen.push(body.event);
    return new Response(null, { status: lab.receive(body) });
  });
  const { publishAccountCreated, notifyLeadEvent } =
    await import('../../src/backend/notifications/notify.ts');
  const { sendFreeAnalysisMarketingEvent } =
    await import('../../src/backend/marketing/free-analysis-completed.ts');
  assert.equal(await publishAccountCreated(email, 'Pessoa Teste'), true);
  lab.tick(0);
  for (const event of [paid, refund]) {
    source.customer = event === paid;
    source.revision++;
    assert.equal(await notifyLeadEvent(event), true);
    lab.tick(0);
    assert.deepEqual(contact.lists, [8, source.customer ? 9 : 21]);
  }
  for (const optIn of [false, true, true])
    await sendFreeAnalysisMarketingEvent({
      email,
      nomeCompleto: 'Pessoa Teste',
      analiseId: 'a',
      score: 70,
      concluidaEm: '2026-12-24T00:01:00Z',
      optIn,
      optInEm: '2026-12-22T23:59:00-03:00',
    });
  lab.tick(0);
  assert.deepEqual(seen, [account.event, paid.event, refund.event, free.event, free.event]);
  assert.equal(lab.receipts().length, 4);
  assert.equal(contact.OPT_IN_DATA, '2026-12-23');
  assert.deepEqual(contact.lists, [8, 21, 7]);
  assert.equal(eligible(contact, 'mapa'), false);
  contact.confirmedProducts = ['mapa'];
  assert.equal(eligible(contact, 'mapa'), true);
  assert.equal(eligible(contact, 'pro'), false);
  contact.blacklisted = true;
  assert.equal(eligible(contact, 'mapa'), false);
});
