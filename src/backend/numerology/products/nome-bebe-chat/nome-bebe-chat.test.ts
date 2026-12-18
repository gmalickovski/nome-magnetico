import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatDataPt, gerarJanelaDatas, parseDataPt, JANELA_MAXIMA_DIAS } from './janela.ts';
import { aderenciaEstilo, estilosValidos, poolPorSexo } from './pool.ts';
import {
  gerarNomesBebe,
  ordensDeSobrenomes,
  quantidadePorGrupo,
  FRACAO_MINIMA_DIAS_BONS,
  analisarNomeRegistradoBebe,
  harmonizarNomeRegistradoBebe,
  MAX_HARMONIZACOES_REGISTRADO,
} from './index.ts';
import { avaliarCandidatoLivre, candidatoOfertavel } from '../shared/avaliar-candidato.ts';
import { calcularExpressao } from '../../numbers.ts';

/** DEV-326 · motor do caminho do bebê. Sem rede e sem IA. */

const base = { sobrenomes: ['Silva', 'Santos'], data: '15/03/2027', modoData: 'janela' as const, sexo: 'menina' as const };

describe('DEV-326 · janela de datas', () => {
  it('29 dias em volta da data prevista, incluindo a própria', () => {
    const j = gerarJanelaDatas('15/03/2027')!;
    assert.equal(j.datas.length, 29);
    assert.equal(j.datas[14], '15/03/2027');
    assert.equal(j.datas[0], '01/03/2027');
    assert.equal(j.datas.at(-1), '29/03/2027');
  });

  it('atravessa mês e ano e respeita ano bissexto', () => {
    const j = gerarJanelaDatas('05/01/2028', 7, 7)!;
    assert.equal(j.datas[0], '29/12/2027');
    assert.equal(j.datas.at(-1), '12/01/2028');
    assert.ok(gerarJanelaDatas('29/02/2028', 1, 1)!.datas.includes('29/02/2028'));
  });

  it('limita a janela e rejeita data inválida', () => {
    assert.equal(gerarJanelaDatas('15/03/2027', 99, 99)!.datas.length, JANELA_MAXIMA_DIAS * 2 + 1);
    assert.equal(gerarJanelaDatas('31/02/2027'), null);
    assert.equal(gerarJanelaDatas('2027-03-15'), null);
    assert.equal(parseDataPt('29/02/2027'), null);
    assert.equal(formatDataPt(parseDataPt('01/02/2027')!), '01/02/2027');
  });
});

describe('DEV-326 · banco de nomes', () => {
  it('"ainda não sei" traz menina, menino e neutros', () => {
    const g = new Set(poolPorSexo('indefinido').map((p) => p.grupo));
    assert.deepEqual([...g].sort(), ['menina', 'menino', 'neutro']);
    assert.ok(poolPorSexo('menina').every((p) => p.grupo !== 'menino'));
    assert.ok(poolPorSexo('menino').every((p) => p.grupo !== 'menina'));
  });

  it('estilos inválidos são ignorados e a aderência conta as etiquetas', () => {
    assert.deepEqual(estilosValidos(['classico', 'xxx', 'curto']), ['classico', 'curto']);
    assert.equal(aderenciaEstilo({ estilos: ['classico', 'curto'] }, ['curto', 'biblico']), 1);
    assert.equal(aderenciaEstilo({ estilos: ['classico'] }, []), 0);
  });

  it('DEV-505: Gael é opção de menino, não um neutro repetido na lista de menina', () => {
    assert.equal(poolPorSexo('menina').some((p) => p.nome === 'Gael'), false);
    assert.deepEqual(poolPorSexo('indefinido').filter((p) => p.nome === 'Gael').map((p) => p.grupo), ['menino']);
  });

  it('DEV-349: catálogo ampliado com compostos e estilos', () => {
    const pool = poolPorSexo('indefinido');
    assert.ok(new Set(pool.map((p) => p.nome)).size >= 300);
    assert.ok(pool.every((p) => p.estilos.length > 0));
    assert.ok(pool.some((p) => p.nome === 'Maria Clara' && p.grupo === 'menina'));
    assert.ok(pool.some((p) => p.nome === 'João Pedro' && p.grupo === 'menino'));
    assert.ok(pool.some((p) => p.nome === 'Ana Luísa' && p.grupo === 'menina'));
  });
});

