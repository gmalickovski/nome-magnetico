import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPilot, type Notice } from './ciclo-pilot';
import type { Source } from './access';

const jan = Date.UTC(2027, 0, 1), feb = Date.UTC(2027, 1, 1), mar = Date.UTC(2027, 2, 1);
const scope = { ownerId: 'fixture-a', sessionUserId: 'fixture-a' };
const plan = { productId: 'prod_fixture_ciclo', priceId: 'price_fixture_ciclo_month', ownerId: scope.ownerId,
  customerId: 'cus_fixture', subscriptionId: 'sub_fixture' };
const base: Source = async ownerId => ({
  ownerId, grants: [
    { product: 'harmonizacao', startsAt: jan, status: 'active' },
    { product: 'mapa', startsAt: jan, status: 'active', edition: 'original' },
  ], legacy: [{ id: 'original', pdf: true, history: true }],
});
const buyer = { purchased: true, freeAnalysis: false };
const paid: Notice = {
  ...plan, id: 'paid', type: 'invoice.paid', mode: 'subscription', livemode: false,
  currency: 'brl', amount: 2490, interval: 'month', intervalCount: 1,
  revision: 1, status: 'active', invoice: 'paid', startsAt: jan, endsAt: feb,
  cancelAtEnd: false,
};
const checkout = { ...paid, type: 'checkout.session.completed', id: 'checkout' } as const;
const link = { kind: 'link', target: 'ciclo' } as const;
async function accepted() {
  const p = createPilot(plan, base, buyer);
  assert.equal(await p.respond(scope, jan, 'accepted'), true);
  return p;
}

test('DEV-466: recusa persistente, sem opt-in presumido nem evento repetido', async () => {
  const p = createPilot(plan, base, buyer);
  assert.deepEqual(await p.invite(scope, jan), { dashboard: true, email: false });
  assert.equal(p.checkout(scope), null);
  assert.equal(await p.respond(scope, jan, 'seen'), true);
  assert.equal(await p.respond(scope, jan, 'seen'), false);
  assert.equal(await p.respond(scope, jan, 'declined'), true);
  assert.equal(await p.respond(scope, jan, 'accepted'), false);
  assert.deepEqual(await p.invite(scope, jan), { dashboard: false, email: false });
  assert.deepEqual(p.events(), ['seen', 'declined']);
  assert.equal(p.receive(paid), 'retry');
});

test('DEV-466: comprador vencido, lead frio, lead quente e consentimento explícito', async () => {
  for (const [purchased, freeAnalysis, enableLeads, emailConsent, dashboard, email] of [
    [true, false, false, true, false, true], [false, false, true, true, false, false],
    [false, true, false, true, false, false], [false, true, true, false, true, false],
    [false, true, true, true, true, true],
  ]) {
    const p = createPilot(plan, base, { purchased, freeAnalysis, enableLeads, emailConsent });
    assert.deepEqual(await p.invite(scope, feb), { dashboard, email });
    assert.equal(await p.respond(scope, feb, 'accepted'), dashboard);
  }
});

test('DEV-465/466: aceite e checkout não concedem leitura, pagamento independe do retorno', async () => {
  for (const order of [[paid, checkout], [checkout, paid]]) {
    const p = await accepted();
    assert.equal(await p.respond(scope, jan, 'accepted'), false);
    assert.deepEqual(p.checkout(scope), { customer: plan.customerId, mode: 'subscription',
      payment_method_types: ['card'], line_items: [{ price: plan.priceId, quantity: 1 }] });
    assert.equal((await p.entry(scope, link, jan)).destination, 'discovery');
    for (const e of order) {
      p.receive(e);
      assert.equal(p.receive(e), 'duplicate');
      if (e === checkout && order[0] === checkout) assert.equal((await p.entry(scope, link, jan)).destination, 'discovery');
    }
    assert.equal((await p.entry(scope, link, jan)).destination, 'ciclo');
    assert.equal((await p.entry(scope, link, feb)).destination, 'discovery');
    assert.deepEqual(p.events(), ['accepted']);
  }
});

const renewal = { ...paid, startsAt: feb, endsAt: mar, revision: 4, id: 'renewal' };
const failed: Notice = { ...renewal, type: 'invoice.payment_failed', status: 'past_due',
  invoice: 'failed', revision: 2, id: 'failed', previousPaidUntil: feb };

test('falha, graça só com limite explícito, recuperação e replay fora de ordem', async () => {
  const p = await accepted();
  p.receive(paid);
  assert.equal(p.receive(failed), 'applied');
  assert.deepEqual(p.cancellation(scope), { customer: plan.customerId, flow_data: {
    type: 'subscription_cancel', subscription_cancel: { subscription: plan.subscriptionId },
  } });
  assert.equal(p.cancellation({ ...scope, sessionUserId: 'other' }), null);
  assert.equal(p.state(scope, feb), 'past_due');
  assert.equal((await p.entry(scope, link, feb)).destination, 'discovery');
  const grace = { ...failed, id: 'grace', revision: 3, graceUntil: feb + 1000 };
  p.receive(grace);
  assert.equal(p.state(scope, feb), 'grace');
  assert.equal((await p.entry(scope, link, feb)).destination, 'ciclo');
  assert.equal((await p.entry(scope, link, feb + 1000)).destination, 'discovery');
  p.receive(renewal);
  assert.equal(p.receive(failed), 'duplicate');
  assert.equal(p.receive({ ...failed, id: 'late' }), 'stale');
  assert.equal(p.state(scope, feb + 1000), 'active');
  const home = await p.entry(scope, { kind: 'login' }, feb);
  assert.deepEqual('personal' in home && home.personal, ['ciclo', 'mapa']);
});

