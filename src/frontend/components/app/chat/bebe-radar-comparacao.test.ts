import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { computeContextualRadarAxes } from '../../../../shared/interactive-engine/motor-radar';
import {
  montarLeituraNomeBebe,
  montarMapaBebe,
  type EntradaMapaBebe,
} from '../../../../shared/interactive-engine/ramos/bebe-mapa';
import { ChatBabyMapPanel } from './ChatBabyMapPanel.js';

const data = '15/03/2027';
const registro = 'Mila Monte';
const forma = 'Míla Monte';
const perfil = {
  bebeSituacao: 'nasceu_registrado', bebeData: data, bebeNomeRegistrado: registro,
};

function render(input: EntradaMapaBebe, escolhido: string, rotulo: string, referencia?: string, salvo = false) {
  const leitura = montarLeituraNomeBebe(escolhido, input)!;
  const leituraRegistro = referencia ? montarLeituraNomeBebe(referencia, input)! : null;
  return renderToStaticMarkup(createElement(ChatBabyMapPanel, {
    mapa: { ...montarMapaBebe(input), origem: salvo ? 'salva' : undefined },
    selecionado: {
      rotulo, leitura, nota: 90,
      registrado: leituraRegistro ? { leitura: leituraRegistro, nota: 70 } : undefined,
    },
  }));
}

function grafico(html: string) {
  return html.match(/<svg[^>]+class="nm-radar-svg[\s\S]+?<\/svg>/)?.[0] ?? '';
}

test('DEV-510 · bebê registrado: compara a grafia oficial e a forma harmonizada na mesma data', () => {
  for (const salvo of [false, true]) {
    const html = render(perfil, forma, 'Forma harmonizada', registro, salvo);
    const svg = grafico(html);
    assert.ok(svg);
    assert.match(html, /Linha pontilhada: nome registrado \(Mila Monte\). Linha contínua: forma harmonizada \(Míla Monte\)/);
    assert.equal((svg.match(/<circle\b/g) ?? []).length, 10);
    const referencia = computeContextualRadarAxes(registro, data);
    const escolhida = computeContextualRadarAxes(forma, data);
    const deltas = ['expressao', 'motivacao', 'destino', 'harmonia_triangulo', 'sequencias'].map(k =>
      escolhida.find(e => e.key === k)!.valuePercent - referencia.find(e => e.key === k)!.valuePercent
    );
    const t = deltas.map(x => x < 0 ? `−${Math.abs(x)}` : x > 0 ? `+${x}` : '0');
    assert.deepEqual([...svg.matchAll(/class="nm-radar-value"[^>]+>([+−]?\d+)</g)].map(m => m[1]), t);
    assert.notDeepEqual(escolhida, referencia);
  }
});

test('DEV-510 · não compara grafia idêntica, avaliação manual, origem inválida, ou bebê sem registro', () => {
  const casos: Array<Parameters<typeof render>> = [
    [perfil, registro, 'Nome registrado'],
    [perfil, '  mila   monte ', 'Forma harmonizada', registro],
    [perfil, forma, 'Nome testado por você', registro],
    [perfil, forma, 'Nome testado por você', registro, true],
    [{ ...perfil, bebeNomeRegistrado: null }, forma, 'Forma harmonizada', registro],
    [perfil, forma, 'Forma harmonizada', 'Ana Prado'],
    [{ ...perfil, bebeSituacao: 'nasceu_sem_registro' }, forma, 'Forma harmonizada', registro],
    [{ ...perfil, bebeSituacao: 'nao_nasceu', bebeDataTipo: 'marcada' }, forma, 'Forma harmonizada', registro],
  ];
  for (const caso of casos) {
    const html = render(...caso);
    assert.equal((grafico(html).match(/<circle\b/g) ?? []).length, 5);
    assert.doesNotMatch(html, /Linha pontilhada: nome registrado/);
  }
});

test('DEV-510 · previsão sem dia selecionado mostra só os marcadores conhecidos, sem comparação de grafias', () => {
  const html = render({ ...perfil, bebeSituacao: 'nao_nasceu', bebeDataTipo: 'prevista' },
    forma, 'Forma harmonizada', registro);
  assert.match(html, /Leitura do nome sem fixar um dia de nascimento/);
  assert.equal((grafico(html).match(/<circle\b/g) ?? []).length, 3);
  assert.equal((html.match(/Depende da data/g) ?? []).length, 2);
  assert.doesNotMatch(html, /Linha pontilhada: nome registrado/);
});
