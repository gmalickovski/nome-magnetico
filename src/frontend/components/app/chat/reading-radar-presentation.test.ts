import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReadingRadar, type ReadingRadarProps } from './ReadingRadar.js';

const axes = { expressao: 0.494, motivacao: 0.645, destino: 0.799, harmonia_triangulo: 0.41, sequencias: 0.92 };
const overlay = { expressao: 0.506, motivacao: 0.632, destino: 0.803, harmonia_triangulo: 0.46, sequencias: 0.89 };
const render = (props: Partial<ReadingRadarProps> = {}) =>
  renderToStaticMarkup(createElement(ReadingRadar, { axes, ...props }));
const figure = (html: string) => html.match(/<svg.*?<\/svg>/s)![0];
const tipNumbers = (html: string) => [...figure(html).matchAll(/<text[^>]*>(.*?)<\/text>/g)].map(m => m[1]);
const cells = (html: string) => [...html.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(m => m[1]);

it('exibe somente valores nas pontas, rótulos completos e acessíveis na tabela', () => {
  const html = render({ labels: { expressao: 'Afinação e presença na área escolhida' }, glossaryLinks: false });
  assert.deepEqual(tipNumbers(html), ['49', '65', '80', '41', '92']);
  assert.doesNotMatch(figure(html), /Afinação|Magnetismo|Equilíbrio/);
  assert.match(figure(html), /role="img" aria-label="Mapa de alinhamento vibracional cabalístico"/);
  assert.match(html, /<caption[^>]*>Valores dos eixos do Mapa Vibracional/);
  assert.match(html, /<th scope="col"[^>]*>Valor<\/th>/);
  assert.match(html, /<th scope="row"[^>]*>Afinação e presença na área escolhida<\/th>/);
  assert.doesNotMatch(html, /data-glossary-slug/);
  assert.deepEqual(cells(html), ['49', '65', '80', '41', '92']);

  const social = render();
  assert.match(social, /<a[^>]*data-glossary-slug="foco-do-momento"[^>]*>Foco do Momento<\/a>/);
  assert.doesNotMatch(figure(social), /<a\s/);
});

it('compara valores arredondados e mostra variações positivas, negativas e iguais sem depender de cor', () => {
  const html = render({ overlayAxes: overlay, overlayScore: 90, showNumericLabels: true });
  for (const label of ['Antes', 'Depois', 'Variação']) {
    assert.match(html, new RegExp(`<th scope="col"[^>]*>${label}</th>`));
  }
  assert.deepEqual(tipNumbers(html), ['+2', '−2', '0', '+5', '−3']);
  assert.deepEqual(cells(html), [
    '49', '51', '+2', '65', '63', '−2', '80', '80', '0', '41', '46', '+5', '92', '89', '−3',
  ]);
  const base = [...figure(render()).matchAll(/<polygon points="([^"]+)"/g)].map(m => m[1]);
  const compared = [...figure(html).matchAll(/<polygon points="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(compared.slice(0, -1), base);
  assert.equal(compared.length, base.length + 1);

  const withoutVisibleOverlay = render({ overlayAxes: overlay, showNumericLabels: true });
  assert.deepEqual(tipNumbers(withoutVisibleOverlay), ['49', '65', '80', '41', '92']);
  assert.deepEqual(cells(withoutVisibleOverlay), ['49', '65', '80', '41', '92']);
  assert.doesNotMatch(withoutVisibleOverlay, />Variação</);
});

it('mantém os cinco eixos sem inventar valores ou fechar um polígono quando a data falta', () => {
  const html = render({
    unavailableAxes: ['expressao', 'destino'],
    overlayAxes: overlay,
    overlayScore: 90,
    showNumericLabels: true,
    labels: { expressao: 'Nome e Destino', destino: 'Sintonia de Destino' },
    glossaryLinks: false,
  });
  const svg = figure(html);
  assert.equal((svg.match(/<line\b/g) ?? []).length, 5);
  assert.equal((svg.match(/<polygon\b/g) ?? []).length, 4, 'apenas os anéis de referência');
  assert.equal((svg.match(/<circle\b/g) ?? []).length, 3, 'apenas as pontuações conhecidas');
  assert.deepEqual(tipNumbers(html), ['65', '41', '92']);
  assert.deepEqual(cells(html), ['Depende da data', '65', 'Depende da data', '41', '92']);
  assert.match(html, /scope="row"[^>]*>Nome e Destino<\/th><td[^>]*>Depende da data<\/td>/);
  assert.match(html, /scope="row"[^>]*>Sintonia de Destino<\/th><td[^>]*>Depende da data<\/td>/);
  assert.doesNotMatch(html, />Antes<|>Depois<|>Variação</);
  assert.deepEqual(tipNumbers(render({ unavailableAxes: [] })), ['49', '65', '80', '41', '92']);
});
