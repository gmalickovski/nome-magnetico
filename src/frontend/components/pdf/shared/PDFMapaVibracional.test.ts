import { getScoreTierVisual } from '../../landing/score-tier-visual';
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { Circle, Polygon, Rect, Svg, Text } from '@react-pdf/renderer';
import { montarSerieRadarPDF, PDFMapaVibracional, PDFMapaVibracionalProduto } from './PDFMapaVibracional';
import { BODY_FONT_BOLD } from './PDFFonts';
import { computeContextualRadarAxes } from '../../../../shared/interactive-engine/motor-radar';

function nodes(element: any): any[] {
  if (!element || typeof element !== 'object') return [];
  const children = element.props?.children;
  return [element, ...(Array.isArray(children) ? children.flat(Infinity) : [children]).flatMap(nodes)];
}

function collectStrings(element: any): string[] {
  if (typeof element === 'string' || typeof element === 'number') return [String(element)];
  if (!element || typeof element !== 'object') return [];
  const children = element.props?.children;
  return (Array.isArray(children) ? children.flat(Infinity) : [children]).flatMap(collectStrings);
}

it('Mapa usa o RGB integral da estrela em todas as faixas, inclusive quando o manual tem nota menor', () => {
  const axes = computeContextualRadarAxes('Ana Maria Vale', '07/03/1992', null);
  const numbers = { destino: 4, expressao: 8, motivacao: 6, missao: 3, impressao: 2 };
  for (const [birthScore, selectedScore] of [[15, 95], [35, 75], [55, 85], [73, 94], [94, 42]]) {
    const star = [{ props: { stroke: getScoreTierVisual(selectedScore).stroke } }, { props: { stroke: getScoreTierVisual(birthScore).stroke } }];
    void numbers;
    const map = nodes(PDFMapaVibracional({ birth: axes, selected: axes, birthScore, selectedScore, hasContext: false, usos: [] }));
    const series = map.filter(n => n.type === Polygon && n.props.fill !== 'none');
    assert.equal(series[0].props.stroke, star[1].props.stroke);
    assert.equal(series[0].props.strokeOpacity, 1, 'sem alfa clareando o RGB do nascimento');
    assert.equal(series[1].props.stroke, star[0].props.stroke);
    assert.equal(series[0].props.fillOpacity, 0.04);
    assert.equal(series[1].props.fillOpacity, 0.04);
    assert.ok(map.indexOf(series[1]) > map.findLastIndex(n => n.type === Rect), 'assinatura por cima de toda a série de nascimento');
  }
});

it('Mapa renderiza pontas da teia em negrito, cards de significado e nota metodológica em itálico', () => {
  const axes = computeContextualRadarAxes('Ana Maria Vale', '07/03/1992', {
    areaFoco: 'carreira_negocios',
    ondeAssinaRaw: ['identidade_registro', 'presenca_digital'],
  });
  const map = nodes(
    PDFMapaVibracional({
      birth: axes,
      selected: axes,
      birthScore: 64,
      selectedScore: 93,
      hasContext: true,
      areaFoco: 'carreira_negocios',
      usos: ['identidade_registro', 'presenca_digital'],
    }),
  );

  const svgNode = map.find(n => n.type === Svg);
  assert.ok(svgNode);
  const svgTexts = nodes(svgNode).filter(n => n.type === Text);
  assert.equal(svgTexts.length, 5);
  for (const t of svgTexts) {
    assert.equal(t.props?.style?.fontFamily, BODY_FONT_BOLD);
  }

  const selected = axes.map((a, idx) =>
    idx === 0
      ? { ...a, valuePercent: a.valuePercent + 10 }
      : idx === 1
        ? { ...a, valuePercent: Math.max(0, a.valuePercent - 8) }
        : a,
  );
  const variedEl = PDFMapaVibracional({
    birth: axes,
    selected,
    birthScore: 64,
    selectedScore: 93,
    hasContext: true,
    areaFoco: 'carreira_negocios',
    usos: ['identidade_registro', 'presenca_digital'],
  });
  const variedNodes = nodes(variedEl);
  const allText = collectStrings(variedEl).join(' ');
  assert.match(allText, /O Significado das 5 Pontas do Mapa/);
  assert.match(allText, /documentos e registros oficiais/);
  assert.doesNotMatch(allText, /identidade_registro/);
  assert.doesNotMatch(allText, /Leitura no Seu Mapa/);

  const greenCard = variedNodes.find(n => n.props?.style?.backgroundColor === '#F0FDF4');
  const redCard = variedNodes.find(n => n.props?.style?.backgroundColor === '#FEF2F2');
  const goldCard = variedNodes.find(n => n.props?.style?.backgroundColor === '#FFFBF0');
  assert.ok(greenCard, 'melhoria usa card verde');
  assert.ok(redCard, 'queda usa card vermelho');
  assert.ok(goldCard, 'estabilidade usa card dourado');

  const birthCell = variedNodes.find(
    n => n.type === Text && n.props?.style?.width === 72 && n.props?.style?.color === '#9A6B00',
  );
  assert.ok(birthCell, 'coluna Nascimento da tabela usa dourado padrão');

  const hasItalicStyle = (s: any): boolean =>
    Array.isArray(s) ? s.some(hasItalicStyle) : s?.fontStyle === 'italic';

  const italicTexts = map.filter(
    n => n.type === Text && hasItalicStyle(n.props?.style),
  );
  assert.ok(italicTexts.length >= 3);
});

