import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { montarLeituraNomeArtistico, montarMapaArtistico } from '../../../../shared/interactive-engine/ramos/artistico-mapa.js';
import { artisticoNascimentoDoPainel } from './artistic-suggestions-client.js';
import { ChatArtisticPanel } from './ChatArtisticPanel.js';
import { ChatBabyMapIntro } from './ChatBabyMapPanel.js';

const nascimento = { nome: 'Tália Monteverde', score: 58, expressao: 5, destino: 8 };

it('mostra a referência do nome de nascimento antes da resposta da área', () => {
  const referencia = artisticoNascimentoDoPainel({ ...nascimento, nome: '  Tália Monteverde  ' });
  assert.deepEqual(referencia, nascimento);

  const mapa = montarMapaArtistico({});
  assert.equal(mapa.etapas, 0);
  const html = renderToStaticMarkup(createElement(ChatArtisticPanel, { mapa, nascimento: referencia }));
  for (const texto of ['Seu nome de nascimento', 'Tália Monteverde', '58', 'Expressão', 'Destino', 'vem da data']) {
    assert.ok(html.includes(texto), texto);
  }
  assert.doesNotMatch(html, /Nota do nome escolhido|Seu perfil artístico/);
});

it('compara a nota escolhida com a referência e preserva o painel de análises salvas', () => {
  const respostas = { areaArtistica: 'cantor' };
  const mapa = montarMapaArtistico(respostas);
  const selecionado = montarLeituraNomeArtistico('Tália Luar', '14/02/1990', respostas);
  assert.ok(selecionado);

  const html = renderToStaticMarkup(createElement(ChatArtisticPanel, { mapa, selecionado, nascimento }));
  const diferenca = selecionado.nota - nascimento.score;
  assert.match(html, /Nota de nascimento.*58.*Nota do nome escolhido/);
  assert.ok(html.includes(`${diferenca > 0 ? '+' : ''}${diferenca} pontos`));
  assert.match(html, /Nome escolhido.*Tália Luar.*Seu perfil artístico/s);

  const salvo = renderToStaticMarkup(createElement(ChatArtisticPanel, { mapa, selecionado }));
  assert.match(salvo, /Nome escolhido.*Tália Luar.*Seu perfil artístico/s);
  assert.doesNotMatch(salvo, /Seu nome de nascimento|Nota do nome escolhido/);
});

it('não exibe uma referência ausente ou inválida e aceita nota zero', () => {
  assert.equal(artisticoNascimentoDoPainel(null), null);
  assert.equal(artisticoNascimentoDoPainel({ ...nascimento, nome: ' ' }), null);
  assert.equal(artisticoNascimentoDoPainel({ ...nascimento, score: NaN }), null);
  assert.equal(artisticoNascimentoDoPainel({ ...nascimento, expressao: 0 }), null);
  assert.equal(artisticoNascimentoDoPainel({ ...nascimento, destino: NaN }), null);
  assert.equal(artisticoNascimentoDoPainel({ ...nascimento, score: 0 })?.score, 0);
});

it('explica os dados do painel inicial do bebê sem atribuir compatibilidade aos responsáveis', () => {
  const html = renderToStaticMarkup(createElement(ChatBabyMapIntro));
  assert.match(html, /Por onde começamos/);
  assert.match(html, /Expressão\s+e a Motivação/);
  assert.match(html, /quando vocês informarem a data, o Destino do bebê/);
  assert.doesNotMatch(html, /compatib|combinam|sintonia/i);
});

it('usa a nota do PDF artístico e mostra o triângulo do nome escolhido', async () => {
  const { avaliarNome } = await import('../../../../backend/numerology/score');
  const data = '14/02/1990';
  const nome = 'Tália Luar';
  const selecionado = montarLeituraNomeArtistico(nome, data, {})!;
  assert.equal(selecionado.nota, avaliarNome(nome, data).score_v3);
  const html = renderToStaticMarkup(createElement(ChatArtisticPanel, { mapa: montarMapaArtistico({}), selecionado, nascimento }));
  assert.ok(html.includes('Estrela Cabalística de Tália Luar'));
  assert.ok(html.includes('Triângulo da Vida</p><h3') && html.includes('data-nm-zoom-triangulo'));
});

