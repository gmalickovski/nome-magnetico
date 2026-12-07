import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { montarCatalogoCodigo } from './catalogo-codigo';
import { aplicarTextos, comTextosAtuais, restaurarTextosDoCodigo } from './aplicar-textos';
import { atualizarTextos, invalidarTextos } from './textos-service';
import { idTexto, type TextoNumerologia } from './tipos';
import { DESTINO_DESC } from '../numerology/interpretations';
import { ARQUETIPOS, getArquetipo } from '../numerology/archetypes';
import { getArcano } from '../numerology/arcanos';
import { calcularTodosTriangulos, detectarBloqueios, BLOQUEIOS_MAP } from '../numerology/triangle';
import { arquetipoBebe } from '../numerology/products/nome-bebe-chat/temperamento-pais';
import { TEXTOS_NO_PALCO } from '../numerology/products/nome-artistico/afinidade-area';

const original = montarCatalogoCodigo();
const doCodigo = (id: string) => structuredClone(original.find((t) => idTexto(t) === id)!);

/** Marca todo texto livre, mantendo o formato. */
function marcar(v: unknown, chave = ''): unknown {
  if (typeof v === 'string') return chave === 'hex' ? v : `${v} [banco]`;
  if (Array.isArray(v)) return v.map((x) => marcar(x, chave));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, marcar(x, k)]));
  return v;
}
const marcarLinha = (t: TextoNumerologia): TextoNumerologia => ({
  ...t,
  titulo: t.titulo && `${t.titulo} [banco]`,
  resumo: t.resumo && `${t.resumo} [banco]`,
  texto: t.texto && `${t.texto} [banco]`,
  blocos: marcar(t.blocos) as Record<string, unknown>,
});

afterEach(() => {
  restaurarTextosDoCodigo();
  invalidarTextos();
});

describe('DEV-362 · aplicar textos do banco', () => {
  it('aplicar os textos do código não muda nada', () => {
    const r = aplicarTextos(structuredClone(original));
    assert.deepEqual(r, { aplicados: original.length, ignorados: [] });
    assert.deepEqual(montarCatalogoCodigo(), original);
  });

  it('todo campo de toda categoria chega ao mapa que o produto lê', () => {
    const marcadas = original.map(marcarLinha);
    aplicarTextos(structuredClone(marcadas));
    assert.deepEqual(montarCatalogoCodigo(), marcadas);
  });

  it('chega às funções que o produto usa e volta ao código', () => {
    aplicarTextos(['arquetipo/1/geral', 'arquetipo/1/bebe', 'arcano/5/geral'].map((id) => marcarLinha(doCodigo(id))));
    assert.match(getArquetipo(1).descricao, /\[banco\]$/);
    assert.match(arquetipoBebe(1).imagem, /\[banco\]$/);
    assert.match(getArcano(5).descricao, /\[banco\]$/);
    aplicarTextos([]);
    assert.deepEqual(montarCatalogoCodigo(), original);
    assert.equal(ARQUETIPOS[1]!.descricao, doCodigo('arquetipo/1/geral').texto);
  });

  it('campo vazio ou formato errado fica com o texto do código', () => {
    const vazio = { ...doCodigo('destino/3/geral'), texto: '' };
    const errado = { ...marcarLinha(doCodigo('licao_carmica/2/geral')), blocos: {} };
    const r = aplicarTextos([vazio, errado]);
    assert.equal(DESTINO_DESC[3], doCodigo('destino/3/geral').texto);
    assert.equal(r.ignorados.length, 1);
  });

  it('o banco não cria chaves: o cálculo de bloqueios não muda', () => {
    const antes = detectarBloqueios(calcularTodosTriangulos('Clara Nogueira Prado', '30/03/1993'));
    const nova = { ...doCodigo('bloqueio/111/geral'), chave: '123' };
    const r = aplicarTextos([nova]);
    assert.equal(r.aplicados, 0);
    assert.equal(BLOQUEIOS_MAP['123'], undefined);
    assert.deepEqual(detectarBloqueios(calcularTodosTriangulos('Clara Nogueira Prado', '30/03/1993')), antes);
  });

  it('texto artístico entra só no mapa do palco', () => {
    const geral = DESTINO_DESC[3];
    aplicarTextos([{ ...doCodigo('destino/3/geral'), publico: 'artistico', texto: 'No palco.' }]);
    assert.equal(TEXTOS_NO_PALCO.destino[3]?.texto, 'No palco.');
    assert.equal(DESTINO_DESC[3], geral);
    restaurarTextosDoCodigo();
    assert.equal(TEXTOS_NO_PALCO.destino[3], undefined);
  });
});

