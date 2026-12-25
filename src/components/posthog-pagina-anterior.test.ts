import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** Extrai as funções do snippet inline do PostHog para testar sem navegador (DEV-345). */
const source = readFileSync(new URL('./posthog.astro', import.meta.url), 'utf8');
const inicio = source.indexOf('  function nmNormalizeResultadoPath');
const fim = source.indexOf('  function nmFlushIdentify');
assert.ok(inicio > 0 && fim > inicio, 'funções do snippet não encontradas');

function carregar(referrer: string, host = 'nomemagnetico.com.br', consentido = true) {
  const factory = new Function(
    'document',
    'window',
    'hasConsent',
    `${source.slice(inicio, fim)}\nreturn nmSanitizePostHogEvent;`,
  ) as (d: unknown, w: unknown, hasConsent: () => boolean) => (e: { event: string; properties: Record<string, unknown> }) => { properties: Record<string, unknown> } | null;
  return factory({ referrer }, { location: { hostname: host } }, () => consentido);
}

const pagina = (sanitize: ReturnType<typeof carregar>, props: Record<string, unknown> = {}) =>
  sanitize({ event: '$pageview', properties: props })?.properties.nm_pagina_anterior;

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
  assert.equal(s({ event: 'cta_click', properties: {} })?.properties.nm_pagina_anterior, undefined);
});

test('sem aceite o SDK descarta inclusive eventos de navegação e CTA', () => {
  const sanitize = carregar('', 'app.example.test', false);
  for (const event of ['$pageview', 'cta_click']) {
    assert.equal(sanitize({ event, properties: {} }), null);
  }
});

test('atribuição mantém origem válida sem expor nota, contato ou identificador de anúncio', () => {
  const event = carregar('')({ event: 'analise_gratis_preview_view', properties: {
    score: 82, potencial_max: 92, email: 'fixture@example.test', gclid: 'fixture',
    utm_source: 'google', utm_campaign: 'fixture@example.test', $initial_utm_term: 'a@b.test',
  } });
  assert.deepEqual(event?.properties, { utm_source: 'google' });
});

test('a navegação não envia identificadores de anúncio nem de clique ao PostHog', () => {
  const result = carregar('')({ event: 'cta_click', properties: {
    $current_url: 'https://site.test/precos?utm_id=123456&gclid=fixture1234#oferta',
    utm_source: 'google', ad_id: '987654', $gclid: 'fixture1234',
    $set: { utm_id: '123456' }, $set_once: { $initial_fbclid: 'fixture1234' },
  } });
  assert.deepEqual(result?.properties, {
    $current_url: 'https://site.test/precos', utm_source: 'google', $set: {}, $set_once: {},
  });
});
