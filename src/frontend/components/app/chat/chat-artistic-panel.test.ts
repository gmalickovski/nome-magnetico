import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { montarLeituraNomeArtistico, montarMapaArtistico } from '../../../../shared/interactive-engine/ramos/artistico-mapa.js';
import { artisticoNascimentoDoPainel, artisticNamesNotice } from './artistic-suggestions-client.js';
import { ChatArtisticPanel } from './ChatArtisticPanel.js';
import { ChatBabyMapIntro } from './ChatBabyMapPanel.js';

const nascimento = { nome: 'Tália Monteverde', score: 58, expressao: 5, destino: 8 };

it('mostra a referência do nome de nascimento antes da resposta da área', () => {
  const referencia = artisticoNascimentoDoPainel({ ...nascimento, nome: '  Tália Monteverde  ' });
  assert.deepEqual(referencia, nascimento);

  const mapa = montarMapaArtistico({});
  assert.equal(mapa.etapas, 0);
  const html = renderToStaticMarkup(createElement(ChatArtisticPanel, { mapa, nascimento: referencia }));
  for (const texto of ['Seu nome de nascimento', 'Tália Monteverde', '58', 'Expressão', 'Destino', 'vem da data']) {
    assert.ok(html.includes(texto), texto);
  }
  assert.doesNotMatch(html, /Nota do nome escolhido|Seu perfil artístico/);
});

it('compara a nota escolhida com a referência e preserva o painel de análises salvas', () => {
  const respostas = { areaArtistica: 'cantor' };
  const mapa = montarMapaArtistico(respostas);
  const selecionado = montarLeituraNomeArtistico('Tália Luar', '14/02/1990', respostas);
  assert.ok(selecionado);

  const html = renderToStaticMarkup(createElement(ChatArtisticPanel, { mapa, selecionado, nascimento }));
  const diferenca = selecionado.nota - nascimento.score;
  assert.match(html, /Nota de nascimento.*58.*Nota do nome escolhido/);
  assert.ok(html.includes(`${diferenca > 0 ? '+' : ''}${diferenca} pontos`));
  assert.match(html, /Nome escolhido.*Tália Luar.*Seu perfil artístico/);

  const salvo = renderToStaticMarkup(createElement(ChatArtisticPanel, { mapa, selecionado }));
  assert.match(salvo, /Nome escolhido.*Tália Luar.*Seu perfil artístico/);
  assert.doesNotMatch(salvo, /Seu nome de nascimento|Nota do nome escolhido/);
});

it('não exibe uma referência ausente ou inválida e aceita nota zero', () => {
  assert.equal(artisticoNascimentoDoPainel(null), null);
  assert.equal(artisticoNascimentoDoPainel({ ...nascimento, nome: ' ' }), null);
  assert.equal(artisticoNascimentoDoPainel({ ...nascimento, score: NaN }), null);
  assert.equal(artisticoNascimentoDoPainel({ ...nascimento, expressao: 0 }), null);
  assert.equal(artisticoNascimentoDoPainel({ ...nascimento, destino: NaN }), null);
  assert.equal(artisticoNascimentoDoPainel({ ...nascimento, score: 0 })?.score, 0);
});

it('explica os dados do painel inicial do bebê sem atribuir compatibilidade aos responsáveis', () => {
  const html = renderToStaticMarkup(createElement(ChatBabyMapIntro));
  assert.match(html, /Por onde começamos/);
  assert.match(html, /Expressão\s+e a Motivação/);
  assert.match(html, /quando vocês informarem a data, o Destino do bebê/);
  assert.doesNotMatch(html, /compatib|combinam|sintonia/i);
});

it('explica a lista vazia com o limite de cada seção sem afrouxar a preferência', () => {
  assert.match(artisticNamesNotice({ semProximos: true, semNovos: true }, 'ambos')!, /70 pontos.*80.*rever o que evitar/);
  assert.match(artisticNamesNotice({ semNovos: true }, 'diferente')!, /pelo menos 80/);
  assert.equal(artisticNamesNotice({}, 'ambos'), null);
});