test('cancelamento no fim do período, reativação e encerramento preservam entregas', async () => {
  const p = await accepted();
  p.receive({ ...paid, type: 'customer.subscription.created', invoice: 'pending', id: 'created' });
  assert.equal(p.state(scope, jan), 'inactive');
  p.receive({ ...paid, revision: 2 });
  const end: Notice = { ...paid, type: 'customer.subscription.updated', revision: 3, id: 'end', cancelAtEnd: true };
  p.receive(end);
  assert.equal(p.state(scope, jan), 'ending');
  assert.equal(p.cancellation(scope), null);
  assert.equal((await p.entry(scope, link, feb - 1)).destination, 'ciclo');
  assert.equal((await p.entry(scope, link, feb)).destination, 'discovery');
  p.receive({ ...end, id: 'resume', revision: 4, cancelAtEnd: false });
  assert.equal(p.state(scope, jan), 'active');
  p.receive({ ...end, id: 'delete', revision: 5, type: 'customer.subscription.deleted', status: 'canceled' });
  assert.equal(p.receive(renewal), 'stale');
  assert.equal((await p.entry(scope, link, jan)).destination, 'discovery');
  const home = await p.entry(scope, { kind: 'login' }, jan);
  assert.deepEqual('personal' in home && home.personal, ['harmonizacao', 'mapa']);
  for (const target of [
    { product: 'mapa', view: 'pdf', edition: 'original' },
    { product: 'harmonizacao', view: 'history', id: 'original' },
    { product: 'harmonizacao', view: 'pdf', id: 'original' },
  ] as const) assert.deepEqual((await p.entry(scope, { kind: 'link', target }, mar)).destination, target);
});

test('nega modo avulso, Pro, anual, live, vínculo incompleto, outro titular e configuração ausente', async () => {
  const p = await accepted();
  for (const patch of [
    { mode: 'payment' }, { productId: 'mapa' }, { productId: 'pro' }, { interval: 'year' },
    { intervalCount: 12 }, { priceId: 'annual' }, { livemode: true }, { customerId: '' },
    { ownerId: 'b' }, { subscriptionId: 'other' }, { amount: 2491 }, { currency: 'usd' },
    { id: '' }, { revision: NaN }, { endsAt: jan }, { type: 'charge.succeeded' },
  ]) assert.equal(p.receive({ ...paid, ...patch } as Notice), 'retry');
  assert.equal(p.receive(paid), 'applied');
  for (const bad of [null, { ...plan, priceId: '' }, { ...plan, ownerId: '' }, { ...plan, productId: 'pro' }]) {
    const off = createPilot(bad, base, buyer);
    assert.equal(await off.respond(scope, jan, 'accepted'), false);
    assert.equal(off.receive(paid), 'retry');
    assert.equal(off.checkout(scope), null);
  }
  for (const invalid of [{ ...scope, sessionUserId: null }, { ownerId: 'b', sessionUserId: 'b' }]) {
    assert.equal(p.checkout(invalid), null);
    assert.equal((await p.entry(invalid, link, jan)).destination, 'denied');
  }
});

// Optional smoke on the existing #317 tree, with its own playwright-core dependency.
// The test adapter selects the preview scenario. The preview itself is not an auth boundary.
if (process.env.NM_PILOT_SMOKE === '1') test('piloto → painel local #317, janeiro e fevereiro', async () => {
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const origin = 'http://127.0.0.1:4650';
    await page.route('**/*', route => new URL(route.request().url()).origin === origin
      ? route.continue() : route.abort());
    const p = await accepted();
    const open = async (now: number, month: string | null) => {
      const entry = await p.entry(scope, link, now);
      const scenario = entry.destination === 'ciclo'
        ? 'fevereiro&virada=' + (now < feb ? 'antes' : 'depois') : 'descoberta';
      const response = await page.goto(origin + '/dev/meu-ciclo?perfil=' + scenario);
      assert.equal(response?.status(), 200);
      if (!month) {
        assert.equal(await page.locator('[data-mes]').count(), 0);
        return;
      }
      assert.equal(await page.locator('[data-mes]').getAttribute('data-mes'), month);
      const button = page.getByRole('button', { name: 'Abrir leitura do mês' });
      await page.locator('astro-island:not([ssr])').first().waitFor({ state: 'attached' });
      await button.click();
      await page.getByText(/Exemplo de leitura/).waitFor();
    };
    p.receive(checkout);
    await open(jan, null);
    p.receive(paid);
    await open(feb - 1, '2027-01');
    p.receive(renewal);
    await open(feb, '2027-02');
    await open(mar, null);
  } finally {
    await browser.close();
  }
});