it('distingue previsão e simulação temporária, sem chamar resultado salvo de conversa', async () => {
  const { montarMapaBebe, montarLeituraNomeBebe } = await import('../../../../shared/interactive-engine/ramos/bebe-mapa');
  const { ChatBabyMapPanel } = await import('./ChatBabyMapPanel');
  const perfil = { bebeSituacao: 'nao_nasceu', bebeDataTipo: 'prevista', bebeData: '15/03/2027' };
  const mapa = montarMapaBebe(perfil);
  const leitura = montarLeituraNomeBebe('Laura Prado', perfil)!;
  const render = (datas: string[]) => renderToStaticMarkup(createElement(ChatBabyMapPanel, { mapa, selecionado: {
    leitura, nota: 80, calendario: datas.map(data => ({ data, status: 'bom' })),
  } }));
  const unico = render([perfil.bebeData]);
  assert.ok(unico.includes('data prevista') && unico.includes('Estrela Cabalística de Laura Prado'));
  assert.match(unico, /Destino e Missão podem mudar/);
  assert.doesNotMatch(unico, /a escolha é temporária/i);
  const janela = render([perfil.bebeData, '16/03/2027']);
  assert.match(janela, /a escolha é temporária/i);
  assert.match(janela, /2 de 2 dias favoráveis/);
  const salvo = renderToStaticMarkup(createElement(ChatBabyMapPanel, { mapa: { ...mapa, origem: 'salva' } }));
  assert.match(salvo, /Dados usados/);
  assert.doesNotMatch(salvo, /Atualiza a cada resposta da conversa/);
  const marcada = renderToStaticMarkup(createElement(ChatBabyMapPanel, { mapa: montarMapaBebe({ ...perfil, bebeDataTipo: 'marcada' }) }));
  assert.doesNotMatch(marcada, /cenário da data prevista/i);
  const semData = renderToStaticMarkup(createElement(ChatBabyMapPanel, {
    mapa: { ...montarMapaBebe({}), nomeParaTriangulo: leitura.nome },
  }));
  assert.ok(semData.includes(leitura.nome));
  assert.ok(!semData.includes('harmony-star-svg'));
  for (const html of [unico, janela, semData]) assert.ok(html.includes('data-nm-zoom-triangulo'));
});

it('DEV-505: cores do Bebê são atribuídas à grafia certa quando existe harmonização', async () => {
  const { montarMapaBebe, montarLeituraNomeBebe } = await import('../../../../shared/interactive-engine/ramos/bebe-mapa');
  const { harmonizarNomeRegistradoBebe } = await import('../../../../backend/numerology/products/nome-bebe-chat');
  const { ChatBabyMapPanel } = await import('./ChatBabyMapPanel');
  const data = '08/09/2026';
  const nome = 'Lucas Rocha Prado';
  const harmonizado = harmonizarNomeRegistradoBebe(nome, data)[0]!;
  const perfil = { bebeSituacao: 'nasceu_registrado', bebeData: data, bebeNomeRegistrado: nome };
  const leituraRg = montarLeituraNomeBebe(nome, perfil)!;
  const leitura = montarLeituraNomeBebe(harmonizado.nomeCompleto, perfil)!;
  const html = renderToStaticMarkup(createElement(ChatBabyMapPanel, { mapa: montarMapaBebe(perfil),
    selecionado: { leitura, nota: harmonizado.score, registrado: { leitura: leituraRg, nota: 54 } } }));
  const rgIndex = html.indexOf(`Nome de registro · ${nome}`);
  const hIndex = html.indexOf(`Nome harmonizado · ${harmonizado.nomeCompleto}`);
  assert.ok(rgIndex >= 0 && hIndex > rgIndex);
  for (const c of leituraRg.cores) assert.ok(html.slice(rgIndex, hIndex).includes(c.nome));
  for (const c of leitura.cores) assert.ok(html.slice(hIndex).includes(c.nome));
});


