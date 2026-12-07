import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** Extrai as funções do snippet inline do PostHog para testar sem navegador (DEV-345). */
const source = readFileSync(new URL('./posthog.astro', import.meta.url), 'utf8');
const inicio = source.indexOf('  function nmNormalizeResultadoPath');
const fim = source.indexOf('  function nmFlushIdentify');
assert.ok(inicio > 0 && fim > inicio, 'funções do snippet não encontradas');

function carregar(referrer: string, host = 'nomemagnetico.com.br') {
  const factory = new Function(
    'document',
    'window',
    'nmStorageGet',
    `var nmCountedUrl;
${source.slice(inicio, fim)}\nreturn nmSanitizePostHogEvent;`,
  ) as (d: unknown, w: unknown, storage: () => string) => (e: { event: string; properties: Record<string, unknown> }) => { properties: Record<string, unknown> };
  return factory({ referrer }, { location: { hostname: host } }, () => 'all');
}

const pagina = (sanitize: ReturnType<typeof carregar>, props: Record<string, unknown> = {}) =>
  sanitize({ event: '$pageview', properties: props }).properties.nm_pagina_anterior;

test('sem referrer: acesso direto', () => {
  assert.equal(pagina(carregar('')), '(direto)');
});

test('referrer de outro site: externo, sem guardar o endereço', () => {
  assert.equal(pagina(carregar('https://www.google.com/search?q=nome')), '(externo)');
});

test('referrer do próprio site, com e sem www: caminho sem query', () => {
  assert.equal(pagina(carregar('https://www.nomemagnetico.com.br/precos?utm_source=x')), '/precos');
});

test('página anterior do SDK tem ids trocados por :id', () => {
  const s = carregar('');
  assert.equal(pagina(s, { $prev_pageview_pathname: '/app/resultado/1f0e2b9c-1111-4222-8333-444455556666' }), '/app/resultado/:id');
  assert.equal(pagina(s, { $prev_pageview_pathname: '/app/x/1f0e2b9c-1111-4222-8333-444455556666/pdf' }), '/app/x/:id/pdf');
});

test('só o $pageview recebe a propriedade', () => {
  const s = carregar('');
  assert.equal(s({ event: 'cta_click', properties: {} }).properties.nm_pagina_anterior, undefined);
});

test('sem aceite, o coletor recebe só campos fechados e ID efêmero da página', () => {
  const received: RequestInit[] = [];
  const create = new Function('posthogKey', 'posthogHost', 'location', 'document', 'nmStorageGet', 'fetch',
    source.slice(inicio, fim) + source.slice(source.indexOf('  var nmAnonymousPageId'), source.indexOf('  function loadPostHog')) +
    '\nreturn nmCaptureAnonymous;');
  function page(consent: string | null) {
    return create('fixture', 'http://localhost', { pathname: '/app/resultado/fixture-private' }, { referrer: '' },
      (key: string) => key === 'nm-cookie-consent' ? consent : null,
      (_url: string, init: RequestInit) => { received.push(init); return Promise.resolve(); });
  }
  const capture = page(null);
  capture('resultado_view', { analise_id: 'fixture-private', score: 99 });
  capture('$identify', { $set: { email: 'fixture-private' } });
  capture('survey shown', {});
  capture('checkout_viewed', {});
  capture('scroll_depth', { percent: 50 });
  page('essential')('$pageview');
  page('all')('$pageview');
  assert.equal(received.length, 3);
  const events = received.map(req => JSON.parse(String(req.body)));
  assert.deepEqual(events[0].properties, {
    $pathname: '/app/resultado/:id', $process_person_profile: false, $geoip_disable: true,
  });
  assert.equal(events[1].properties.percent, 50);
  assert.equal(events[0].distinct_id, events[1].distinct_id);
  assert.notEqual(events[1].distinct_id, events[2].distinct_id);
  assert.ok(received.every(req => req.credentials === 'omit' && req.referrerPolicy === 'no-referrer'));
  assert.ok(!JSON.stringify(events).includes('fixture-private'));
});
