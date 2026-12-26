import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { classifySentryGroup, collectSentryWindow, nextSentryCursor, openIncidentStore } from './dev447-sentry-collector.mjs';

const scope = { org: 'studio-mlk', project: 'nome-magnetico-teste', environment: 'test' };
const at = (time) => Date.parse(`2026-12-12T${time}:00Z`);
const cp = at('15:00');
const now = at('15:31');
const none = '<https://example.test/?cursor=unused>; rel="next"; results="false"; cursor="unused"';
const next = (cursor) => `<https://ignored.example.test/not-followed>; rel="next"; results="true"; cursor="${cursor}"`;
const record = (id = '101', first = '15:01', last = first, extra = {}) => ({
  id, project: { slug: scope.project }, firstSeen: new Date(at(first)).toISOString(),
  lastSeen: new Date(at(last)).toISOString(), level: 'error',
  title: 'raw fixture private@example.test', culprit: 'never persisted', ...extra,
});

function scoped(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dev447-sentry-'));
  const path = join(dir, 'outbox.db');
  const stores = [];
  t.after(() => {
    for (const store of stores) store.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const connect = (requestedScope = scope) => {
    const store = openIncidentStore(path, requestedScope, cp);
    stores.push(store);
    return store;
  };
  return { store: connect(), connect };
}

function poll(store, fetchPage, overrides = {}) {
  return collectSentryWindow({ scope, store, now, classify: classifySentryGroup, fetchPage, ...overrides });
}

test('cron atrasado recupera página 2 usando janela durável e Link, sem encaminhar dados pessoais', async (t) => {
  const {store, connect} = scoped(t);
  const urls = [];
  const r = await poll(store, async (path) => {
    const url = new URL(path, 'https://sentry.example.test');
    urls.push(url);
    return url.searchParams.has('cursor')
      ? { issues: [record('102')], link: none }
      : { issues: [record('101','15:03')], link: next('0123:100:0') };
  });
  assert.equal(r.pages, 2);
  assert.equal(urls[0].searchParams.get('start'), new Date(at('14:55')).toISOString());
  assert.equal(urls[0].searchParams.get('sort'),'date');
  assert.equal(urls[1].origin, urls[0].origin);
  assert.equal(urls[1].searchParams.get('cursor'),'0123:100:0');
  assert.equal(connect().getCheckpoint(), at('15:29'));
  assert.deepEqual(store.list().map(({id,dest})=>[id,dest]), [['101','linear'],['101','slack'],['102','linear'],['102','slack']]);
  assert.doesNotMatch(JSON.stringify(store.list()), /private@example|culprit|title/);
});

test('falha de página, Link ausente, cursor repetido e teto de páginas não avançam o checkpoint', async (t) => {
  const {store} = scoped(t);
  await assert.rejects(poll(store, async (path) => {
    if (path.includes('cursor=')) throw new Error('page_two_missing');
    return {issues:[record()],link:next('cursor_2')};
  }), /page_two_missing/);
  await assert.rejects(poll(store, async () => ({issues:[]})), /missing_pagination_header/);
  await assert.rejects(poll(store, async () => ({issues:[],link:next('same')})), /repeated_cursor/);
  await assert.rejects(poll(store, async () => ({issues:[record()],link:next('continuar')}), {maxPages:1}), /incomplete_window_page_limit/);
  assert.deepEqual(store.list(), []);
  assert.equal(store.getCheckpoint(), cp);
});

test('webhook autenticado, polling sobreposto e reentrega mantêm só um item por destino', async (t) => {
  const {store,connect} = scoped(t);
  store.recordWebhook(record(), 'novo');
  const p = connect();
  await poll(p, async () => ({ issues: [record('101', '15:01', '15:04')], link:none }));
  p.recordWebhook(record('101','15:01','15:03'), 'novo');
  assert.equal(p.list().length,2);
  assert.equal(p.list()[0].last_seen,at('15:04'));
  assert.equal(store.claim('101','linear',now),true);
  assert.equal(p.claim('101','linear',now),false);
  assert.equal(store.settle('101','linear','delivered','TEST-101'),true);
  assert.equal(p.claim('101','slack',now),true);
  assert.equal(p.settle('101','slack','known_failed'),true);
  assert.equal(store.claim('101','slack',now),true);
  assert.equal(store.settle('101','slack','delivered','12345.678'),true);
  p.recordWebhook(record('101','15:01','15:21'), 'regressao');
  assert.deepEqual(connect().list().map(x=>[x.dest,x.status,x.receipt]),[['linear','delivered','TEST-101'],['slack','delivered','12345.678']]);
  assert.equal(p.list()[0].kind,'regressao');
});

test('aceite perdido e queda após reserva não permitem segundo envio automático', (t) => {
  const {store,connect} = scoped(t);
  store.recordWebhook(record(), 'novo');
  assert.equal(store.claim('101','slack',now),true);
  assert.equal(store.settle('101','slack','uncertain'),true);
  assert.equal(store.claim('101','linear',now),true);
  const restarted = connect();
  assert.equal(restarted.claim('101','slack',now+60_000),false);
  assert.equal(restarted.claim('101','linear',now+60_000),false);
  assert.deepEqual(restarted.list().map(x=>x.status),['claimed','uncertain']);
});

test('ignora smoke comprovado, recusa comercial e grupo antigo sem regressão; não silencia erro novo', async (t) => {
  const {store} = scoped(t);
  const policy = new Map([['101','verified_smoke'],['102','commercial_decline']]);
  const issues = [record('101'),record('102'),record('103','14:12','15:02'),record('104'),record('105','14:12','15:09',{substatus:'regressed'})];
  await poll(store, async () => ({issues,link:none}), {
    classify: (issue, window) => classifySentryGroup(issue, window, policy.get(issue.id)),
  });
  assert.deepEqual(store.list().map(x=>[x.id,x.kind]),[['104','novo'],['104','novo'],['105','regressao'],['105','regressao']]);
});

test('outra origem lógica não cruza dados e checkpoint concorrente antigo nunca sobrescreve', async(t) => {
  const {store,connect} = scoped(t);
  await assert.rejects(poll(store, async () => ({issues:[record('333','15:01','15:01',{project:{slug:'outro'}})],link:none})),/unexpected_poll_project/);
  const p = connect();
  await assert.rejects(poll(store, async () => {
    await poll(p, async()=>({issues:[record('777')],link:none}));
    return {issues:[record('444')],link:none};
  }),/checkpoint_changed/);
  assert.deepEqual(store.list().map(x=>x.id), ['777','777']);
  assert.equal(connect({...scope, environment:'qa'}).list().length,0);
});

test('cursor não confirmado e candidato sem classificação são tratados como falha visível', async(t) => {
  const {store} = scoped(t);
  assert.throws(()=>nextSentryCursor('<fake>; rel="next"; results="true"'),/missing_next_cursor/);
  await assert.rejects(poll(store, async () => ({issues:[record()],link:none}),{classify:()=>undefined}),/invalid_incident/);
  assert.equal(store.getCheckpoint(),cp);
});

test('coleta não usa nem avança o marco de outro ambiente, projeto ou organização', async t => {
  const { store } = scoped(t);
  for (const change of [{ environment: 'qa' }, { project: 'outro' }, { org: 'outra' }]) {
    await assert.rejects(poll(store, async () => assert.fail('consulta indevida'), {
      scope: { ...scope, ...change },
    }), /scope_mismatch/);
  }
  assert.equal(store.getCheckpoint(), cp);
  assert.deepEqual(store.list(), []);
});
