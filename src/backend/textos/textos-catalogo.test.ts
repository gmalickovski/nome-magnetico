import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { montarCatalogoCodigo } from './catalogo-codigo';
import { validarBlocos } from './blocos-schema';
import { problemasDoTexto } from './regras-texto';
import { idTexto, type CategoriaTexto, type PublicoTexto } from './tipos';
import { DESTINO_DESC } from '../numerology/interpretations';
import { ARCANOS } from '../numerology/arcanos';

const catalogo = montarCatalogoCodigo();
const achar = (categoria: CategoriaTexto, chave: string, publico: PublicoTexto) =>
  catalogo.find((t) => t.categoria === categoria && t.chave === chave && t.publico === publico);

describe('DEV-362 · catálogo de textos do código', () => {
  it('não repete categoria + chave + público', () => {
    assert.equal(new Set(catalogo.map(idTexto)).size, catalogo.length);
  });

  it('todo bloco segue o formato da categoria', () => {
    const erros = catalogo
      .map((t) => [idTexto(t), validarBlocos(t.categoria, t.publico, t.blocos)] as const)
      .filter(([, e]) => e);
    assert.deepEqual(erros, []);
  });

  it('nenhuma linha fica sem conteúdo', () => {
    const vazias = catalogo.filter((t) => !t.texto && !t.resumo && Object.keys(t.blocos).length === 0);
    assert.deepEqual(vazias.map(idTexto), []);
  });

  it('copia os textos sem mudar', () => {
    assert.equal(achar('destino', '11', 'geral')?.texto, DESTINO_DESC[11]);
    assert.equal(achar('arcano', '55', 'geral')?.texto, ARCANOS[55]!.descricao);
  });

  it('tem os 99 arcanos e os 11 números das cinco leituras', () => {
    assert.equal(catalogo.filter((t) => t.categoria === 'arcano' && t.publico === 'geral').length, 99);
    for (const categoria of ['destino', 'expressao', 'motivacao', 'impressao', 'missao'] as const) {
      assert.equal(catalogo.filter((t) => t.categoria === categoria && t.publico === 'geral').length, 11, categoria);
    }
  });

  it('textos do bebê não têm tema adulto, saúde nem referência interna', () => {
    const achados = catalogo
      .filter((t) => t.publico === 'bebe')
      .flatMap((t) => problemasDoTexto(t).map((p) => `${idTexto(t)}: ${p.motivo} (${p.trecho})`));
    assert.deepEqual(achados, []);
  });
});