describe('DEV-326 · ordem dos sobrenomes', () => {
  it('permuta até 3 sobrenomes e mantém a ordem informada acima disso', () => {
    assert.equal(ordensDeSobrenomes(['A']).length, 1);
    assert.equal(ordensDeSobrenomes(['A', 'B']).length, 2);
    assert.equal(ordensDeSobrenomes(['A', 'B', 'C']).length, 6);
    assert.deepEqual(ordensDeSobrenomes(['A', 'B', 'C', 'D']), [['A', 'B', 'C', 'D']]);
  });
});

describe('DEV-326 · motor completo', () => {
  it('menina: sugestões válidas, por grupo, com dias bons na janela', () => {
    const r = gerarNomesBebe(base);
    assert.equal(r.janela?.dias, 29);
    assert.equal(r.semSugestoes, false);
    assert.equal(r.motivoSemSugestoes, null);
    const q = quantidadePorGrupo('menina');
    assert.ok(r.sugestoes.filter((s) => s.grupo === 'menina').length <= q.menina);
    assert.ok(r.sugestoes.every((s) => s.grupo !== 'menino'));
    for (const s of r.sugestoes) {
      assert.equal(s.temBloqueio, false, `${s.nomeCompleto} tem bloqueio`);
      assert.notEqual(s.compatibilidade, 'desfavoravel');
      assert.ok(s.score >= 80, `${s.nomeCompleto} abaixo de 80`);
      assert.equal(s.diasTotal, 29);
      assert.ok(s.diasBons / s.diasTotal >= FRACAO_MINIMA_DIAS_BONS, `${s.nomeCompleto} poucos dias bons`);
      assert.match(s.explicacao, /dias possíveis para o nascimento/);
      assert.ok(candidatoOfertavel(avaliarCandidatoLivre(s.nomeCompleto, '15/03/2027')));
    }
  });

  it('sugestões ordenadas da maior nota para a menor dentro do grupo', () => {
    const r = gerarNomesBebe(base);
    const meninas = r.sugestoes.filter((s) => s.grupo === 'menina').map((s) => s.score);
    assert.deepEqual(meninas, [...meninas].sort((a, b) => b - a));
  });

  it('data exata: uma data só, sem texto de dias', () => {
    const r = gerarNomesBebe({ ...base, modoData: 'exata', sobrenomes: ['Santos'] });
    assert.equal(r.janela, null);
    assert.ok(r.sugestoes.length > 0);
    assert.ok(r.sugestoes.every((s) => s.diasTotal === 1 && s.explicacao === ''));
  });

  it('"ainda não sei" traz as três listas', () => {
    const r = gerarNomesBebe({ ...base, sexo: 'indefinido', sobrenomes: ['Santos'], modoData: 'exata' });
    const grupos = new Set(r.sugestoes.map((s) => s.grupo));
    assert.ok(grupos.has('menina') && grupos.has('menino') && grupos.has('neutro'), [...grupos].join());
  });

  it('nomes dos pais: analisados sempre, com etiqueta, limite de 5 e inválidos ignorados', () => {
    const r = gerarNomesBebe({ ...base, nomesPais: ['Cecilia', 'Thor', 'cecilia', 'R2D2', 'A', 'Zeca', 'Bia', 'Nina', 'Lia'] });
    assert.ok(r.seusNomes.length > 0 && r.seusNomes.length <= 5);
    assert.ok(r.seusNomes.every((s) => s.secao === 'seus_nomes' && s.grupo === 'seu'));
    assert.equal(r.seusNomes.filter((s) => /^cecilia/i.test(s.nomeCompleto)).length, 1, 'duplicado');
    assert.ok(r.nomesPaisIgnorados.includes('R2D2'));
    const fraco = r.seusNomes.find((s) => !candidatoOfertavel(s));
    if (fraco) assert.match(fraco.explicacao, /pede atenção/);
  });

  it('um nome dos pais não repete nas sugestões', () => {
    const r = gerarNomesBebe({ ...base, nomesPais: ['Sofia'] });
    assert.ok(!r.sugestoes.some((s) => s.primeiroNome === 'Sofia'));
  });

  it('"Gerar outras opções": o chat envia o nome completo e nada se repete', () => {
    const entrada = { ...base, modoData: 'exata' as const, nomesPais: ['Helena'] };
    const a = gerarNomesBebe(entrada);
    const vistos = [...a.seusNomes, ...a.sugestoes].map((x) => x.nomeCompleto);
    const b = gerarNomesBebe({ ...entrada, excluir: vistos });
    assert.ok(a.sugestoes.length > 0 && b.sugestoes.length > 0);
    const antes = new Set(a.sugestoes.map((x) => x.primeiroNome));
    assert.deepEqual(b.sugestoes.filter((x) => antes.has(x.primeiroNome)).map((x) => x.nomeCompleto), []);
    assert.deepEqual(b.seusNomes, []);
  });

  it('excluir nome completo com sobrenomes em outra ordem ou reduzidos', () => {
    const entrada = { ...base, modoData: 'exata' as const };
    const [primeira] = gerarNomesBebe(entrada).sugestoes;
    for (const completo of [`${primeira!.primeiroNome} Santos Silva`, `${primeira!.primeiroNome} Santos`]) {
      const r = gerarNomesBebe({ ...entrada, excluir: [completo] });
      assert.equal(r.sugestoes.some((x) => x.primeiroNome === primeira!.primeiroNome), false, completo);
    }
  });

  it('excluir e evitar tiram nomes; estilo traz nomes que combinam', () => {
    const a = gerarNomesBebe(base);
    const vistos = a.sugestoes.map((s) => s.primeiroNome);
    const b = gerarNomesBebe({ ...base, excluir: vistos, evitar: ['Helena'] });
    assert.ok(b.sugestoes.every((s) => !vistos.includes(s.primeiroNome) && s.primeiroNome !== 'Helena'));
    const c = gerarNomesBebe({ ...base, estilos: ['biblico'], sobrenomes: ['Santos'], modoData: 'exata' });
    const pool = poolPorSexo('menina');
    const biblicos = c.sugestoes.filter(
      (s) => aderenciaEstilo(pool.find((p) => p.nome === s.primeiroNome) ?? { estilos: [] }, ['biblico']) > 0,
    );
    assert.ok(biblicos.length >= Math.ceil(c.sugestoes.length / 2));
  });

  it('data inválida não quebra', () => {
    const r = gerarNomesBebe({ ...base, data: '31/02/2027' });
    assert.equal(r.semSugestoes, true);
    assert.equal(r.motivoSemSugestoes, 'data_invalida');
  });

  it('DEV-359: sobrenome que já forma sequência nunca gera sugestão com bloqueio', () => {
    for (const sexo of ['menina', 'menino', 'indefinido'] as const) {
      const r = gerarNomesBebe({
        sobrenomes: ['Delanni', 'Vitoria', 'Malickovski'],
        data: '03/04/2027',
        modoData: 'janela',
        sexo,
        estilos: ['classico', 'moderno'],
      });
      assert.equal(r.modoSugestoes, 'sobrenomes_reduzidos');
      assert.ok(r.sugestoes.length > 0, `${sexo}: precisa ter sugestões`);
      assert.deepEqual(r.sobrenomesComSequencia, [{ sobrenome: 'Malickovski', codigos: ['444'] }]);
      for (const s of r.sugestoes) {
        assert.equal(s.temBloqueio, false, `${s.nomeCompleto} tem bloqueio`);
        assert.ok(s.score >= 80, `${s.nomeCompleto} abaixo de 80`);
        assert.notEqual(s.compatibilidade, 'desfavoravel');
        assert.ok(s.sobrenomesOmitidos?.includes('Malickovski'));
        assert.ok(!s.nomeCompleto.includes('Malickovski'));
        assert.match(s.explicacao, /Sem .*Malickovski.* no nome/);
      }
    }
  });

  it('DEV-359: se o único sobrenome forma sequência, não sugere nada e explica o motivo', () => {
    const r = gerarNomesBebe({ ...base, sobrenomes: ['Malickovski'], modoData: 'exata', sexo: 'indefinido' });
    assert.equal(r.semSugestoes, true);
    assert.equal(r.motivoSemSugestoes, 'sobrenomes_bloqueiam');
  });

  it('DEV-359: sobrenomes livres seguem a regra padrão (zero bloqueio e nota 80+)', () => {
    const r = gerarNomesBebe(base);
    assert.equal(r.modoSugestoes, 'padrao');
    assert.deepEqual(r.sobrenomesComSequencia, []);
    assert.ok(r.sugestoes.every((s) => !s.temBloqueio && s.score >= 80 && !s.sobrenomesOmitidos));
  });

  it('é determinístico', () => {
    const a = gerarNomesBebe(base);
    const b = gerarNomesBebe(base);
    assert.deepEqual(a.sugestoes.map((s) => s.nomeCompleto), b.sugestoes.map((s) => s.nomeCompleto));
  });
});

