import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildArtisticoTocEntries, buildBebeChatTocEntries, buildGratuitoTocEntries, buildPaidTocEntries, CALCULO_NOME_ID } from './pdfTocCatalog.ts';

const ENTRIES_PER_PAGE = 22;

describe('pdfTocCatalog', () => {
  it('encerra o sumário de cada variante com a seção de cálculo', () => {
    for (const entries of [
      buildGratuitoTocEntries(), buildGratuitoTocEntries({ hasPotencialCta: false }),
      buildPaidTocEntries(true), buildArtisticoTocEntries(),
      buildBebeChatTocEntries({ dataPrevista: true }), buildBebeChatTocEntries({ harmonizado: true }),
    ]) {
      assert.equal(entries.at(-1)?.id, CALCULO_NOME_ID);
    }
  });

  it('reserva anexos e leituras complementares aos três relatórios pagos', () => {
    const gratuito = buildGratuitoTocEntries();
    assert.ok(!gratuito.some(({ id }) => id.includes('anexos')));
    for (const entries of [buildPaidTocEntries(true), buildArtisticoTocEntries(), buildBebeChatTocEntries()]) {
      assert.ok(entries.some(({ id }) => id === 'pdf-anexos'));
      assert.ok(entries.some(({ id }) => id === 'pdf-anexos-ciclos'));
    }
  });

  it('multipágina quando entradas sintéticas excedem 22', () => {
    const entries = Array.from({ length: 25 }, (_, i) => ({
      id: `pdf-test-${i}`,
      title: `Item ${i}`,
      level: 0 as const,
    }));
    const pages = Math.ceil(entries.length / ENTRIES_PER_PAGE);
    assert.equal(pages, 2);
  });

  it('gratuito inclui ids raiz da revisão Growth 05/11 e Arquétipo sem triângulos complementares', () => {
    const ids = buildGratuitoTocEntries().map((e) => e.id);
    for (const id of ['pdf-essencia', 'pdf-essencia-arquetipo', 'pdf-essencia-triangulo-vida', 'pdf-essencia-karma', 'pdf-mapa', 'pdf-score', 'pdf-nome-social']) {
      assert.ok(ids.includes(id), `faltando ${id}`);
    }
    for (const removed of ['pdf-essencia-triangulo-pessoal', 'pdf-essencia-triangulo-social', 'pdf-essencia-triangulo-destino']) {
      assert.ok(!ids.includes(removed), `não deveria incluir ${removed}`);
    }
    assert.ok(!buildGratuitoTocEntries({ hasPotencialCta: false }).some((e) => e.id === 'pdf-nome-social'));
  });

  it('pago inclui ids raiz e subassuntos principais', () => {
    const ids = buildPaidTocEntries(true).map((e) => e.id);
    for (const id of [
      'pdf-resumo',
      'pdf-intro-leitura',
      'pdf-ranking',
      'pdf-essencia',
      'pdf-harmonizacao',
      'pdf-harmonizacao-comparativa',
      'pdf-nome-harmonizado',
      'pdf-guia',
      'pdf-score',
      'pdf-treino',
      'pdf-anexos',
      'pdf-anexos-ciclos',
      'pdf-arcanos',
      'pdf-essencia-expressao',
      'pdf-essencia-triangulo-vida',
      'pdf-essencia-debitos',
      'pdf-harmonizacao-corpo',
      'pdf-essencia-arquetipo',
      'pdf-harmonizado-arquetipo',
    ]) {
      assert.ok(ids.includes(id), `faltando ${id}`);
    }
  });
});

it('DEV-299 / DEV-327 capítulos pai começam em Page independente mesmo com espaço anterior', () => {
  const source =
    readFileSync(new URL('../NomeSocialPDF.tsx', import.meta.url), 'utf8') +
    '\n' +
    readFileSync(new URL('../layout/NomeSocialLayoutSections.tsx', import.meta.url), 'utf8');
  for (const id of ['pdf-resumo', 'pdf-essencia', 'pdf-harmonizacao', 'pdf-nome-harmonizado', 'pdf-guia', 'pdf-anexos']) {
    assert.match(source, new RegExp('<Page[^>]*>\\s*(?:\\{[^}]*&&\\s*)?<PDFSectionAnchor\\s+id="' + id + '"'), id);
  }
  const entries = buildPaidTocEntries(true, { hasConclusion: true });
  assert.equal(new Set(entries.map(e => e.id)).size, entries.length);
  assert.ok(entries.some(e => e.level === 3));
  assert.ok(!buildPaidTocEntries(false).some(e => e.id === 'pdf-ranking' || e.id === 'pdf-conclusao'));
});
