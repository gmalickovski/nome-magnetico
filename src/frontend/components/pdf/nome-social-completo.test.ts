import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { it } from 'node:test';
import { getArquetipo } from '../../../backend/numerology/archetypes';
import { calcularCincoNumeros } from '../../../backend/numerology/numbers';
import { getArcano } from '../../../backend/numerology/arcanos';
import { calcularTodosTriangulos, type Triangulo } from '../../../backend/numerology/triangle';
import { textoArcanoNoPdf } from './shared/pdfTextoArcano';
import { NomeSocialPDF } from './NomeSocialPDF';
import { extrairEncerramento } from './layout/PDFEncerramentoNomeSocial';
import { formatAnalysisText } from '../../../utils/textFormatter';
import type { ProductPDFProps } from './shared/PDFTypes';
import { inspectNamedDestinations } from './shared/pdfDestinationInspect';
import { PDF_TOC_ANCHOR_IDS, renderProductPdfBuffer } from './shared/pdfDynamicRender';

it('preserva o Social completo, pagina a conclusão e renderiza ambos os nomes e todo o conjunto de arcanos do mapa', async () => {
  const nascimento = 'Amélia D’Ávila Monteverde';
  const escolhido = 'Amélia Ávila Aurora Monteverde';
  const data = '14/02/1990';
  const paragrafos = Array.from({ length: 20 }, (_, i) =>
    `Observação ${i + 1}. Esta é uma leitura fictícia para conferir paginação. A assinatura pode ser usada com tranquilidade em situações do dia a dia. Compare o som da assinatura em diferentes momentos.`,
  );
  const fim = 'Aqui termina a conclusão sintética completa.';
  const analysis = {
    nome_completo: nascimento,
    data_nascimento: '1990-02-14',
    created_at: '2026-11-22T12:00:00Z',
    nome_harmonizado: escolhido,
    product_type: 'nome_social',
    status: 'complete',
    score_version: 'v3',
    frequencias_numeros: {
      ranking: {
        nomeNascimento: nascimento, dataNascimento: data,
        melhorNome: { nomeCompleto: 'Amélia Sol' },
        nomesCandidatos: [{ nomeCompleto: escolhido, origemSugerida: 'usuario' }, { nomeCompleto: 'Amélia Sol', origemSugerida: 'ia' }, { nomeCompleto: 'Amélia Lua', origemSugerida: 'usuario' }],
      },
    },
    analise_texto: [
      '## 2. CONCLUSÃO',
      'Escolher sua assinatura é uma forma de expressar uma intenção e pode começar pelas situações mais familiares.',
      '### Na prática',
      '- Leia a assinatura em voz alta.\n- Experimente a assinatura *com calma*.',
      ...paragrafos,
      fim,
    ].join('\n\n'),
  };

  const pdf = await renderProductPdfBuffer(NomeSocialPDF, {
    analysis: analysis as ProductPDFProps['analysis'], magneticNames: [], userName: 'Amélia',
  }, PDF_TOC_ANCHOR_IDS.nome_social);
  const doc = spawnSync('pdftotext', ['-layout', '-', '-'], { input: pdf, encoding: 'utf8' });
  assert.equal(doc.status, 0, doc.stderr);
  const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
  const compact = (text: string) => text.toLowerCase().replace(/\s+/g, '');
  const paginasBrutas = doc.stdout.trimEnd().split('\f');
  const pages = paginasBrutas.map(normalize);
  const bbox = spawnSync('pdftotext', ['-bbox', '-', '-'], { input: pdf, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  assert.equal(bbox.status, 0, bbox.stderr);
  for (const [, width, height, content] of bbox.stdout.matchAll(/<page width="([^"]+)" height="([^"]+)">([\s\S]*?)<\/page>/g)) {
    for (const [, left, top, right, bottom, word] of content.matchAll(/<word xMin="([^"]+)" yMin="([^"]+)" xMax="([^"]+)" yMax="([^"]+)">([^<]*)<\/word>/g)) {
      assert.ok(Number(left) >= -0.5 && Number(top) >= -0.5 && Number(right) <= Number(width) + 0.5 && Number(bottom) <= Number(height) + 0.5, `texto fora da folha: ${word}`);
    }
  }
  const anchors = await inspectNamedDestinations(pdf);
  assert.ok(!('error' in anchors));

  const content = [
    ['pdf-ranking', 'Opções avaliadas'],
    ['pdf-essencia', 'Parte 1'],
    ['pdf-essencia-triangulo-vida', 'Triângulo da Vida do nome de nascimento'],
    ['pdf-essencia-karma', 'O Peso do Passado'],
    ['pdf-harmonizacao', 'Parte 2'],
    ['pdf-harmonizacao-mapa', 'Mapa Vibracional'],
    ['pdf-harmonizado-triangulo-vida', 'Triângulo da Vida do nome novo'],
    ['pdf-nome-harmonizado', 'Parte 3'],
    ['pdf-conclusao', 'O Encerramento do Seu Mapa'],
    ['pdf-guia', 'Parte 4'],
    ['pdf-treino', 'Folha de treino de assinatura'],
    ['pdf-anexos', 'Leitura complementar'],
    ['pdf-essencia-triangulo-social', 'Triângulo Social'],
    ['pdf-essencia-triangulo-destino', 'Triângulo do Destino'],
    ['pdf-harmonizado-triangulo-pessoal', 'Triângulo Pessoal'],
    ['pdf-harmonizado-triangulo-social', 'Triângulo Social'],
    ['pdf-harmonizado-triangulo-destino', 'Triângulo do Destino'],
    ['pdf-anexos-ciclos', 'Ciclos do nome'],
    ['pdf-anexos-transicoes', 'Arcanos de Transição'],
    ['pdf-arcanos', 'Todos os arcanos do mapa'],
    ['pdf-calculo-nome', 'Como chegamos a este nome'],
  ];
  let previous = 0;
  for (const [id, title] of content) {
    const page = anchors[id];
    assert.ok(page > previous, `${id} aponta para ${page}, depois de ${previous}`);
    assert.ok(compact(pages[page - 1] ?? '').includes(compact(title)), `${title} na página ${page}: ${pages[page - 1]?.slice(0, 180)}`);
    previous = page;
  }

  const pratica = pages[anchors['pdf-treino'] - 1];
  assert.match(pratica, /não muda a nota/);
  assert.match(pratica, /acentos da grafia.*linha reta ou levemente ascendente.*conjunto visualmente equilibrado/);
  assert.doesNotMatch(pages[anchors['pdf-guia'] - 1], /conjunto visualmente equilibrado/);
  assert.doesNotMatch(pages.join(' '), /Vida e complementares|\bo homem\b|O arcado do Carro/i);
  assert.match(pages[anchors['pdf-ranking'] - 1], /A nota é uma referência. As opções são válidas/);
  const principal = pages.slice(anchors['pdf-ranking'] - 1, anchors['pdf-anexos'] - 1).join(' ');
  assert.doesNotMatch(principal, /Triângulo (?:Pessoal|Social|do Destino) · regente/i);
  assert.ok(anchors['pdf-essencia-arquetipo'] < anchors['pdf-essencia-triangulo-vida']);
  const conclusao = pages.slice(anchors['pdf-conclusao'] - 1, anchors['pdf-guia'] - 1);
  const leitura = conclusao.join(' ');
  assert.ok(conclusao.length >= 2, 'a conclusão longa continua em outra folha');
  assert.equal((leitura.match(/O Encerramento do Seu Mapa/g) ?? []).length, 1);
  assert.doesNotMatch(leitura, /2\.\s*CONCLUSÃO/i);
  assert.match(leitura, /Escolher sua assinatura.*Na prática.*• Leia a assinatura em voz alta.*• Experimente a assinatura com calma/);
  assert.ok(conclusao.at(-1)?.includes(fim));
  const triNascimento = calcularTodosTriangulos(nascimento, data);
  const triHarmonizado = calcularTodosTriangulos(escolhido, data);
  const trecho = (inicio: string, fim: string) => pages.slice(anchors[inicio] - 1, anchors[fim] - 1).join(' ');
  const desenho = (triangulo: Triangulo) => triangulo.linhas[0].join('');
  const verificarLeitura = (texto: string, introducao: string, triangulo: Triangulo, exigeStatus = true) => {
    const leitura = compact(texto);
    const intro = leitura.indexOf(compact(introducao));
    const diagrama = leitura.indexOf(desenho(triangulo), intro);
    const arcano = leitura.indexOf('arcanoregente', diagrama);
    assert.ok(intro >= 0 && diagrama > intro && arcano > diagrama, introducao);
    if (exigeStatus || triangulo.sequenciasNegativas.length > 0) {
      assert.match(leitura.slice(0, intro), /bloqueios/);
    }
    assert.ok(leitura.slice(arcano).includes(compact(textoArcanoNoPdf(getArcano(triangulo.arcanoRegente!).descricao))));
  };
  verificarLeitura(trecho('pdf-essencia-triangulo-vida', 'pdf-essencia-karma'), 'mostra os padrões da assinatura original', triNascimento.vida, false);
  verificarLeitura(trecho('pdf-harmonizado-triangulo-vida', 'pdf-nome-harmonizado'), 'usa os valores das letras desse nome', triHarmonizado.vida);
  assert.equal(anchors['pdf-anexos'], anchors['pdf-anexos-essencia']);
  assert.equal(anchors['pdf-anexos-essencia'], anchors['pdf-essencia-triangulo-pessoal']);
  assert.equal(anchors['pdf-anexos-harmonizado'], anchors['pdf-harmonizado-triangulo-pessoal']);

  const anexos = [
    ['essencia', 'Essência', nascimento, triNascimento],
    ['harmonizado', 'Harmonização', escolhido, triHarmonizado],
  ] as const;
  const leituras = anexos.flatMap(([prefix, contexto, nome, triangulos]) =>
    (['pessoal', 'social', 'destino'] as const).map((dimensao) => ({
      id: `pdf-${prefix}-triangulo-${dimensao}`, contexto, nome, triangulo: triangulos[dimensao],
    })),
  );
  const introducoes = ['Vida íntima', 'Influências externas', 'Resultados e realização de longo prazo'];
  for (const [i, { id, contexto, nome, triangulo }] of leituras.entries()) {
    const leitura = trecho(id, leituras[i + 1]?.id ?? 'pdf-anexos-ciclos');
    assert.ok(leitura.includes(contexto) && compact(leitura).includes(compact(nome)), id);
    verificarLeitura(leitura, introducoes[i % introducoes.length], triangulo);
  }

  const ciclos = trecho('pdf-anexos-ciclos', 'pdf-anexos-transicoes');
  const transicoes = trecho('pdf-anexos-transicoes', 'pdf-arcanos');
  const cards = (texto: string) => (compact(texto).match(/fasedeagora\(períodoaproximado\)/g) ?? []).length;
  assert.equal(cards(ciclos), 2);
  assert.equal(cards(transicoes), 6);
  for (const triangulos of [triNascimento, triHarmonizado]) {
    for (const [dimensao, tri] of Object.entries(triangulos)) {
      const texto = dimensao === 'vida' ? ciclos : transicoes;
      const atual = tri.arcanoAtual!;
      assert.ok(compact(texto).includes(compact(`Arcano ${atual.numero} · ${getArcano(atual.numero!).nome}`)));
    }
  }
  const expressaoNasc = calcularCincoNumeros(nascimento, data).expressao;
  const expressaoSocial = calcularCincoNumeros(escolhido, data).expressao;
  const arquétipoNasc = getArquetipo(expressaoNasc ?? 1);
  const arquétipoSocial = getArquetipo(expressaoSocial ?? 1);
  assert.ok(compact(trecho('pdf-essencia', 'pdf-essencia-triangulo-vida')).includes(compact(arquétipoNasc.nome)));
  assert.ok(compact(trecho('pdf-nome-harmonizado', 'pdf-conclusao')).includes(compact(arquétipoSocial.nome)));
  assert.equal(trecho('pdf-nome-harmonizado', 'pdf-conclusao').includes('Arquétipo mantido'), arquétipoSocial.numero === arquétipoNasc.numero);
  assert.match(pages.at(-1) ?? '', /Nota de referência/, 'o link fixo não pode ficar sozinho na última página');
  assert.match(pages.at(-1) ?? '', /Consulte o Triângulo da Vida do nome em análise/);
  assert.ok(pages.length >= anchors['pdf-calculo-nome']);
  let paragrafoAnterior = 0;
  for (const paragrafo of paragrafos) {
    const posicao = leitura.indexOf(paragrafo);
    assert.ok(posicao > paragrafoAnterior, `parágrafo ausente ou fora de ordem: ${paragrafo}`);
    paragrafoAnterior = posicao;
  }

  const todos = [triNascimento, triHarmonizado].flatMap((triangulos) => Object.values(triangulos));
  const esperados = [...new Set(todos.flatMap((tri) => [tri.arcanoRegente, ...tri.arcanosDePassagem, tri.arcanoAtual?.numero])
    .filter((n): n is number => n != null))].sort((a, b) => a - b);
  const glossario = paginasBrutas.slice(anchors['pdf-arcanos'] - 1, anchors['pdf-calculo-nome'] - 1).join('\n');
  const itens = [...glossario.matchAll(/^[ \t]*A[ \t]*R[ \t]*C[ \t]*A[ \t]*N[ \t]*O[ \t]+(\d(?:[ \t]*\d)?)(?=[ \t·]|$)/gm)];
  assert.deepEqual(itens.map((item) => Number(item[1].replace(/\s/g, ''))), esperados);
  for (const [index, n] of esperados.entries()) {
    const item = compact(glossario.slice(itens[index].index, itens[index + 1]?.index));
    const arcano = getArcano(n);
    assert.ok(item.includes(compact(textoArcanoNoPdf(arcano.descricao))), `descrição integral do arcano ${n}`);
    assert.ok(item.includes(compact(textoArcanoNoPdf(arcano.desafio))), `última linha do arcano ${n}`);
  }
});

it('remove somente o cabeçalho genérico e preserva o subtítulo escrito na conclusão', () => {
  const corpo = 'A assinatura pode ser introduzida no cotidiano e observada em situações diferentes.';
  assert.equal(extrairEncerramento(formatAnalysisText(`2. CONCLUSÃO\n\n${corpo}`)), corpo);
  assert.equal(
    extrairEncerramento(formatAnalysisText(`## 🌸 9. Conclusão — O Nome como Instrumento de Identidade\n\n${corpo}`)),
    `### O Nome como Instrumento de Identidade\n\n${corpo}`,
  );
  assert.equal(extrairEncerramento('## Conclusão\n\n'), null);
});

it('mantém a leitura completa e descreve sem mudança a assinatura de mesma grafia', async () => {
  const nascimento = 'Marina Duarte';
  for (const [escolhido, mesmaGrafia] of [[nascimento, true], ['Marina Duatre', false]] as const) {
    const analysis = {
      nome_completo: nascimento, data_nascimento: '1990-07-20',
      created_at: '2026-12-17T00:00:00Z', nome_harmonizado: escolhido,
      product_type: 'nome_social', is_free: false, status: 'complete', score_version: 'v3',
      frequencias_numeros: { ranking: { nomeNascimento: nascimento, dataNascimento: '20/07/1990' }, selectedNomeSocial: escolhido },
      analise_texto: '## 2. CONCLUSÃO\nConclusão fictícia.',
    };
    const pdf = await renderProductPdfBuffer(NomeSocialPDF, {
      analysis: analysis as unknown as ProductPDFProps['analysis'], magneticNames: [], userName: 'Marina',
    }, PDF_TOC_ANCHOR_IDS.nome_social);
    const doc = spawnSync('pdftotext', ['-layout', '-', '-'], { input: pdf, encoding: 'utf8' });
    assert.equal(doc.status, 0, doc.stderr);
    const text = doc.stdout.replace(/\s+/g, ' ');
    for (const topic of ['Folha de treino de assinatura', 'Ciclos do nome', 'Arcanos de Transição', 'Todos os arcanos do mapa']) {
      assert.ok(text.includes(topic), topic);
    }
    if (mesmaGrafia) {
      assert.match(text, /o que permanece igual no cálculo e o que merece atenção na leitura de Marina Duarte/);
      assert.doesNotMatch(text, /quando você passa a assinar Marina Duarte/);
      assert.match(text, /A coluna da direita explica cada item no dia a dia/);
      assert.match(text, /os triângulos e o campo kármico mantêm os mesmos cálculos/);
      assert.match(text, /o Triângulo da Vida também mantém o mesmo cálculo/);
      assert.doesNotMatch(text, /A mudança (?:acontece nos triângulos|organiza o Triângulo da Vida)/);
    } else {
      assert.match(text, /quando você passa a assinar Marina Duatre/);
      assert.match(text, /o que a mudança representa no dia a dia/);
      assert.match(text, /A mudança acontece nos triângulos e no campo kármico/);
      assert.match(text, /A mudança organiza o Triângulo da Vida/);
      assert.doesNotMatch(text, /Como a grafia escolhida é a mesma/);
    }
  }
});