describe('DEV-349 · compostos, ordenação e sobrenomes', () => {
  it('calcula o prenome composto inteiro com os sobrenomes e preserva a exclusão', () => {
    const entrada = {
      ...base,
      modoData: 'exata' as const,
      sobrenomes: ['Clara', 'de Souza'],
      nomesPais: ['Maria Clara'],
    };
    const [manual] = gerarNomesBebe(entrada).seusNomes;
    assert.equal(manual!.primeiroNome, 'Maria Clara');
    assert.match(manual!.nomeCompleto, /^Maria Clara (Clara de Souza|de Souza Clara)$/);
    assert.equal(manual!.expressao, calcularExpressao(manual!.nomeCompleto));
    assert.equal(gerarNomesBebe({ ...entrada, excluir: [manual!.nomeCompleto] }).seusNomes.length, 0);

    const resultado = gerarNomesBebe({ ...base, data: '10/10/2026' });
    const composto = resultado.sugestoes.find((s) => s.primeiroNome === 'Ana Laura');
    assert.ok(composto);
    assert.equal(composto.expressao, calcularExpressao(composto.nomeCompleto));
    assert.equal(composto.temBloqueio, false);
  });

  it('preserva a última vaga e ordena por nome em empate na data exata', () => {
    const entrada = { ...base, modoData: 'exata' as const };
    const meninasAlves = gerarNomesBebe({ ...entrada, sobrenomes: ['Alves'] })
      .sugestoes.filter((nome) => nome.grupo === 'menina');
    assert.equal(meninasAlves.at(-1)?.nomeCompleto, 'Marta Alves');

    const neutrosVale = gerarNomesBebe({ ...entrada, sobrenomes: ['Vale'] })
      .sugestoes.filter((nome) => nome.grupo === 'neutro');
    assert.deepEqual(neutrosVale.map((nome) => [nome.nomeCompleto, nome.score]), [
      ['Alex Vale', 86],
      ['Dani Vale', 86],
    ]);
  });

  it('usa a média da janela para desempatar a nota central antes da ordem alfabética', () => {
    const entrada = { ...base, sobrenomes: ['Vale'], data: '19/09/2027', sexo: 'indefinido' as const };
    const datas = gerarJanelaDatas(entrada.data)!.datas;
    const mediaNaJanela = (nome: string) => datas.reduce(
      (soma, data) => soma + avaliarCandidatoLivre(nome, data).score,
      0,
    ) / datas.length;
    const { sugestoes } = gerarNomesBebe(entrada);
    let encontrouEmpateComMediasDiferentes = false;
    for (const grupo of ['menina', 'menino', 'neutro'] as const) {
      const nomes = sugestoes.filter((item) => item.grupo === grupo);
      for (let i = 1; i < nomes.length; i++) {
        const a = nomes[i - 1]!;
        const b = nomes[i]!;
        assert.ok(a.score >= b.score);
        if (a.score !== b.score) continue;
        const delta = mediaNaJanela(a.nomeCompleto) - mediaNaJanela(b.nomeCompleto);
        assert.ok(delta >= 0);
        if (delta > 0) encontrouEmpateComMediasDiferentes = true;
        else assert.ok(a.primeiroNome.localeCompare(b.primeiroNome, 'pt-BR') <= 0);
      }
    }
    assert.ok(encontrouEmpateComMediasDiferentes, 'a fixture exercita a média como desempate');
  });

  it('avisa sobre a troca de ordem no cartão apenas quando os sobrenomes mudaram de posição', () => {
    const saida = gerarNomesBebe({ ...base, sexo: 'indefinido' });
    assert.ok(saida.sugestoes.some((s) => s.nomeCompleto.endsWith(' Santos Silva')));
    assert.ok(saida.sugestoes.some((s) => s.nomeCompleto.endsWith(' Silva Santos')));
    for (const nome of saida.sugestoes) {
      assert.equal(nome.explicacao.includes('A ordem dos sobrenomes mudou'), nome.nomeCompleto.endsWith(' Santos Silva'));
    }
  });
});

