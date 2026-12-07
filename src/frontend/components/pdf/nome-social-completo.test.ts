import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { it } from 'node:test';
import { getArcano } from '../../../backend/numerology/arcanos';
import { calcularTodosTriangulos } from '../../../backend/numerology/triangle';
import { NomeSocialPDF } from './NomeSocialPDF';
import type { ProductPDFProps } from './shared/PDFTypes';
import { inspectNamedDestinations } from './shared/pdfDestinationInspect';
import { PDF_TOC_ANCHOR_IDS, renderProductPdfBuffer } from './shared/pdfDynamicRender';

it('preserva o Social completo, pagina a conclusão e leva os triângulos de referência aos anexos', async () => {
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
    frequencias_numeros: {
      selectedNomeSocial: escolhido,
      ranking: {
        nomeNascimento: nascimento, dataNascimento: data,
        nomesCandidatos: [{ nomeCompleto: escolhido, origemSugerida: 'usuario' }, { nomeCompleto: 'Amélia Aurora', origemSugerida: 'ia' }],
      },
    },
    analise_texto: ['## Conclusão', ...paragrafos, fim].join('\n\n'),
  };

  const pdf = await renderProductPdfBuffer(NomeSocialPDF, {
    analysis: analysis as ProductPDFProps['analysis'], magneticNames: [], userName: 'Amélia',
  }, PDF_TOC_ANCHOR_IDS.nome_social);
  const doc = spawnSync('pdftotext', ['-layout', '-', '-'], { input: pdf, encoding: 'utf8' });
  assert.equal(doc.status, 0, doc.stderr);
  const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
  const compact = (text: string) => text.toLowerCase().replace(/\s+/g, '');
  const pages = doc.stdout.trimEnd().split('\f').map(normalize);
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
    ['pdf-harmonizacao', 'Parte 2'],
    ['pdf-harmonizacao-mapa', 'Mapa Vibracional'],
    ['pdf-nome-harmonizado', 'Parte 3'],
    ['pdf-harmonizado-triangulo-vida', 'Triângulo da Vida do nome novo'],
    ['pdf-conclusao', 'O Encerramento do Seu Mapa'],
    ['pdf-guia', 'Parte 4'],
    ['pdf-treino', 'Folha de treino de assinatura'],
    ['pdf-anexos', 'Nascimento'],
    ['pdf-essencia-triangulo-pessoal', 'Triângulo Pessoal'],
    ['pdf-harmonizado-triangulo-pessoal', 'Triângulo Pessoal'],
    ['pdf-essencia-triangulo-social', 'Triângulo Social'],
    ['pdf-harmonizado-triangulo-social', 'Triângulo Social'],
    ['pdf-essencia-triangulo-destino', 'Triângulo do Destino'],
    ['pdf-harmonizado-triangulo-destino', 'Triângulo do Destino'],
    ['pdf-anexos-ciclos', 'Ciclos do nome'],
    ['pdf-arcanos', 'Os Arcanos da Sua Análise'],
    ['pdf-calculo-nome', 'Como chegamos a este nome'],
  ];
  let previous = 0;
  for (const [id, title] of content) {
    const page = anchors[id];
    assert.ok(page > previous, `${id} aponta para ${page}, depois de ${previous}`);
    assert.ok(compact(pages[page - 1] ?? '').includes(compact(title)), `${title} na página ${page}: ${pages[page - 1]?.slice(0, 180)}`);
    previous = page;
  }

  const principal = pages.slice(anchors['pdf-ranking'] - 1, anchors['pdf-anexos'] - 1).join(' ');
  assert.doesNotMatch(principal, /O Triângulo da Vida \(Nascimento\)|Triângulo (?:Pessoal|Social|do Destino) · regente/i);
  assert.equal(anchors['pdf-essencia-triangulo-vida'], anchors['pdf-anexos']);
  assert.ok(pages[anchors['pdf-guia'] - 2]?.includes(fim));
  assert.match(compact(pages.slice(anchors['pdf-harmonizado-triangulo-vida'] - 1, anchors['pdf-conclusao'] - 1).join(' ')), /(?:bloqueios:|sembloqueios).*?somaosvalores.*?améliaávilaauroramonteverde\d+.*?arcanoregentedonomenovo/);
  assert.match(compact(pages[anchors['pdf-harmonizado-triangulo-pessoal'] - 1]), /(?:sembloqueios|bloqueios:).*?nomedenascimento.*?améliaávilaauroramonteverde\d+.*?arcanoregente/);
  assert.match(pages.at(-1) ?? '', /Consulte o Triângulo da Vida do nome em análise/);
  assert.ok(pages.length >= anchors['pdf-calculo-nome']);
  for (let i = 1; i <= paragrafos.length; i++) {
    assert.ok(principal.includes(`Observação ${i}.`), `parágrafo ${i} ausente`);
  }

  const todos = [nascimento, escolhido].flatMap((nome) => Object.values(calcularTodosTriangulos(nome, data)));
  const ultimo = Math.max(...todos.flatMap((tri) => [tri.arcanoRegente ?? 0, ...(tri.arcanosDePassagem ?? []), tri.arcanoAtual?.numero ?? 0]));
  const arcano = getArcano(ultimo);
  assert.ok(pages.slice(anchors['pdf-arcanos'] - 1).some((page) =>
    compact(page).includes(compact(`Arcano ${ultimo} · ${arcano.nome}`)) && compact(page).includes(compact(arcano.palavraChave)),
  ), 'o último arcano e a sua palavra-chave permanecem na consulta');
});
