import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { montarCatalogoCodigo } from './catalogo-codigo';
import { aplicarTextos, restaurarTextosDoCodigo } from './aplicar-textos';
import { montarPacotePainel } from './pacote-painel';
import { ARCANOS } from '../numerology/arcanos';
import { LEITURA, LEITURA_CODIGO } from '../../shared/textos/leitura-telas';
import { carregarTextosPainel, esquecerTextosPainel } from '../../shared/interactive-engine/textos-painel';
import { idTexto, type TextoNumerologia } from './tipos';

for (const apiNativa of [true, false]) {
  it(`inicializa textos independentes ${apiNativa ? 'com' : 'sem'} structuredClone`, async () => {
    const descritor = Object.getOwnPropertyDescriptor(globalThis, 'structuredClone')!;
    try {
      if (!apiNativa) Reflect.deleteProperty(globalThis, 'structuredClone');
      // Import novo para exercitar a inicialização do módulo nos dois ambientes.
      const modulo = new URL('../../shared/textos/leitura-telas.ts', import.meta.url);
      modulo.searchParams.set('apiNativa', String(apiNativa));
      const { LEITURA: leitura, LEITURA_CODIGO: original } =
        await import(modulo.href) as typeof import('../../shared/textos/leitura-telas');
      assert.deepEqual(leitura, original);
      const destino = original.significadoEstrela.destino[1];
      leitura.significadoEstrela.destino[1] = 'Texto editado';
      assert.equal(original.significadoEstrela.destino[1], destino);
    } finally {
      Object.defineProperty(globalThis, 'structuredClone', descritor);
    }
  });
}

const catalogo = montarCatalogoCodigo();
const marcar = (v: string) => v && `${v} [banco]`;
/** Catálogo inteiro com uma marca nos campos que as telas e os anexos usam. */
const marcado: TextoNumerologia[] = catalogo.map((t) => ({
  ...t,
  resumo: marcar(t.resumo),
  texto: marcar(t.texto),
  blocos: Object.fromEntries(
    Object.entries(t.blocos).map(([k, v]) => [
      k,
      ['rotuloEstrela', 'vibracaoCiclo', 'empresa'].includes(k) ? marcar(v as string) : v,
    ]),
  ),
}));

/** Todos os textos de uma estrutura de leitura, em lista. */
const folhas = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : Object.values(v as object).flatMap(folhas);

const servidor = (linhas: unknown[]) =>
  (async () => new Response(JSON.stringify({ linhas }))) as unknown as typeof fetch;

afterEach(() => {
  restaurarTextosDoCodigo();
  esquecerTextosPainel();
});

describe('DEV-362 · textos das telas e dos anexos de triângulos', () => {
  it('aplicar o catálogo do código não muda nada', () => {
    assert.deepEqual(aplicarTextos(catalogo).ignorados, []);
    assert.deepEqual(LEITURA, LEITURA_CODIGO);
  });

  it('o banco troca todos os textos de leitura, e a cópia do código não muda', () => {
    const codigo = structuredClone(LEITURA_CODIGO);
    assert.deepEqual(aplicarTextos(marcado).ignorados, []);
    assert.deepEqual(folhas(LEITURA).filter((t) => !t.endsWith('[banco]')), []);
    assert.deepEqual(LEITURA_CODIGO, codigo);
    restaurarTextosDoCodigo();
    assert.deepEqual(LEITURA, codigo);
  });

  it('o texto do ciclo não entra no arcano usado pelos PDFs', () => {
    aplicarTextos(marcado);
    assert.equal('vibracaoCiclo' in ARCANOS[1]!, false);
  });

  it('linha publicada antes dos campos novos é ignorada e mantém o código', () => {
    const antiga = catalogo.find((t) => idTexto(t) === 'numero/1/geral')!;
    const { rotuloEstrela: _, ...blocos } = antiga.blocos;
    assert.equal(aplicarTextos([{ ...antiga, blocos }]).ignorados.length, 1);
    assert.deepEqual(LEITURA, LEITURA_CODIGO);
  });

  it('o pacote geral não leva texto do bebê nem do nome artístico', () => {
    const pacote = montarPacotePainel(catalogo, 'geral', true);
    assert.deepEqual([...new Set(pacote.map((t) => t.publico))], ['geral']);
    assert.ok(pacote.some((t) => t.categoria === 'triangulo'));
  });

  it('sem assinatura, a estrela e o triângulo recebem só o resumo', async () => {
    await carregarTextosPainel('geral', servidor(montarPacotePainel(marcado, 'geral', false)));
    assert.match(LEITURA.significadoEstrela.destino[1]!, /\[banco\]$/);
    assert.match(LEITURA.trianguloTela.vida!, /\[banco\]$/);
    assert.equal(LEITURA.arcanoCiclo[1], LEITURA_CODIGO.arcanoCiclo[1]);
  });

  it('uma resposta parcial não desfaz o texto completo de outro público', async () => {
    await carregarTextosPainel('bebe', servidor(montarPacotePainel(marcado, 'bebe', true)));
    await carregarTextosPainel('geral', servidor(montarPacotePainel(marcado, 'geral', false)));
    assert.match(LEITURA.arcanoCiclo[1]!, /\[banco\]$/);
  });
});