it('DEV-505: painel detalha a leitura do motor e mostra somente escolhas informadas', async () => {
  const { avaliarCandidatoLivre } = await import('../../../../backend/numerology/products/shared/avaliar-candidato');
  const nome = 'Lua Brisa';
  const data = '03/03/1993';
  const perfil = {
    areaArtistica: 'cantor', tipoNomeArtistico: 'proximo', nomeUsoBase: 'Lua',
    sobrenomesObrigatorios: ['Brisa'], preferenciasAssinatura: ['manter_primeiro_nome', 'sem_acento'],
    outrosUsos: ['redes_sociais', 'documentos'],
  };
  const esperado = avaliarCandidatoLivre(nome, data);
  const selecionado = montarLeituraNomeArtistico(nome, data, perfil)!;
  const mapa = montarMapaArtistico(perfil);
  const html = renderToStaticMarkup(createElement(ChatArtisticPanel, { mapa, selecionado }));
  for (const texto of ['Leituras complementares', 'Débitos Kármicos', 'Lições Kármicas',
    'Tendências Ocultas', 'Sequências que pedem atenção', 'Presença no palco', 'Como te chamam',
    'Sobrenomes', 'Preferências', 'Grafia sem acento', 'Onde usar', 'Redes sociais',
    'Nome civil em documentos']) assert.ok(html.includes(texto), texto);
  assert.ok(esperado.licoesCarmicas.length > 0);
  assert.equal(selecionado.leiturasComplementares[2]?.itens.length, esperado.licoesCarmicas.length);
  assert.match(html, /Nenhum identificado nesta leitura/);
  assert.doesNotMatch(html, /Radar|Cronologia do palco|Empresa ou CNPJ/);
  const salvo = renderToStaticMarkup(createElement(ChatArtisticPanel, { mapa: { ...mapa, origem: 'salva' }, selecionado }));
  assert.match(salvo, /Respostas registradas nesta análise/);
  assert.doesNotMatch(salvo, /atualiza a cada resposta/);
});

it('DEV-505: compara na mesma janela nomes sugeridos e digitados, mesmo com nota baixa', async () => {
  const { montarMapaBebe } = await import('../../../../shared/interactive-engine/ramos/bebe-mapa');
  const { gerarJanelaDatas } = await import('../../../../backend/numerology/products/nome-bebe-chat/janela');
  const { avaliarNomeManualBebe, gerarNomesBebe } = await import('../../../../backend/numerology/products/nome-bebe-chat');
  const { nomesNaMesmaJanela, ChatBabyWindowComparison, LinhasComparacaoBebe } = await import('./ChatBabyWindowComparison');
  const data = '10/08/2027';
  const mapa = montarMapaBebe({ bebeSituacao: 'nao_nasceu', bebeDataTipo: 'prevista', bebeData: data, bebeSexo: 'menina', bebeEstilos: ['curto'] });
  const { datas } = gerarJanelaDatas(data)!;
  const manual = avaliarNomeManualBebe('Lua Brisa Teste', data, true)!.item;
  const sugestao = gerarNomesBebe({
    data, modoData: 'janela', sobrenomes: ['Prado'], sexo: 'menina', estilos: ['curto'],
  }).sugestoes[0]!;
  const candidatos = [
    { nome: manual.nomeCompleto, grupoBebe: manual.grupo, origem: 'manual', calendario: manual.calendario, explicacao: manual.explicacao },
    { nome: sugestao.nomeCompleto, grupoBebe: sugestao.grupo, origem: 'gerado', calendario: sugestao.calendario, explicacao: sugestao.explicacao },
  ] as const;
  assert.ok(manual.score < 70 && sugestao.score >= 80);
  const selecionados = nomesNaMesmaJanela([...candidatos, candidatos[0], { ...candidatos[1], nome: 'Outro', calendario: manual.calendario?.slice(1) }], datas);
  assert.equal(selecionados.length, 2);
  const fechado = renderToStaticMarkup(createElement(ChatBabyWindowComparison, { mapa, candidatos }));
  assert.match(fechado, /29 dias · 27\/07\/2027 a 24\/08\/2027/);
  assert.match(fechado, /Sexo informado: Menina/);
  assert.match(fechado, /Estilo escolhido: Curto/);
  assert.match(fechado, /Não prevê a data real nem orienta o parto/);
  assert.doesNotMatch(fechado, /Lua Brisa Teste/);
  const aberto = renderToStaticMarkup(createElement(LinhasComparacaoBebe, { candidatos: selecionados, datas }));
  assert.match(aberto, /teve a maior nota média/);
  assert.match(aberto, /Lua Brisa Teste.+Digitado por vocês/);
  assert.match(aberto, /Sugestão do sistema.+Média.+faixa.+dias sem bloqueio/);
  const marcada = renderToStaticMarkup(createElement(ChatBabyWindowComparison, { mapa: { ...mapa, modoJanela: false }, candidatos }));
  assert.equal(marcada, '');
});

