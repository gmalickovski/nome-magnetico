import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { montarCatalogoCodigo } from '../../backend/textos/catalogo-codigo';

const catalogo = montarCatalogoCodigo();
let produtosAtivos: string[] = [];
let consultas: string[] = [];

mock.module('../../backend/db/subscriptions', {
  namedExports: {
    hasActiveSubscription: async (_userId: string, produto: string) => {
      consultas.push(produto);
      return produtosAtivos.includes(produto);
    },
  },
});
mock.module('../../backend/textos/textos-service', {
  namedExports: {
    atualizarTextos: async () => ({ fonte: 'banco', versao: 'abc123', aplicados: catalogo.length, falhou: false }),
    linhasAtuais: () => catalogo,
  },
});

const { GET } = await import('./textos');

async function pedir(query: string, logado = true) {
  const res = await GET({
    url: new URL(`http://localhost/api/textos${query}`),
    locals: logado ? { user: { id: 'u1' } } : {},
  } as any);
  return { res, corpo: (await res.json()) as any };
}

describe('GET /api/textos', () => {
  beforeEach(() => {
    produtosAtivos = [];
    consultas = [];
  });

  it('exige login', async () => {
    const { res, corpo } = await pedir('?publico=bebe', false);
    assert.equal(res.status, 401);
    assert.equal(corpo.linhas, undefined);
  });

  it('aceita só o público: sem público, público desconhecido ou dado a mais é recusado', async () => {
    for (const q of ['', '?publico=empresa', '?publico=bebe&nome=Laura', '?publico=bebe&data=03/11/2026']) {
      assert.equal((await pedir(q)).res.status, 400, q);
    }
  });

  it('sem assinatura, só título e resumo', async () => {
    const { res, corpo } = await pedir('?publico=bebe');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Cache-Control'), 'private, no-store');
    assert.ok(corpo.linhas.length);
    assert.ok(corpo.linhas.every((t: any) => t.parcial && !t.texto && Object.keys(t.blocos).length === 0));
  });

  it('estrela e triângulos: qualquer um dos três produtos libera o texto completo', async () => {
    for (const produto of ['nome_social', 'nome_bebe', 'nome_empresa']) {
      produtosAtivos = [produto];
      assert.ok((await pedir('?publico=geral')).corpo.linhas.every((t: any) => !t.parcial), produto);
    }
    produtosAtivos = [];
    assert.ok((await pedir('?publico=geral')).corpo.linhas.every((t: any) => t.parcial));
  });

  it('com assinatura, texto completo; nome_bebe vale só no caminho do bebê', async () => {
    produtosAtivos = ['nome_bebe'];
    assert.ok((await pedir('?publico=bebe')).corpo.linhas.some((t: any) => t.texto && !t.parcial));
    assert.ok((await pedir('?publico=artistico')).corpo.linhas.every((t: any) => t.parcial));

    produtosAtivos = ['nome_social'];
    consultas = [];
    const { corpo } = await pedir('?publico=artistico');
    assert.ok(corpo.linhas.every((t: any) => !t.parcial));
    assert.equal(corpo.versao, 'abc123');
    assert.deepEqual(consultas, ['nome_social']);
  });
});
