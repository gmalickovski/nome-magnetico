import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveCanonicalUrl } from './canonical-url';

const siteOrigin = 'https://www.nomemagnetico.com.br';

test('blog URL variants share the configured origin and canonical path', () => {
  for (const path of ['/blog', '/blog/sobre', '/blog/ano-pessoal-2027']) {
    for (const variation of ['', '/', '?categoria=nomes', '/?busca=nome#resultado']) {
      const request = new URL(`http://preview.example${path}${variation}`);
      assert.equal(resolveCanonicalUrl(request, siteOrigin, true).href, siteOrigin + path);
    }
  }
  assert.equal(
    resolveCanonicalUrl(new URL('http://preview.example//alternate.example/blog/'), siteOrigin, true).origin,
    siteOrigin,
  );
});

test('root and routes that do not opt in keep their existing canonical paths', () => {
  assert.equal(resolveCanonicalUrl(new URL('http://preview.example/?utm=x'), siteOrigin).href, siteOrigin + '/');
  assert.equal(
    resolveCanonicalUrl(new URL('http://preview.example/glossario/?utm=x'), siteOrigin).href,
    siteOrigin + '/glossario/',
  );
});

test('blog layout opts in and both public metadata fields use the same computed URL', () => {
  const blogLayout = readFileSync(new URL('./BlogLayout.astro', import.meta.url), 'utf8');
  const baseLayout = readFileSync(new URL('./BaseLayout.astro', import.meta.url), 'utf8');
  assert.match(blogLayout, /<BaseLayout\b[^>]*\bcanonicalWithoutTrailingSlash\b/);
  assert.match(baseLayout, /canonicalWithoutTrailingSlash = false/);
  assert.match(baseLayout, /resolveCanonicalUrl\(Astro\.url, siteOrigin, canonicalWithoutTrailingSlash\)/);
  assert.match(baseLayout, /rel="canonical" href=\{canonicalURL\}/);
  assert.match(baseLayout, /property="og:url" content=\{canonicalURL\}/);
});
