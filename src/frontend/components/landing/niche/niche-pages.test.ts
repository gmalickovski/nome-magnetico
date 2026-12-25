import { checkoutAuthHref } from '../../../lib/public-checkout';
import { legacyProductRedirect, legacyProductUrl } from '../../../lib/legacy-product-url';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { NOME_ARTISTICO_COPY } from './nome-artistico-copy.js';
import { NOME_BEBE_COPY } from './nome-bebe-copy.js';
import { NOME_SOCIAL_COPY } from './nome-social-copy.js';

function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
  } else if (value && typeof value === 'object') {
    for (const entry of Object.values(value)) collectStrings(entry, out);
  }
  return out;
}

describe('DEV-339 · Páginas de nicho (Nome Social, Nome Artístico, Nome do Bebê)', () => {
  it('mantém copy provisória com [TEXTO], sem termos proibidos e com avisos corretos por nicho', () => {
    const files = ['nome-social-copy.ts', 'nome-artistico-copy.ts', 'nome-bebe-copy.ts'];
    for (const file of files) {
      const fullPath = path.join(
        process.cwd(),
        'src',
        'frontend',
        'components',
        'landing',
        'niche',
        file,
      );
      const src = readFileSync(fullPath, 'utf8');
      const markers = src.match(/\/\/ \[TEXTO\]/g) ?? [];
      assert.ok(markers.length >= 15, `esperado marcadores // [TEXTO] em ${file}`);
    }

    const copies = [NOME_SOCIAL_COPY, NOME_ARTISTICO_COPY, NOME_BEBE_COPY];
    for (const copy of copies) {
      const allText = collectStrings(copy).join(' | ');
      assert.doesNotMatch(allText, /\bastro\b/i);
      assert.doesNotMatch(allText, /incompat[íi]vel/i);
      assert.doesNotMatch(allText, /radiestes|p[eê]ndulo/i);
    }

    assert.equal(NOME_SOCIAL_COPY.ctaHref, '/app/analise/nome-social?caminho=dia_a_dia');
    assert.equal(NOME_ARTISTICO_COPY.ctaHref, '/app/analise/nome-artistico');
    assert.equal(NOME_BEBE_COPY.ctaHref, '/app/analise/nome-bebe');

    assert.equal(NOME_SOCIAL_COPY.notice, null);
    assert.ok(NOME_ARTISTICO_COPY.notice && /contrato/i.test(collectStrings(NOME_ARTISTICO_COPY.notice).join(' ')));
    assert.ok(NOME_BEBE_COPY.notice && /registro/i.test(collectStrings(NOME_BEBE_COPY.notice).join(' ')));
    assert.ok(NOME_BEBE_COPY.notice && /prazo/i.test(collectStrings(NOME_BEBE_COPY.notice).join(' ')));
  });

  it('distingue sugestões filtradas de nomes digitados sem garantir três opções', () => {
    const answer = NOME_SOCIAL_COPY.faq.find(({ question }) => question === 'As sugestões têm bloqueios?')?.answer;
    assert.match(answer ?? '', /^Não\./);
    assert.match(answer ?? '', /sugestões sem bloqueios no Triângulo da Vida/);
    assert.match(answer ?? '', /Se nenhuma opção passar pelos filtros/);
    assert.match(answer ?? '', /nomes que você digita.*se houver bloqueio/);
    assert.equal(NOME_SOCIAL_COPY.suggestions.title, 'Até 3 sugestões por rodada');
    const faqCopy = collectStrings(NOME_SOCIAL_COPY.faq).join(' ');
    assert.match(faqCopy, /até 3 sugestões iniciais, se houver opções que passem pelos filtros/);
    assert.doesNotMatch(faqCopy, /você recebe 3 sugestões/i);
  });

  it('consolida os caminhos e preserva as campanhas e a intenção de compra', () => {
    const landing = readFileSync(path.join(process.cwd(), 'src/pages/harmonizacao.astro'), 'utf8');
    for (const [slug, anchor] of [
      ['nome-social','meu-nome-atual'], ['nome-artistico','nome-artistico'],
      ['nome-bebe','nome-do-bebe'], ['nome-do-bebe','nome-do-bebe'],
    ] as const) {
      const src = readFileSync(path.join(process.cwd(),'src/pages',slug+'.astro'),'utf8');
      assert.match(src, /legacyProductRedirect/);
      assert.ok(src.includes("'"+anchor+"'") && landing.includes("'"+anchor+"'"));
      const url = new URL('https://example.com/'+slug+'?utm_source=blog&cupom=TESTE');
      assert.equal(legacyProductUrl(url,anchor), '/harmonizacao?cupom=TESTE&utm_source=blog#'+anchor);
      url.searchParams.set('checkout','nome_social');
      assert.equal(legacyProductUrl(url,anchor), '/precos?checkout=nome_social&cupom=TESTE&utm_source=blog#oferta');
    }
  });

  it('separa a navegação de consumidor da faixa profissional', () => {
    const src = readFileSync(path.join(process.cwd(),'src/frontend/components/landing/LandingHeader.tsx'),'utf8');
    assert.match(src, />Produtos<\/span>/);
    for (const route of ['/harmonizacao','/mapa-magnetico','/meu-ciclo','/analise-gratuita']) assert.ok(src.includes(route));
    assert.doesNotMatch(src, /['"]\/pro['"]/);
  });
});

it('distingue redirecionamento editorial e compra sem encaminhar IDs para o login', () => {
  for (const campaign of ['utm_source=google&utm_medium=cpc&gclid=fixture1234', 'utm_source=instagram&utm_medium=paid_social&fbclid=fixture1234']) {
    for (const checkout of [false, true]) {
      const url = new URL('https://site.test/nome-social?' + campaign + '&utm_id=123456&ad_id=987654&coupon=teste&redirect=https://invalid.test');
      if (checkout) url.searchParams.set('checkout', 'nome_social');
      const response = legacyProductRedirect(url, 'meu-nome-atual');
      assert.equal(response.status, checkout ? 302 : 301);
      assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
      const next = new URL(response.headers.get('Location')!, url);
      assert.equal(next.searchParams.get('cupom'), 'TESTE');
      assert.equal(next.searchParams.has('redirect'), false);
      assert.equal(next.hash, checkout ? '#oferta' : '#meu-nome-atual');
      for (const key of ['utm_id', 'ad_id', 'gclid', 'fbclid']) {
        assert.equal(next.searchParams.get(key), url.searchParams.get(key));
        assert.ok(!checkoutAuthHref('login', next.href).includes(key));
      }
    }
  }
});

it('descarta mídia ambígua, desconhecida ou incompatível e cupom inválido', () => {
  for (const query of ['utm_id=1&utm_id=2', 'utm_id=x', 'utm_source=meta&utm_id=1', 'utm_medium=paid_social&utm_id=1']) {
    const url = new URL('https://site.test/nome-bebe?utm_source=google&utm_medium=cpc&gclid=fixture1234&cupom=a%0Ab&foo=bar&' + query);
    assert.doesNotMatch(legacyProductUrl(url, 'nome-do-bebe'), /utm_id|gclid|cupom|foo=/);
  }
});