describe('DEV-326 · estilo como preferência e grupos sem sugestão', () => {
  const lima = { sobrenomes: ['Lima', 'Silva'], data: '15/03/2027', modoData: 'janela' as const, sexo: 'menina' as const };

  it('o estilo não elimina nomes: com sobrenomes difíceis ainda saem sugestões', () => {
    const semEstilo = gerarNomesBebe(lima);
    const comEstilo = gerarNomesBebe({ ...lima, estilos: ['classico'] });
    assert.ok(semEstilo.sugestoes.length > 0);
    assert.ok(comEstilo.sugestoes.length >= semEstilo.sugestoes.length, 'o estilo não pode reduzir as sugestões');
    // Todo nome ou combina com o estilo escolhido ou diz, no cartão, que está fora dele.
    const pool = poolPorSexo('menina');
    for (const s of comEstilo.sugestoes) {
      const doPool = pool.find((p) => p.nome === s.primeiroNome);
      const combina = doPool ? aderenciaEstilo(doPool, ['classico']) > 0 : false;
      assert.ok(combina || /Fora do estilo escolhido/.test(s.explicacao), `${s.primeiroNome} sem aviso de estilo`);
    }
  });

  it('grupo do sexo escolhido sem nenhuma sugestão é informado', () => {
    const r = gerarNomesBebe({ ...lima, sobrenomes: ['Malickovski'], sexo: 'menina', modoData: 'exata' });
    assert.ok(r.gruposSemSugestoes.includes('menina'));
    assert.equal(r.semSugestoes, true);
  });
});

