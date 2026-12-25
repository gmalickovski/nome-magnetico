import assert from 'node:assert/strict';
import { it, mock } from 'node:test';

function storage(seed?: Record<string, string>) {
  const entries = new Map(Object.entries(seed ?? {}));
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
  };
}

it('mantém o submit anônimo vinculado ao identificar a conta e evita o envio duplicado', async () => {
  const { getPostHogDistinctId, identifyUser, track, captureBeginCheckout } = await import('./analytics');
  const anonymousId = '019af9f2-48f0-7a88-9a68-3c0202feb366';
  const accountId = '72a13dcc-8aa2-4217-a345-06bb269c4c82';
  const posthogCalls: unknown[][] = [];
  const gaCalls: unknown[][] = [];
  const localStorage = storage({ 'nm-cookie-consent': 'all' });
  let distinctId = anonymousId;
  Reflect.set(globalThis, 'window', {
    localStorage,
    gtag: (...args: unknown[]) => gaCalls.push(args),
    nmIdentifyPostHog: (id: string) => {
      posthogCalls.push(['$identify', distinctId, id]);
      distinctId = id;
    },
    posthog: {
      get_distinct_id: () => distinctId,
      capture: (event: string, properties: unknown) => posthogCalls.push([event, distinctId, properties]),
    },
  });
  try {
    const properties = { product_type: 'analise_gratuita' };
    const requestIdentity = getPostHogDistinctId();
    assert.equal(requestIdentity, anonymousId);
    track('analise_gratis_submit', properties, { postHog: false });
    assert.deepEqual(posthogCalls, []);
    assert.deepEqual(gaCalls, [['event', 'analise_gratis_submit', properties]]);
    track('analise_gratis_submit', properties);
    assert.deepEqual(posthogCalls[0], ['analise_gratis_submit', requestIdentity, properties]);

    identifyUser(accountId);
    captureBeginCheckout('nome_social', 'card', 97);
    assert.deepEqual(posthogCalls[1], ['$identify', requestIdentity, accountId]);
    assert.equal(posthogCalls[2][1], accountId);
    assert.equal(getPostHogDistinctId(), accountId);

    localStorage.setItem('nm-cookie-consent', 'essential');
    assert.equal(getPostHogDistinctId(), undefined);
    track('analise_gratis_submit', properties);
    assert.equal(posthogCalls.length, 3);
    assert.equal(gaCalls.length, 2);
  } finally {
    Reflect.deleteProperty(globalThis, 'window');
  }
});

it('checkout JSON não espera SDK; envia identidade real somente quando SDK já responde e há consentimento', async () => {
  const requests: Array<Record<string, unknown>> = [];
  let consent = 'all';
  const storage = { getItem: () => consent };
  const fakeWindow = { localStorage: storage };
  const fixture = mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)));
    return Response.json({ url: 'https://example.test/checkout', final_cents: 9700 });
  });
  Reflect.set(globalThis, 'window', fakeWindow);
  Reflect.set(globalThis, 'localStorage', storage);
  Reflect.set(globalThis, 'document', { documentElement: { dataset: {} } });
  try {
    const { postCreateCheckout } = await import('./checkout-api');
    const purchase = () => postCreateCheckout({ product_type: 'nome_social' });
    assert.equal((await purchase()).ok, true);
    Reflect.set(fakeWindow, 'posthog', { get_distinct_id: () => 'sdk-visitor' });
    assert.equal((await purchase()).ok, true);
    consent = 'essential';
    assert.equal((await purchase()).ok, true);
    assert.deepEqual(requests.map(({ ph_distinct_id, ph_analytics_consent }) => [ph_distinct_id, ph_analytics_consent]),
      [[undefined, undefined], ['sdk-visitor', true], [undefined, undefined]]);
  } finally {
    fixture.mock.restore();
    for (const key of ['window', 'localStorage', 'document']) Reflect.deleteProperty(globalThis, key);
  }
});
