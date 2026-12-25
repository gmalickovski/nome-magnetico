import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveEntry, type Entry, type Grant, type Source } from './access';

const scope = { sessionUserId: 'fixture', ownerId: 'fixture' };
const day = 86_400_000;
const now = day * 29;
const common = { status: 'active', startsAt: 0 } as const;
const h: Grant = { ...common, product: 'harmonizacao' };
const m: Grant = { ...common, product: 'mapa', edition: 'v1' };
const c: Grant = { ...common, product: 'ciclo', paidUntil: 31 * day };
const p: Grant = { ...common, product: 'pro', paidUntil: 31 * day };
const chapter = { product: 'mapa', edition: 'v1', view: 'chapter' } as const;

function run(grants: Grant[], entry: Entry = { kind: 'login' }, time = now, simulatePro = false) {
  const source: Source = async ownerId => ({
    ownerId, grants, legacy: [{ id: 'v1', history: true, pdf: false }, { id: 'paid', history: true, pdf: true }],
  });
  return resolveEntry(scope, source, entry, time, { enabled: true, simulatePro });
}

for (const grants of [[], [c], [h], [m], [h,c], [m,c], [m,h], [m,h,c]]) {
  test('login pessoal: ' + (grants.map(g => g.product).join('+') || 'Essência'), async () => {
    const personal = [c,h,m].filter(g => grants.includes(g)).map(g => g.product);
    assert.deepEqual(await run(grants), {
      destination: personal.length === 1 ? personal[0] : 'hub', personal,
      featureEssencia: !personal.length, pro: false, switchable: false,
    });
    assert.equal((await run(grants, { kind: 'link', target: 'essencia' })).destination, 'essencia');
    assert.equal((await run(grants, { kind: 'hub' })).destination, 'hub');
  });
}

test('sem leitura para terceiros, sessão ausente ou flag desligada', async () => {
  const fail: Source = async () => assert.fail('read');
  for (const sessionUserId of [null, '', 'other']) {
    assert.equal((await resolveEntry({ ...scope, sessionUserId }, fail, { kind: 'link', target: chapter },
      now, { enabled: true })).destination, 'denied');
  }
  assert.equal((await resolveEntry(scope, fail, { kind: 'login' }, now)).destination, 'legacy');
  const wrong: Source = async () => ({ ownerId: 'other', grants: [m], legacy: [] });
  assert.equal((await resolveEntry(scope, wrong, { kind: 'login' }, now, { enabled: true })).destination, 'denied');
});

test('link e hub deliberados ganham da intenção passiva, retomadas são explícitas', async () => {
  for (const kind of ['hub', 'login', 'prepurchase', 'checkout-return'] as const) {
    assert.equal((await run([m], { kind, passiveCheckout: true })).destination, kind === 'login' ? 'mapa' : kind);
  }
  const link = { kind: 'link', target: chapter, passiveCheckout: true } as const;
  assert.deepEqual((await run([m,c], link)).destination, chapter);
  assert.equal((await run([h], link)).destination, 'denied');
  assert.equal((await run([m], { kind: 'link', target: 'harmonizacao' })).destination, 'discovery');
});

test('fim exclusivo de 30 dias, renovação e PDF permanente por edição', async () => {
  assert.equal((await run([h], undefined, 30 * day - 1)).destination, 'harmonizacao');
  assert.equal((await run([h,c], undefined, 30 * day)).destination, 'ciclo');
  assert.equal((await run([h,c,m], undefined, 31 * day)).destination, 'mapa');
  assert.equal((await run([h, { ...h, startsAt: 30 * day }], undefined, 31 * day)).destination, 'harmonizacao');
  assert.equal((await run([{ ...h, startsAt: 30 * day }])).destination, 'hub');
  const pdf = { ...chapter, view: 'pdf' } as const;
  assert.deepEqual((await run([m], { kind: 'link', target: pdf }, day * 3650)).destination, pdf);
  assert.equal((await run([m], { kind: 'link', target: { ...pdf, edition: 'other' } })).destination, 'denied');
  const history = { product: 'harmonizacao', id: 'v1', view: 'history' } as const;
  const expired = (target: typeof history | { product: 'harmonizacao'; id: string; view: 'pdf' }) =>
    run([h], { kind: 'link', target }, 31 * day);
  assert.deepEqual((await expired(history)).destination, history);
  assert.equal((await expired({ ...history, view: 'pdf' })).destination, 'denied');
  const paid = { ...history, id: 'paid', view: 'pdf' } as const;
  assert.deepEqual((await expired(paid)).destination, paid);
});

test('suspensão, cancelamento e revogação efetiva por produto', async () => {
  for (const status of ['paused', 'cancelled', 'refunded'] as const) {
    for (const grant of [c,h,m]) {
      const rest = [c,h,m].filter(item => item !== grant);
      assert.deepEqual(await run([...rest, { ...grant, status }]), await run(rest));
    }
  }
  assert.equal((await run([{ ...m, status: 'refunded' }], { kind: 'link', target: chapter })).destination, 'denied');
});

test('Pro isolado só em simulação, escolha, troca e perda de um lado', async () => {
  const pro = (grants: Grant[], entry?: Entry) => run(grants, entry, now, true);
  assert.deepEqual(await run([p]), await run([]));
  assert.equal((await run([p], { kind: 'link', target: 'pro' })).destination, 'denied');
  assert.equal((await pro([p])).destination, 'pro');
  assert.deepEqual(await pro([p,m]), {
    destination: 'choose', personal: ['mapa'], pro: true, switchable: true, featureEssencia: false,
  });
  assert.equal((await pro([p,m], { kind: 'personal' })).destination, 'mapa');
  assert.equal((await pro([p,m], { kind: 'link', target: 'pro' })).destination, 'pro');
  assert.deepEqual((await pro([p,m], { kind: 'link', target: chapter })).destination, chapter);
  assert.deepEqual(await pro([p, { ...m, status: 'refunded' }]), await pro([p]));
  assert.deepEqual(await pro([m, { ...p, status: 'cancelled' }]), await pro([m]));
});