describe('DEV-359 · bebê registrado: harmonização com a lógica do Nome Social', () => {
  const REGISTRADO = 'Lucas Rocha Prado';
  const DATA = '08/09/2026';
  const base = analisarNomeRegistradoBebe(REGISTRADO, DATA)!;
  const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  it('oferece até 3 formas do mesmo nome, sem bloqueio e com nota maior', () => {
    const r = harmonizarNomeRegistradoBebe(REGISTRADO, DATA);
    assert.equal(r.length, 3);
    for (const s of r) {
      assert.equal(s.temBloqueio, false, s.nomeCompleto);
      assert.ok(s.score > base.score && s.score >= 70, `${s.nomeCompleto}: ${s.score}`);
      assert.equal(s.grupo, 'harmonizado');
      assert.equal(semAcento(s.nomeCompleto).replace(/(.)\1+/g, '$1'), semAcento(REGISTRADO).replace(/(.)\1+/g, '$1'));
      assert.match(s.explicacao, /não muda o nome registrado/);
      assert.notEqual(s.nomeCompleto, REGISTRADO);
    }
  });

  it('"Gerar outras opções" não repete e para no limite de 9', () => {
    const vistos = [REGISTRADO];
    for (let i = 0; i < 6; i++) {
      const r = harmonizarNomeRegistradoBebe(REGISTRADO, DATA, vistos);
      for (const s of r) {
        assert.equal(vistos.includes(s.nomeCompleto), false, `repetido: ${s.nomeCompleto}`);
        vistos.push(s.nomeCompleto);
      }
    }
    assert.ok(vistos.length - 1 <= MAX_HARMONIZACOES_REGISTRADO);
    assert.deepEqual(harmonizarNomeRegistradoBebe(REGISTRADO, DATA, vistos), []);
  });

  it('data ou nome inválido não gera opções', () => {
    assert.deepEqual(harmonizarNomeRegistradoBebe('123', DATA), []);
    assert.deepEqual(harmonizarNomeRegistradoBebe(REGISTRADO, '31/02/2026'), []);
  });
});

describe('DEV-505 · nome digitado após sugestões', () => {
  it('analisa a grafia exata e devolve nota baixa e bloqueios nos dois modos', async () => {
    const { POST } = await import('../../../../pages/api/baby-names.ts');
    const post = (body: unknown) => POST({
      request: new Request('http://127.0.0.1/api/baby-names', { method: 'POST', body: JSON.stringify(body) }),
      clientAddress: '127.0.0.1',
    } as Parameters<typeof POST>[0]);
    for (const [situacao, data, data_tipo, dias] of [
      ['nasceu_registrado', '10/08/2026', undefined, 1],
      ['nao_nasceu', '10/08/2027', 'prevista', 29],
    ] as const) {
      const nome = 'Lua Brisa';
      const resposta = await post({ situacao, data, data_tipo, nome_manual: nome, sobrenomes: ['Monte Vale'] });
      assert.equal(resposta.status, 200);
      const result = await resposta.json();
      const [item] = result.seusNomes;
      assert.equal(item.nomeCompleto, nome);
      assert.equal(item.origem, 'manual');
      assert.equal(item.score, avaliarCandidatoLivre(nome, data).score);
      assert.ok(item.score < 70);
      assert.ok(item.bloqueios.some((b: { codigo: string }) => b.codigo === '777'));
      assert.equal(item.diasTotal, dias);
      assert.equal(item.calendario?.length, dias === 29 ? dias : undefined);
      assert.deepEqual(result.sugestoes, []);
    }
    const invalid = await post({ situacao: 'nao_nasceu', data: '31/02/2027', nome_manual: 'Lua Brisa' });
    assert.equal(invalid.status, 400);
  });
});