it('DEV-505: reabre somente nomes da mesma janela persistida, preservando origens sem supor como a lista foi preenchida', async () => {
  const { montarMapaBebe } = await import('../../../../shared/interactive-engine/ramos/bebe-mapa');
  const { gerarJanelaDatas } = await import('../../../../backend/numerology/products/nome-bebe-chat/janela');
  const { nomesSalvosNaJanela, metricasComparacaoJanela } = await import('../../../../backend/numerology/products/nome-bebe-chat/comparacao-janela');
  const { ChatBabyWindowComparison, LinhasComparacaoBebe } = await import('./ChatBabyWindowComparison');
  const janela = gerarJanelaDatas('10/08/2027')!;
  const mapa = montarMapaBebe({ bebeSituacao: 'nao_nasceu', bebeDataTipo: 'prevista', bebeData: janela.centro });
  const item = (nome: string, grupo: 'seu' | 'menina') => ({ nome, grupo, nota: 50, expressao: 1, bloqueios: [] });
  const persistido = {
    escolhido: 'Lua Brisa Teste',
    janela: { centro: janela.centro, dias: janela.datas.length },
    seusNomes: [item('Lua Brisa Teste', 'seu')],
    sugestoes: [item(' LUA BRISA  TESTE ', 'menina'), item('Lia Prado', 'menina')],
  };
  const salvos = nomesSalvosNaJanela(persistido, janela);
  assert.deepEqual(salvos, [{ nome: 'Lua Brisa Teste', fonte: 'lista' }, { nome: 'Lia Prado', fonte: 'sistema' }]);
  assert.deepEqual(nomesSalvosNaJanela({ ...persistido, janela: { centro: '11/08/2027', dias: 29 } }, janela), []);
  assert.deepEqual(nomesSalvosNaJanela(null, janela), []);
  const aberto = renderToStaticMarkup(createElement(LinhasComparacaoBebe, { candidatos: salvos, datas: janela.datas }));
  assert.match(aberto, /Lua Brisa Teste.+Da lista de vocês/);
  assert.match(aberto, /Lia Prado.+Sugestão do sistema/);
  assert.match(aberto, /dias sem bloqueio.+dias favoráveis/);
  const salvoAberto = renderToStaticMarkup(createElement(LinhasComparacaoBebe, { candidatos: salvos, datas: janela.datas, listaSalva: true }));
  assert.match(salvoAberto, /(?:Maior média na janela|Empate na média exibida)/);
  assert.match(salvoAberto, /Dias sem bloqueio não equivalem a dias favoráveis/);
  assert.equal(salvoAberto.slice(salvoAberto.indexOf('<ol')), aberto.slice(aberto.indexOf('<ol')));
  const parcial = [...salvos, ...['Dia Um', 'Dia Dois', 'Dia Três', 'Dia Quatro', 'Dia Cinco'].map(nome => ({ nome, fonte: 'sistema' as const }))];
  const parcialAberto = renderToStaticMarkup(createElement(LinhasComparacaoBebe, { candidatos: parcial, datas: janela.datas, listaSalva: true }));
  assert.doesNotMatch(parcialAberto, /Dias sem bloqueio não equivalem a dias favoráveis/);

  const metricas = metricasComparacaoJanela(salvos[0]!, janela.datas);
  assert.equal(metricas.total, 29);
  assert.equal(metricas.favoraveis, 0);
  assert.equal(metricas.livres, 0);
  const outraJanela = gerarJanelaDatas('15/06/2027')!;
  const testeSemBloqueio = metricasComparacaoJanela({ nome: 'Ingrid Silva', fonte: 'sistema' }, outraJanela.datas);
  assert.ok(testeSemBloqueio.livres > testeSemBloqueio.favoraveis);
  assert.ok(metricas.menor <= metricas.media && metricas.media <= metricas.maior);
  assert.match(renderToStaticMarkup(createElement(ChatBabyWindowComparison, { mapa, candidatosSalvos: salvos })), /Comparar os nomes salvos/);
  assert.equal(renderToStaticMarkup(createElement(ChatBabyWindowComparison, { mapa, candidatosSalvos: salvos.slice(0, 1) })), '');
});

it('DEV-505: a legenda da estrela artística usa os números do nome escolhido e explica a origem no chat e ao reabrir', () => {
  const mapa = montarMapaArtistico({ areaArtistica: 'cantor' });
  const leitura = montarLeituraNomeArtistico('Tália Luar', '14/02/1990', {})!;
  const render = (origem: typeof mapa.origem, selecionado = leitura) =>
    renderToStaticMarkup(createElement(ChatArtisticPanel, { mapa: { ...mapa, origem }, selecionado }));
  for (const html of [render(mapa.origem), render('salva')]) {
    const legenda = html.match(/<details[^>]*>.*?Como ler a estrela.*?<\/details>/s)?.[0];
    assert.ok(legenda);
    for (const { rotulo, numero } of leitura.numeros) {
      assert.ok(legenda.includes(`${rotulo} ${numero}</dt>`), rotulo);
    }
    for (const texto of ['data de nascimento', 'todas as letras', 'vogais', 'Combina Destino e Expressão', 'consoantes']) {
      assert.ok(legenda.includes(texto), texto);
    }
    assert.doesNotMatch(legenda, /<details[^>]+open(?:=|>)/);
  }
  const semEscolha = renderToStaticMarkup(createElement(ChatArtisticPanel, { mapa }));
  assert.doesNotMatch(semEscolha, /Como ler a estrela/);
});