it('DEV-510: produtos mantêm desenho e cores do Social, só valores e sinais nas pontas', () => {
  const referencia = montarSerieRadarPDF('Ana Maria Vale', '07/03/1992', 45)!;
  const selecionada = montarSerieRadarPDF('Lua Aurora', '07/03/1992', 93)!;
  const el = PDFMapaVibracionalProduto({ selecionada, referencia, produto: 'artistico',
    rotuloReferencia: 'Nome de nascimento', rotuloSelecionada: 'Nome artístico' });
  const svg = nodes(el).find((n) => n.type === Svg);
  const items = nodes(svg);
  const series = items.filter(n => n.type === Polygon && n.props.fill !== 'none');
  assert.deepEqual(series.map(n => n.props.stroke), [getScoreTierVisual(45).stroke, getScoreTierVisual(93).stroke]);
  assert.equal(items.filter(n => n.type === Rect).length, 5);
  assert.equal(items.filter(n => n.type === Circle).length, 5);
  assert.equal(series[0].props.strokeDasharray, '1.5 3');
  assert.deepEqual(items.filter(n => n.type === Text).map((n) => collectStrings(n).join('')), selecionada.eixos.map((x, i) => {
    const delta = x.valuePercent - referencia.eixos[i].valuePercent;
    return delta > 0 ? `+${delta}` : String(delta);
  }));
  assert.match(collectStrings(el).join(' '), /Nome de nascimento.*Ana Maria Vale.*Nome artístico.*Lua Aurora/);
});

it('DEV-510: previsão não plota eixos dependentes, não fecha a teia nem indica comparação', () => {
  const selecionada = montarSerieRadarPDF('Lua Aurora', '15/06/2027', 59)!;
  const input = { selecionada, produto: 'bebe' as const, rotuloReferencia: 'Nome registrado' as const, rotuloSelecionada: 'Nome escolhido' };
  const el = PDFMapaVibracionalProduto({ ...input, dataPrevista: true });
  const chart = nodes(nodes(el).find((n) => n.type === Svg));
  assert.equal(chart.filter(n => n.type === Polygon && n.props.fill !== 'none').length, 0);
  assert.equal(chart.filter(n => n.type === Circle).length, 3);
  assert.equal(chart.filter(n => n.type === Text).length, 3);
  const legenda = collectStrings(el).join(' ');
  assert.match(legenda, /Data prevista/);
  assert.equal((legenda.match(/Depende do dia/g) ?? []).length, 2);
  assert.doesNotMatch(legenda, /Diferença|Nome registrado/);
  const unico = nodes(PDFMapaVibracionalProduto(input));
  assert.equal(unico.filter(n => n.type === Polygon && n.props.fill !== 'none').length, 1);
  assert.equal(montarSerieRadarPDF('Lua Aurora', '31/02/2027', 59), null);
});

it('DEV-510: Social e Artístico exibem os mesmos deltas da tabela para os mesmos nomes e data', () => {
  const data = '14/02/1990';
  const referencia = montarSerieRadarPDF('Alexandra Mendes Vale', data, 73)!;
  const selecionada = montarSerieRadarPDF('Aléxandra M. Vale', data, 77)!;
  const social = PDFMapaVibracional({
    birth: referencia.eixos, selected: selecionada.eixos, birthScore: 73, selectedScore: 77,
    hasContext: false, usos: [], compactWebOnly: true,
  });
  const artistico = PDFMapaVibracionalProduto({
    selecionada, referencia, produto: 'artistico', rotuloReferencia: 'Nome de nascimento', rotuloSelecionada: 'Nome artístico',
  });
  for (const el of [social, artistico]) {
    const svg = nodes(el).find(n => n.type === Svg);
    assert.deepEqual(collectStrings(svg), ['+10', '-3', '0', '+11', '+62']);
    const tabela = collectStrings(el).join(' ').split('Diferença').at(-1)!;
    for (const valores of ['84 94 +10', '80 77 -3', '95 95 0', '80 91 +11', '38 100 +62']) {
      assert.ok(tabela.replace(/\+ /g, '+').replace(/ +/g, ' ').includes(valores), valores);
    }
  }
});