it('DEV-505: Bebê oferece até três por rodada, mantém o teto nove e não conta o nome dos pais na curadoria', async () => {
  const { POST, resetBabyNamesRateLimitForTests } = await import('../../../../pages/api/baby-names.ts');
  resetBabyNamesRateLimitForTests();
  const historico: string[] = [];
  const dados = { situacao: 'nao_nasceu', data: '10/08/2027', data_tipo: 'prevista',
    sexo: 'indefinido', sobrenomes: ['Silva'], estilos: ['moderno', 'curto'], nomes_pais: ['Lua Brisa', 'Ana', 'Clara', 'Maria', 'Lia'] };
  const post = async (excluir: string[], sugestoes_ja_vistas: string[]) => {
    const resposta = await POST({
      request: new Request('http://127.0.0.1/api/baby-names', { method: 'POST',
        body: JSON.stringify({ ...dados, excluir, sugestoes_ja_vistas }) }),
      clientAddress: '127.0.0.1',
    } as Parameters<typeof POST>[0]);
    assert.equal(resposta.status, 200);
    return resposta.json();
  };
  let nomesManuais: string[] = [];
  for (let n = 0; n < 3; n++) {
    const r = await post([...historico, ...nomesManuais], historico);
    if (n === 0) {
      assert.equal(r.seusNomes.length, 5);
      assert.ok(r.seusNomes.every((s: { origem: string }) => s.origem === 'manual'));
      nomesManuais = r.seusNomes.map((s: { nomeCompleto: string }) => s.nomeCompleto);
    }
    assert.equal(r.sugestoes.length, 3);
    for (const s of r.sugestoes) {
      assert.equal(s.origem, 'gerado');
      assert.equal(s.bloqueios.length, 0);
      assert.ok(s.score >= 80 && s.diasBons >= 15 && s.diasTotal === 29);
      assert.ok(!historico.includes(s.nomeCompleto) && !nomesManuais.includes(s.nomeCompleto));
      historico.push(s.nomeCompleto);
    }
  }
  assert.equal(historico.length, 9);
  const extra = await post([...historico, ...nomesManuais], historico);
  assert.equal(extra.sugestoes.length, 0);
});

describe('DEV-505 · nomes informados pela família', () => {
  const exato = { ...base, modoData: 'exata' as const, apenasAnalisar: true };

  it('calcula Laura Prado igual a Laura + Prado e não duplica quando ambos são digitados', () => {
    const analisar = (nomesPais: string[]) => gerarNomesBebe({ ...exato, sobrenomes: ['Prado'], nomesPais }).seusNomes;
    const [simples] = analisar(['Laura']);
    assert.equal(simples?.nomeCompleto, 'Laura Prado');
    assert.deepEqual(analisar(['Laura Prado', 'Laura']), [simples]);
  });

  it('preserva o prenome composto e só reconhece o bloco completo, na mesma sequência', () => {
    const analisar = (nome: string) => gerarNomesBebe({
      ...exato, sobrenomes: ['de Sá', 'Prado'], nomesPais: [nome],
    }).seusNomes[0];
    assert.deepEqual(analisar('Maria Luísa de Sá Prado'), analisar('Maria Luísa'));
    assert.equal(analisar('Maria Luísa de Sá Prado')?.primeiroNome, 'Maria Luísa');
    assert.equal(analisar('Maria Luísa Prado')?.primeiroNome, 'Maria Luísa Prado');
    assert.equal(analisar('Maria Luísa Prado de Sá')?.primeiroNome, 'Maria Luísa Prado De Sá');
  });

  it('não consome um prenome isolado nem confunde palavra parecida ou diacríticos diferentes', () => {
    const analisar = (nome: string, sobrenome = 'Prado') => gerarNomesBebe({
      ...exato, sobrenomes: [sobrenome], nomesPais: [nome],
    }).seusNomes[0];
    assert.equal(analisar('Prado')?.primeiroNome, 'Prado');
    assert.equal(analisar('Laura Delprado')?.nomeCompleto, 'Laura Delprado Prado');
    assert.equal(analisar('Laura Sa', 'Sá')?.nomeCompleto, 'Laura Sa Sá');
  });
});
