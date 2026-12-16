import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('./BaseLayout.astro', import.meta.url), 'utf8');
// The layout has other scripts. Select the inline body containing this loader only.
const bodies = [...source.matchAll(/<script is:inline>\s*([\s\S]*?)<\/script>/g)];
const script = bodies.find(([, body]) => body.includes("const key = 'nm-ad-measurement'"))?.[1];
assert.ok(script);

function fixture({ path = '/blog/article', allowed = '/blog/article', initial = null } = {}) {
  let preference = initial;
  let unavailable = false;
  const scripts = [];
  const handlers = new Map();
  let reloads = 0;
  runInNewContext(script, {
    localStorage: { getItem() { if (unavailable) throw Error('storage unavailable'); return preference; } },
    location: { pathname: path, reload() { reloads++; } },
    document: {
      documentElement: { dataset: { adsensePath: allowed } },
      createElement: tag => ({ tag }),
      head: { appendChild: result => scripts.push(result) },
    },
    window: { addEventListener: (kind, fn) => handlers.set(kind, fn) },
  });
  return {
    scripts, get reloads() { return reloads; },
    emit: (kind, event = {}) => handlers.get(kind)(event),
    prefer: value => { preference = value; },
    denyStorage: () => { unavailable = true; },
  };
}

const preferencesEvent = 'nm-cookie-preferences-changed';

test('no injection or reload on missing/denied/unknown consent', () => {
  for (const initial of [null, 'denied', '1', 'analytics']) {
    const app = fixture({ initial });
    app.emit(preferencesEvent);
    assert.equal(app.scripts.length, 0);
    assert.equal(app.reloads, 0);
  }
});

test('literal grant loads at most one script', () => {
  const app = fixture();
  app.prefer('granted');
  app.emit(preferencesEvent);
  app.emit(preferencesEvent);
  assert.equal(app.scripts.length, 1);
  assert.equal(app.scripts[0].id, 'nm-adsense-script');
  assert.equal(app.reloads, 0);
});

test('same-tab revocation replaces the document only once; next document stays denied', () => {
  const app = fixture({ initial: 'granted' });
  app.prefer('denied');
  app.emit(preferencesEvent);
  app.emit(preferencesEvent);
  app.emit('pageshow', { persisted: true });
  assert.equal(app.reloads, 1);
  const fresh = fixture({ initial: 'denied' });
  assert.equal(fresh.scripts.length, 0);
  assert.equal(fresh.reloads, 0);
});

test('cross-tab revocation, storage clear and BFCache restoration recheck permission', () => {
  for (const [kind, event] of [
    ['storage', { key: 'nm-ad-measurement' }], ['storage', { key: null }],
    ['pageshow', { persisted: true }],
  ]) {
    const app = fixture({ initial: 'granted' });
    app.prefer(null);
    app.emit(kind, event);
    assert.equal(app.reloads, 1);
  }
});

test('unrelated storage event does not reload', () => {
  const app = fixture({ initial: 'granted' });
  app.prefer('denied');
  app.emit('storage', { key: 'irrelevant' });
  assert.equal(app.reloads, 0);
});

test('when storage becomes unreadable running code is not left active', () => {
  const app = fixture({ initial: 'granted' });
  app.denyStorage();
  app.emit(preferencesEvent);
  assert.equal(app.reloads, 1);
});

test('ineligible paths stay unaffected even with consent', () => {
  for (const path of ['/', '/blog', '/analise-gratuita', '/admin']) {
    const app = fixture({ initial: 'granted', path });
    app.prefer('denied');
    app.emit(preferencesEvent);
    assert.equal(app.scripts.length, 0);
    assert.equal(app.reloads, 0);
  }
});

test('only indexed public articles with an explicit server flag can host AdSense', () => {
  const eligible = source.match(/const adSensePage = ([\s\S]*?);\nconst robotsContent/)?.[1];
  assert.ok(eligible);
  function evaluate({ routePattern = '/blog/[slug]', ogType = 'article', noIndex = false, opsShell = false, flag } = {}) {
    return runInNewContext(eligible, {
      Astro: { routePattern }, ogType, noIndex, opsShell,
      readServerEnv(name) { return name === 'ADSENSE_ARTICLES_ENABLED' ? flag : undefined; },
    });
  }
  assert.equal(evaluate(), false);
  assert.equal(evaluate({ flag: 'TRUE' }), false);
  assert.equal(evaluate({ flag: 'true' }), true);
  for (const rest of [
    { routePattern: '/' }, { routePattern: '/blog' }, { routePattern: '/analise-gratuita' },
    { routePattern: '/admin' }, { ogType: 'website' }, { noIndex: true }, { opsShell: true },
  ]) assert.equal(evaluate({ flag: 'true', ...rest }), false);
});
