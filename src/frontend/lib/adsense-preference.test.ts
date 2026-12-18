import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beginAdSensePreference, finishAdSensePreference, hasUnconfirmedAdSenseRevocation, takeAdSenseSaveNotice } from './adsense-preference';

test('failed revocation blocks the publisher without altering measurement; stale grant cannot restore it', t => {
  const local = new Map([['nm-ad-measurement', 'granted'], ['nm-cookie-consent', 'all']]);
  const session = new Map<string, string>();
  const storage = (values: Map<string, string>) => ({
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  const browser = Object.assign(new EventTarget(), {
    localStorage: storage(local),
    sessionStorage: storage(session),
    crypto: globalThis.crypto,
  });
  const restore = (key: string, value: unknown) => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : Reflect.deleteProperty(globalThis, key));
  };
  restore('window', browser);
  restore('document', { getElementById: (id: string) => id === 'nm-adsense-script' ? {} : null });

  finishAdSensePreference(beginAdSensePreference(true), true);
  assert.equal(local.get('nm-adsense-grant'), 'initial');
  const stale = beginAdSensePreference(true);
  assert.equal(beginAdSensePreference(false), null);
  const revoked = local.get('nm-adsense-revocation');
  assert.ok(revoked && revoked !== 'initial');
  assert.equal(hasUnconfirmedAdSenseRevocation(), true);
  finishAdSensePreference(null, false);
  assert.equal(takeAdSenseSaveNotice(), true);
  assert.equal(takeAdSenseSaveNotice(), false);
  assert.equal(local.get('nm-ad-measurement'), 'granted');
  assert.equal(local.get('nm-cookie-consent'), 'all');

  finishAdSensePreference(stale, true);
  finishAdSensePreference(beginAdSensePreference(true), false);
  assert.equal(local.get('nm-adsense-grant'), 'initial');
  finishAdSensePreference(beginAdSensePreference(true), true);
  assert.equal(local.get('nm-adsense-grant'), revoked);
  assert.equal(hasUnconfirmedAdSenseRevocation(), false);
});
