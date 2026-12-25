import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saveCookiePreferences } from './paid-attribution';

for (const status of [204, 200, 429, 503]) {
  test(`preferências HTTP ${status}: revoga antes do POST e só amplia com 204`, async (t) => {
    const store = new Map<string, string>();
    const browser = Object.assign(new EventTarget(), {
      location: new URL('https://example.test/'),
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
        removeItem: (key: string) => store.delete(key),
      },
    });
    Reflect.set(globalThis, 'window', browser);
    t.after(() => { Reflect.deleteProperty(globalThis, 'window'); });
    const grants = t.mock.fn();
    const changes = t.mock.fn();
    browser.addEventListener('consentGranted', grants);
    browser.addEventListener('nm-cookie-preferences-changed', changes);
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status }));
    const settle = async (request: Promise<void>) => {
      if (status === 204) await request;
      else await assert.rejects(request);
    };
    const grant = saveCookiePreferences(true, true);
    assert.notEqual(store.get('nm-cookie-consent'), 'all');
    await settle(grant);
    assert.equal(store.get('nm-cookie-consent') === 'all', status === 204);
    assert.equal(grants.mock.callCount(), status === 204 ? 1 : 0);

    store.set('nm-cookie-consent', 'all');
    store.set('nm-ad-measurement', 'granted');
    const partial = saveCookiePreferences(true, false);
    const partialResult = settle(partial);
    assert.equal(store.get('nm-ad-measurement'), 'denied');
    assert.equal(store.get('nm-cookie-consent'), 'all');
    await partialResult;
    changes.mock.resetCalls();
    const revoke = saveCookiePreferences(false, false);
    const result = settle(revoke);
    assert.equal(store.get('nm-cookie-consent'), 'essential');
    assert.equal(changes.mock.callCount(), 1);
    await result;
    assert.equal(store.get('nm-cookie-consent'), 'essential');
    assert.equal(store.get('nm-ad-measurement'), 'denied');
    assert.equal(changes.mock.callCount(), 1);

    // Outro documento revoga enquanto o aceite anterior ainda está em trânsito.
    let finish!: (value: Response) => void;
    fetchMock.mock.mockImplementationOnce(() => new Promise<Response>((resolve) => { finish = resolve; }));
    const staleGrant = saveCookiePreferences(true, true);
    await settle(saveCookiePreferences(false, false));
    finish(new Response(null, { status: 204 }));
    await assert.rejects(staleGrant);
    assert.equal(store.get('nm-cookie-consent'), 'essential');
  });
}
