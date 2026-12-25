import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { resolveReducedMotionState } from '../mockups/mockup-timeline-core.js';
import { RESULT_SCRIPTS } from '../mockups/result-scripts.js';
import { HOME_COPY, HOME_PATH_URLS } from './home-copy.js';
import { HOME_HERO_STEPS } from './home-hero-steps.js';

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

describe('DEV-338 · Nova Home: copy [TEXTO], links e linha do tempo do Hero', () => {
  it('marca textos provisórios com [TEXTO] e evita termos proibidos de marca/método', () => {
    const copyPath = path.join(
      process.cwd(),
      'src',
      'frontend',
      'components',
      'landing',
      'home',
      'home-copy.ts',
    );
    const source = readFileSync(copyPath, 'utf8');
    const markers = source.match(/\/\/ \[TEXTO\]/g) ?? [];
    assert.ok(markers.length >= 20, 'esperado marcadores // [TEXTO] nas constantes de copy');

    const texts = collectStrings(HOME_COPY).join(' | ');
    assert.doesNotMatch(texts, /\bastro\b/i);
    assert.doesNotMatch(texts, /incompat[íi]vel/i);
    assert.doesNotMatch(texts, /radiestes|p[eê]ndulo/i);
  });

  it('direciona os 3 caminhos do Hero para as âncoras de Harmonização e a análise gratuita', () => {
    assert.equal(HOME_PATH_URLS.social, '/harmonizacao#meu-nome-atual');
    assert.equal(HOME_PATH_URLS.artistico, '/harmonizacao#nome-artistico');
    assert.equal(HOME_PATH_URLS.bebe, '/harmonizacao#nome-do-bebe');
    assert.equal(HOME_PATH_URLS.analiseGratuita, '/analise-gratuita');

    const hrefs = HOME_COPY.hero.buttons.map((b) => b.href);
    assert.deepEqual(hrefs, [
      '/harmonizacao#meu-nome-atual',
      '/harmonizacao#nome-artistico',
      '/harmonizacao#nome-do-bebe',
    ]);
  });

  it('só mostra sugestões quando passam pelos filtros; três é o tamanho do exemplo', () => {
    const step = HOME_COPY.howItWorks.steps.find(({ number }) => number === '02');
    assert.ok(step);
    assert.match(step.description, /Quando encontra nomes que passam pelos filtros/);
    assert.match(step.description, /exemplo com três opções/);
    assert.doesNotMatch(step.description, /você recebe (?:3|três) sugestões/i);
    for (const theme of ['social', 'artistico', 'bebe'] as const) {
      assert.equal(RESULT_SCRIPTS[theme].suggestions.length, 3);
    }
  });

  it('linha do tempo do Hero é monotônica e fecha na estrela em reduced-motion', () => {
    for (let i = 1; i < HOME_HERO_STEPS.length; i += 1) {
      assert.ok(
        HOME_HERO_STEPS[i]!.at > HOME_HERO_STEPS[i - 1]!.at,
        'passos de HOME_HERO_STEPS devem avançar monotonicamente',
      );
    }
    assert.equal(HOME_HERO_STEPS[0]!.action, 'path_shown');
    assert.equal(HOME_HERO_STEPS[HOME_HERO_STEPS.length - 1]!.action, 'star_finale');

    const reduced = resolveReducedMotionState(HOME_HERO_STEPS);
    assert.equal(reduced.currentAction, 'star_finale');
    assert.equal(reduced.stepIndex, HOME_HERO_STEPS.length - 1);
  });
});

describe('DEV-512 · Ordem das 11 seções em src/pages/index.astro', () => {
  it('mantém a ordem especificada, remove Votação da Home e prioriza LCP no Hero', () => {
    const indexPath = path.join(process.cwd(), 'src', 'pages', 'index.astro');
    const src = readFileSync(indexPath, 'utf8');

    const orderedTokens = [
      'id="inicio"',
      '<NameWave',
      'Você se esforça.',
      'id="produtos"',
      'id="para-quem-e"',
      '<MapDeck',
      'href="/meu-ciclo"',
      'id="analise-gratuita"',
      'id="como-funciona"',
      'label="Blog"',
      'href="/pro"',
      '<Questions',
    ];

    let cursor = -1;
    for (const token of orderedTokens) {
      const idx = src.indexOf(token);
      assert.ok(idx > cursor, `esperado encontrar "${token}" após índice ${cursor} em index.astro`);
      cursor = idx;
    }

    assert.doesNotMatch(src, /ProductVotingSection/);
    assert.doesNotMatch(src, /id="inicio"[^>]*opacity-0/);
  });

  it('inclui exemplo de Palco, Shows e Redes nos Usos do Nome', () => {
    const useCasesPath = path.join(
      process.cwd(),
      'src',
      'frontend',
      'components',
      'landing',
      'SignatureUseCasesSection.tsx',
    );
    const src = readFileSync(useCasesPath, 'utf8');
    assert.match(src, /StageSpotlightMockup/);
    assert.match(src, /useCasesStage/);
  });
});

describe('DEV-512 · Vitrine pública', () => {
  const read = (file: string) => readFileSync(path.join(process.cwd(), 'src', file), 'utf8');

  it('mantém a análise gratuita no hero e as duas prévias na home e no menu', () => {
    const home = read('pages/index.astro');
    const header = read('frontend/components/landing/LandingHeader.tsx');
    assert.equal(HOME_COPY.hero.freeLinkHref, '/analise-gratuita');
    assert.match(home, /href=\{heroCopy.freeLinkHref\}/);
    for (const route of ['meu-ciclo', 'mapa-magnetico']) {
      assert.ok(home.includes('href="/' + route + '"'));
      assert.ok(header.includes("href: '/" + route + "'"));
      assert.match(read('pages/' + route + '.astro'), /<ProductPreview product=/);
    }
  });

  it('mantém as amostras fictícias sem envio, oferta ou preço', () => {
    const preview = read('components/ProductPreview.astro');
    assert.match(preview, /<LandingLayout\s+preview/);
    assert.match(preview, /Amostra fictícia/);
    const deck = read('components/MapDeck.astro');
    assert.match(preview, /<MapDeck \/>/);
    for (const topic of ['Motivação', 'Ciclos de vida', 'Desafios', 'Missão']) {
      assert.ok(deck.includes(topic));
    }
    assert.doesNotMatch(preview + deck, /talento oculto|harmonia conjugal|30 páginas/i);
    assert.doesNotMatch(preview + deck, /<form|<input|checkout|R\$|teste-bloqueio|fetch\(/i);
  });
});
