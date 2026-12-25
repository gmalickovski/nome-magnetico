import assert from 'node:assert/strict';
import test from 'node:test';
import { sitemapHandler } from './sitemap';

test('preserva as 15 URLs fixas, os 13 artigos e os verbetes; usa só datas válidas e escapa XML', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-15T00:00:00Z') });
  const get = sitemapHandler({
    listPosts: async () => [
      { slug: 'prioridade', updated_at: '2026-12-10T22:45:00.01234+00', published_at: '2026-12-09' },
      { slug: 'a&b', updated_at: '2026-02-29', published_at: '2024-02-29' },
      { slug: 'sem-data', updated_at: '2026-01-01T24:01:00Z', published_at: null },
      ...Array.from({ length: 10 }, (_, i) => ({ slug: `artigo-${i}` })),
    ],
    listTerms: async () => [{ slug: 'termo' }],
  });
  const first = await get();
  const xml = await first.text();
  t.mock.timers.setTime(new Date('2026-12-16T00:00:00Z').valueOf());
  assert.equal(await (await get()).text(), xml);
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('Cache-Control'), 'public, max-age=3600, s-maxage=3600');
  assert.equal(first.headers.get('Content-Type'), 'application/xml; charset=UTF-8');
  assert.equal((xml.match(/<loc>/g) ?? []).length, 29);
  for (const old of ['nome-social', 'nome-bebe', 'nome-artistico', 'nome-do-bebe', 'mapa-magnetico', 'meu-ciclo', 'pro']) {
    assert.ok(!xml.includes('/' + old + '</loc>'));
  }
  for (const path of ['/', '/blog', '/blog/sobre', '/sobre', '/glossario', '/harmonizacao', '/precos', '/comprar', '/analise-gratuita', '/como-funciona-o-score', '/perguntas-frequentes', '/suporte', '/privacidade', '/termos', '/reembolso', '/glossario/termo', '/blog/a&amp;b']) {
    assert.ok(xml.includes(`<loc>https://www.nomemagnetico.com.br${path}</loc>`), path);
  }
  assert.deepEqual([...xml.matchAll(/<lastmod>(.*?)<\/lastmod>/g)].map(m => m[1]), ['2026-12-10', '2024-02-29']);
});

test('lista vazia de artigos é sucesso; ausência de dados de uma fonte é 503 sem XML parcial', async () => {
  const empty = async () => [];
  const get = sitemapHandler({ listPosts: empty, listTerms: empty });
  assert.equal((await get()).status, 200);
  const fail = async () => { throw new Error('backend indisponível'); };
  const throwSync = () => { throw new Error('falha ao configurar cliente'); };
  for (const broken of [fail, throwSync]) {
    for (const dependencies of [{ listPosts: broken, listTerms: empty }, { listPosts: empty, listTerms: broken }]) {
      const response = await sitemapHandler(dependencies)();
      assert.equal(response.status, 503);
      assert.equal(response.headers.get('Retry-After'), '300');
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.doesNotMatch(await response.text(), /<urlset>/);
    }
  }
});