it('DEV-505: usa estrela dupla somente para nome próximo e referência civil completa da mesma data', async () => {
  const { buildClientBirthNamePanel } = await import('../../../../backend/numerology/birth-name-panel');
  const mapa = montarMapaArtistico({ areaArtistica: 'cantor', tipoNomeArtistico: 'proximo' });
  const data = '14/02/1990';
  const selecionado = montarLeituraNomeArtistico('Tália Luar', data, {})!;
  const base = buildClientBirthNamePanel('Tália Monteverde', data);
  const nascimento = artisticoNascimentoDoPainel(base)!;
  assert.deepEqual(nascimento.numeros, [base.destino, base.expressao, base.motivacao, base.missao, base.impressao]);
  const render = (compararNascimento: boolean, referencia = nascimento, origem = mapa.origem) =>
    renderToStaticMarkup(createElement(ChatArtisticPanel, { mapa: { ...mapa, origem }, selecionado, nascimento: referencia, compararNascimento }));
  for (const html of [render(true), render(true, nascimento, 'salva')]) {
    assert.match(html, /Estrela comparativa entre nome de nascimento e nome artístico escolhido/);
    assert.match(html, /“Era” mostra o valor no nome de nascimento/);
    assert.match(html, /· igual/); // Destino permanece
    assert.match(html, /· era \d+/); // Pelo menos uma ponta depende da grafia.
    assert.doesNotMatch(html, /nome harmonizado/);
  }
  for (const html of [
    render(false), render(true, { ...nascimento, numeros: undefined }),
    render(true, { ...nascimento, numeros: [99, 1, 2, 3, 4] }),
  ]) {
    assert.match(html, /Estrela Cabalística de Tália Luar/);
    assert.doesNotMatch(html, /Estrela comparativa/);
  }
});

it('DEV-505: fases do painel repetem a projeção do Triângulo da Vida usada no PDF', async () => {
  const { calcularTrianguloVida } = await import('../../../../backend/numerology/triangle');
  const { montarFasesDoTrianguloVida, selecionarFasesDaCarreira } = await import('../../../../shared/fases-triangulo-vida');
  const nome = 'Tália Luar';
  const data = '14/02/1990';
  const leitura = montarLeituraNomeArtistico(nome, data, {})!;
  const tri = calcularTrianguloVida(nome, data);
  const atual = tri.arcanoAtual!.indice;
  const pares = tri.arcanosDePassagem;
  const periodos = pares.slice(atual, atual + 3).map((numero, deslocamento) => ({
    numero, idadeInicio: Math.round((atual + deslocamento) * 90 / pares.length),
    idadeFim: Math.round((atual + deslocamento + 1) * 90 / pares.length), atual: deslocamento === 0,
  }));
  assert.deepEqual(leitura.fasesCarreira.map(({ numero, idadeInicio, idadeFim, atual: corrente }) =>
    ({ numero, idadeInicio, idadeFim, atual: corrente })), periodos);
  const fases = montarFasesDoTrianguloVida(pares, atual);
  assert.equal(selecionarFasesDaCarreira(fases, atual).length, periodos.length);
  const html = renderToStaticMarkup(createElement(ChatArtisticPanel, { mapa: montarMapaArtistico({}), selecionado: leitura }));
  assert.match(html, /Fases da carreira/);
  assert.match(html, /sem prever acontecimentos nem mudar a nota/);
  for (const fase of periodos) assert.match(html, new RegExp(`dos ${fase.idadeInicio} aos ${fase.idadeFim} anos`));
  assert.equal(montarLeituraNomeArtistico('A', data, {})?.fasesCarreira.length, 0);
  assert.equal(montarLeituraNomeArtistico(nome, '31/02/1990', {})?.fasesCarreira.length, 0);
});