describe('DEV-362 · textos nas análises salvas', () => {
  it('troca a cópia pelo texto atual, sem alterar o original nem criar campos', () => {
    aplicarTextos([marcarLinha(doCodigo('bloqueio/111/geral')), marcarLinha(doCodigo('licao_carmica/2/geral'))]);
    const salva = {
      bloqueios: [{ codigo: '111', titulo: 'antigo', descricao: 'antiga', totalOcorrencias: 2 }, '222'],
      licoes_carmicas: [{ numero: 2, titulo: 'antigo' }],
      frequencias_numeros: { ranking: [{ bloqueios: [{ codigo: '111', titulo: 'antigo' }] }] },
    };
    const copia = structuredClone(salva);
    const atual = comTextosAtuais(salva) as any;
    assert.deepEqual(salva, copia);
    assert.match(atual.bloqueios[0].descricao, /\[banco\]$/);
    assert.equal(atual.bloqueios[0].totalOcorrencias, 2);
    assert.equal(atual.bloqueios[1], '222');
    assert.match(atual.licoes_carmicas[0].titulo, /\[banco\]$/);
    assert.equal('descricao' in atual.licoes_carmicas[0], false);
    assert.match(atual.frequencias_numeros.ranking[0].bloqueios[0].titulo, /\[banco\]$/);
  });

  it('item desconhecido continua como foi salvo', () => {
    const salva = { debitos_carmicos: [{ numero: 99, titulo: 'meu', descricao: 'meu' }] };
    assert.deepEqual(comTextosAtuais(salva), salva);
  });
});

describe('DEV-362 · serviço de textos', () => {
  const linhas = [marcarLinha(doCodigo('destino/1/geral'))];

  it('lê uma vez e usa o cache; a versão muda com o texto', async () => {
    let leituras = 0;
    const ler = async () => {
      leituras += 1;
      return structuredClone(linhas);
    };
    const a = await atualizarTextos(ler);
    await atualizarTextos(ler);
    assert.equal(leituras, 1);
    assert.equal(a.fonte, 'banco');
    invalidarTextos();
    const b = await atualizarTextos(async () => [{ ...linhas[0]!, texto: 'outro' }]);
    assert.notEqual(a.versao, b.versao);
    assert.equal(DESTINO_DESC[1], 'outro');
  });

  it('despublicar o último texto volta à reserva e muda a versão dos PDFs', async () => {
    const antes = await atualizarTextos(async () => structuredClone(linhas));
    invalidarTextos();
    const depois = await atualizarTextos(async () => []);
    assert.equal(depois.falhou, false);
    assert.equal(depois.aplicados, 0);
    assert.notEqual(depois.versao, antes.versao);
    assert.equal(DESTINO_DESC[1], doCodigo('destino/1/geral').texto);
  });

  it('leitura anterior à retirada não repõe o texto no cache', async () => {
    let concluir!: (valor: typeof linhas) => void;
    const pendente = atualizarTextos(() => new Promise(resolve => { concluir = resolve; }));
    invalidarTextos();
    const atual = await atualizarTextos(async () => []);
    concluir(linhas);
    assert.deepEqual(await pendente, atual);
    assert.equal(DESTINO_DESC[1], doCodigo('destino/1/geral').texto);
  });

  it('falha do banco mantém os últimos textos lidos', async () => {
    await atualizarTextos(async () => structuredClone(linhas));
    invalidarTextos();
    const r = await atualizarTextos(async () => {
      throw new Error('fora do ar');
    });
    assert.equal(r.falhou, true);
    assert.match(DESTINO_DESC[1]!, /\[banco\]$/);
  });
});
