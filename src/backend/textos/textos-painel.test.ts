import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { montarCatalogoCodigo } from './catalogo-codigo';
import { restaurarTextosDoCodigo } from './aplicar-textos';
import { montarPacotePainel } from './pacote-painel';
import { rotaUsaTextos } from './rotas';
import { problemasDoTexto } from './regras-texto';
import { carregarTextosPainel, esquecerTextosPainel } from '../../shared/interactive-engine/textos-painel';
import { montarLeituraNomeBebe, montarMapaBebe } from '../../shared/interactive-engine/ramos/bebe-mapa';
import { montarLeituraNomeArtistico } from '../../shared/interactive-engine/ramos/artistico-mapa';
import { idTexto, type TextoNumerologia } from './tipos';

const catalogo = montarCatalogoCodigo();
const marcado: TextoNumerologia[] = catalogo.map((t) => ({
  ...t,
  titulo: t.titulo && `${t.titulo} [banco]`,
  resumo: t.resumo && `${t.resumo} [banco]`,
  texto: t.texto && `${t.texto} [banco]`,
}));

const entrada = { bebeSituacao: 'nao_nasceu', bebeData: '03/11/2026', bebeSexo: 'menina' };
const servidor = (linhas: unknown[], status = 200) => {
  const urls: string[] = [];
  const buscar = (async (url: string) => {
    urls.push(String(url));
    return new Response(JSON.stringify({ linhas }), { status });
  }) as unknown as typeof fetch;
  return { urls, buscar };
};

afterEach(() => {
  restaurarTextosDoCodigo();
  esquecerTextosPainel();
});

describe('DEV-362 · pacote dos painéis', () => {
  it('o bebê não recebe texto adulto de números, arquétipo ou perfil artístico', () => {
    const pacote = montarPacotePainel(catalogo, 'bebe', true);
    assert.deepEqual(pacote.filter((t) => t.publico === 'artistico').map(idTexto), []);
    const geraisDoBebe = new Set(pacote.filter((t) => t.publico === 'geral').map((t) => t.categoria));
    assert.deepEqual([...geraisDoBebe].sort(), ['arcano', 'cores', 'numero']);
    const doBebe = pacote.filter((t) => t.publico === 'bebe');
    assert.equal(doBebe.length, catalogo.filter((t) => t.publico === 'bebe').length);
    assert.deepEqual(doBebe.flatMap(problemasDoTexto), []);
  });

  it('o artístico não recebe texto do bebê', () => {
    assert.equal(montarPacotePainel(catalogo, 'artistico', true).some((t) => t.publico === 'bebe'), false);
  });

  it('sem acesso ativo vão só título e resumo', () => {
    const pacote = montarPacotePainel(catalogo, 'bebe', false);
    assert.ok(pacote.length);
    for (const t of pacote) {
      assert.equal(t.parcial, true, idTexto(t));
      assert.equal(t.texto, '');
      assert.deepEqual(t.blocos, {});
    }
  });

  it('leva só os campos editoriais', () => {
    const sujo = catalogo.map((t) => ({ ...t, origem: 'base_vibraweb', rascunho: { texto: 'x' } }));
    const campos = new Set(montarPacotePainel(sujo, 'artistico', true).flatMap((t) => Object.keys(t)));
    assert.deepEqual([...campos].sort(), ['blocos', 'categoria', 'chave', 'publico', 'resumo', 'texto', 'titulo']);
  });
});

describe('DEV-362 · textos no navegador', () => {
  it('o painel do bebê passa a mostrar o texto do banco, com um pedido só e sem dados pessoais', async () => {
    const { urls, buscar } = servidor(montarPacotePainel(marcado, 'bebe', true));
    assert.equal(await carregarTextosPainel('bebe', buscar), true);
    await carregarTextosPainel('bebe', buscar);
    assert.deepEqual(urls, ['/api/textos?publico=bebe']);
    assert.match(montarMapaBebe(entrada).destino!.resumo, /\[banco\]$/);
    const leitura = montarLeituraNomeBebe('Laura Rocha Prado', entrada)!;
    assert.match(leitura.arcano!.ladoEmocional, /\[banco\]$/);
    assert.match(leitura.arquetipo.temperamento, /\[banco\]$/);
  });

  it('um público novo não desfaz o anterior', async () => {
    await carregarTextosPainel('bebe', servidor(montarPacotePainel(marcado, 'bebe', true)).buscar);
    await carregarTextosPainel('artistico', servidor(montarPacotePainel(marcado, 'artistico', true)).buscar);
    assert.match(montarMapaBebe(entrada).destino!.resumo, /\[banco\]$/);
    const perfil = { areaArtistica: 'cantor' };
    assert.match(montarLeituraNomeArtistico('Clara Prado', '30/03/1993', perfil)!.arquetipo.essencia, /\[banco\]$/);
  });

  it('sem acesso ativo, o resumo é do banco e o resto continua do código', async () => {
    const antes = montarLeituraNomeBebe('Laura Rocha Prado', entrada)!;
    await carregarTextosPainel('bebe', servidor(montarPacotePainel(marcado, 'bebe', false)).buscar);
    assert.match(montarMapaBebe(entrada).destino!.resumo, /\[banco\]$/);
    assert.equal(montarLeituraNomeBebe('Laura Rocha Prado', entrada)!.arcano!.ladoEmocional, antes.arcano!.ladoEmocional);
  });

  it('erro mantém o código e não repete o pedido', async () => {
    const antes = montarMapaBebe(entrada);
    const { urls, buscar } = servidor([], 401);
    assert.equal(await carregarTextosPainel('bebe', buscar), false);
    assert.equal(await carregarTextosPainel('bebe', buscar), false);
    assert.equal(urls.length, 1);
    assert.deepEqual(montarMapaBebe(entrada), antes);
  });
});

describe('DEV-362 · rotas que atualizam os textos', () => {
  it('cobre as telas logadas e as APIs que usam textos', () => {
    for (const p of ['/app', '/app/analises', '/api/decide-live', '/api/evaluate-name/']) {
      assert.equal(rotaUsaTextos(p), true, p);
    }
  });

  it('não pesa em páginas públicas, webhooks e nas rotas de saúde', () => {
    for (const p of ['/', '/nome-bebe', '/appx', '/api/health', '/api/stripe-webhook', '/api/textos', '/api/ops/users']) {
      assert.equal(rotaUsaTextos(p), false, p);
    }
  });
});