it('DEV-510: radar artístico usa somente nome escolhido e data, com os cinco índices gerais', async () => {
  const { computeContextualRadarAxes, motorRadarToRecord } = await import('../../../../shared/interactive-engine/motor-radar.js');
  const nome = 'Tália Luar', data = '14/02/1990';
  const cantor = montarLeituraNomeArtistico(nome, data, { areaArtistica: 'cantor' })!;
  const dj = montarLeituraNomeArtistico(nome, data, { areaArtistica: 'dj_produtor' })!;
  assert.deepEqual(cantor.radar, motorRadarToRecord(computeContextualRadarAxes(nome, data, null)));
  assert.deepEqual(cantor.radar, dj.radar);
  assert.notDeepEqual(cantor.radar, motorRadarToRecord(computeContextualRadarAxes('Tália Monteverde', data, null)));
  assert.equal(montarLeituraNomeArtistico(nome, '31/02/1990', {})?.radar, null);
  const mapa = montarMapaArtistico({ areaArtistica: 'cantor' });
  const html = renderToStaticMarkup(createElement(ChatArtisticPanel, { mapa, selecionado: cantor, nascimento }));
  assert.match(html, /Mapa simbólico do nome artístico/);
  assert.match(html, /Não medem desempenho artístico/);
  assert.doesNotMatch(html, /em sintonia direta/);
  assert.doesNotMatch(renderToStaticMarkup(createElement(ChatArtisticPanel, { mapa })), /Mapa simbólico/);
});

it('DEV-510: radar do bebê reaproveita os eixos do Social para datas únicas e só os eixos do nome sem simulação', async () => {
  const { montarMapaBebe, montarLeituraNomeBebe } = await import('../../../../shared/interactive-engine/ramos/bebe-mapa');
  const { computeContextualRadarAxes } = await import('../../../../shared/interactive-engine/motor-radar');
  const { ChatBabyMapPanel } = await import('./ChatBabyMapPanel');
  const nome = 'Laura Prado';
  const data = '15/03/2027';
  const render = (situacao: string, tipo: string, origem?: 'salva') => {
    const perfil = { bebeSituacao: situacao, bebeDataTipo: tipo, bebeData: data };
    const mapa = { ...montarMapaBebe(perfil), origem };
    const leitura = montarLeituraNomeBebe(nome, perfil)!;
    return renderToStaticMarkup(createElement(ChatBabyMapPanel, { mapa, selecionado: {
      leitura, nota: 83, calendario: [data, '16/03/2027'].map(data => ({ data, status: 'bom' })),
    } }));
  };
  const a = computeContextualRadarAxes(nome, data);
  const b = computeContextualRadarAxes(nome, '16/03/2027');
  for (const [situacao, tipo, rotulo] of [
    ['nasceu_registrado', '', 'Data de nascimento'],
    ['nasceu_nao_registrado', '', 'Data de nascimento'],
    ['nao_nasceu', 'marcada', 'Data marcada'],
  ]) {
    const html = render(situacao, tipo, 'salva');
    assert.ok(html.includes(rotulo));
    assert.match(html, /Radar do nome do bebê/);
    const svg = html.match(/<svg[^>]+aria-label="Mapa de alinhamento vibracional cabalístico"[\s\S]+?<\/svg>/)?.[0] ?? '';
    assert.deepEqual([...svg.matchAll(/class="nm-radar-value"[^>]+>(\d+)</g)].map(m => Number(m[1])),
      ['expressao', 'motivacao', 'destino', 'harmonia_triangulo', 'sequencias'].map(k => a.find(e => e.key === k)?.valuePercent));
    assert.doesNotMatch(svg, /glossario/);
    assert.doesNotMatch(html, /Leitura do nome sem fixar um dia/);
  }
  for (const origem of [undefined, 'salva'] as const) {
    const html = render('nao_nasceu', 'prevista', origem);
    const svg = html.match(/<svg[^>]+aria-label="Mapa de alinhamento vibracional cabalístico"[\s\S]+?<\/svg>/)?.[0] ?? "";
    assert.equal((svg.match(/class="nm-radar-value"/g) ?? []).length, 3);
    assert.equal((html.match(/Depende da data/g) ?? []).length, 2);
    assert.match(html, /Os eixos Nome e Destino e Sintonia de Destino dependem do dia/);
    for (const k of ['motivacao', 'harmonia_triangulo', 'sequencias']) {
      const ax = a.find(e => e.key === k);
      assert.equal(ax?.valuePercent, b.find(e => e.key === k)?.valuePercent);
      assert.ok(svg.includes(`>${ax?.valuePercent}</text>`));
    }
  }
});
