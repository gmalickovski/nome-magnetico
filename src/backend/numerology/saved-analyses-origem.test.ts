import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolverOrigemNome } from './saved-analyses-view.ts';

describe('DEV-317 · tag de origem do nome em Minhas análises', () => {
  const ranking = {
    nomesCandidatos: [
      { nomeCompleto: 'Claudia Delanni Vitoria', origem: 'gerado' },
      { nomeCompleto: 'Claudia Delanni', origem: 'manual' },
    ],
  };
  it('análise gratuita é nome de nascimento', () => {
    assert.equal(resolverOrigemNome(true, 'analise_gratuita', 'Cláudia Delanni Vitória', null, null), 'nascimento');
  });
  it('nome igual ao de nascimento é nome de nascimento', () => {
    assert.equal(resolverOrigemNome(false, 'nome_social', 'Cláudia Delanni Vitória', 'Cláudia Delanni Vitória', ranking), 'nascimento');
  });
  it('nome testado pela pessoa é "Seu teste"', () => {
    assert.equal(resolverOrigemNome(false, 'nome_social', 'Claudia Delanni', 'Cláudia Delanni Vitória', ranking), 'teste');
  });
  it('sugestão gerada é do sistema', () => {
    assert.equal(resolverOrigemNome(false, 'nome_social', 'Claudia Delanni Vitoria', 'Cláudia Delanni Vitória', ranking), 'sistema');
  });
  it('nome escolhido entre as sugestões (origemSugerida usuario, origem gerado) é do sistema', () => {
    const r = { nomesCandidatos: [{ nomeCompleto: 'Guilherme Málickovski', origem: 'gerado', origemSugerida: 'usuario' }] };
    assert.equal(resolverOrigemNome(false, 'nome_social', 'Guilherme Málickovski', 'Guilherme Malickovski Correa', r), 'sistema');
  });
  it('outros produtos não recebem tag', () => {
    assert.equal(resolverOrigemNome(false, 'nome_bebe', 'Ana', null, null), undefined);
  });
});

describe('DEV-317 · card do nome de nascimento', () => {
  it('não tem lixeira e segue o nome do perfil', async () => {
    const { buildSavedAnalysesItems } = await import('./saved-analyses-view.ts');
    const antiga = {
      id: 'free-old', user_id: 'u', product_type: 'analise_gratuita', is_free: true, status: 'complete',
      nome_completo: 'Claudia Delani Vitoria', data_nascimento: '1991-05-31', created_at: '2026-01-01T00:00:00Z',
      score: 50, score_version: 'v3', bloqueios: [], frequencias_numeros: {},
    } as any;
    const itens = buildSavedAnalysesItems([antiga], {
      isAdmin: false, profileBirthName: 'Cláudia Delanni Vitória', profileBirthDate: '1991-05-31',
    });
    const nasc = itens.filter((i) => i.origemNome === 'nascimento');
    assert.equal(nasc.length, 1);
    assert.equal(nasc[0]!.nomeExibido, 'Cláudia Delanni Vitória');
    assert.equal(nasc[0]!.canDelete, false);
  });
});

describe('DEV-505 · referência civil no resultado artístico salvo', () => {
  const civil = 'Tália Monteverde';
  const novo = 'Tália Luar';
  async function panel(
    tipoNomeArtistico?: string,
    options: { data?: string; nome?: string; proximos?: string[]; novos?: string[]; registro?: 'legado' | 'sem-snapshot' } = {},
  ) {
    const { buildSavedAnalysesItems } = await import('./saved-analyses-view');
    const escolhido = options.nome ?? novo;
    const analysis = {
      id: 'artistico-505', user_id: 'u', product_type: 'nome_social' as const, is_free: false,
      status: 'complete', nome_completo: options.registro === 'legado' ? civil : escolhido, data_nascimento: options.data ?? '1990-02-14',
      created_at: '2026-12-17T12:00:00Z', score_version: 'v3', bloqueios: [],
      frequencias_numeros: {
        selectedNomeSocial: escolhido,
        ...(options.registro ? {} : { ranking: { nomeNascimento: civil } }),
        perfilChat: { motivo: 'artistico', areaArtistica: 'cantor', tipoNomeArtistico },
        nomesArtisticos: {
          escolhido, proximos: options.proximos?.map(nome => ({ nome, secao: 'proximo' })) ?? [],
          novos: options.novos?.map(nome => ({ nome, secao: 'novo' })) ?? [],
        },
      },
    };
    const itens = buildSavedAnalysesItems([analysis as unknown as Parameters<typeof buildSavedAnalysesItems>[0][number]], {
      isAdmin: false, profileBirthName: 'Perfil Alterado Depois', profileBirthDate: '1980-03-17',
    });
    return itens.find(i => i.id === analysis.id)!.panelData;
  }

  it('reusa a nota e os números do mesmo cálculo do chat e o nome original da análise', async () => {
    const { buildClientBirthNamePanel } = await import('./birth-name-panel');
    const { nome, score, expressao, destino, motivacao, missao, impressao } = buildClientBirthNamePanel(civil, '14/02/1990');
    const saved = await panel('proximo');
    assert.deepEqual(saved.artisticBirth, { nome, score, expressao, destino, numeros: [destino, expressao, motivacao, missao, impressao] });
    assert.equal(saved.baseScore, score);
    assert.equal(saved.artisticSelected?.nome, novo);
    assert.equal(saved.artisticSelected?.numeros.find(n => n.rotulo === 'Destino')?.numero, destino);
  });

  it('em “ambos”, só restaura o comparativo se o escolhido veio da seção de nomes próximos', async () => {
    assert.equal((await panel('ambos', { proximos: ['  TÁLIA   LUAR  '] })).artisticBirth?.nome, civil);
    assert.equal((await panel('ambos', { novos: [novo] })).artisticBirth, null);
    assert.equal((await panel('ambos')).artisticBirth, null);
  });

  it('não infere comparação para o nome novo, legado ambíguo, data inválida ou mesma grafia', async () => {
    assert.equal((await panel('diferente', { proximos: [novo] })).artisticBirth, null);
    assert.equal((await panel('proximo', { novos: [novo] })).artisticBirth, null);
    assert.equal((await panel()).artisticBirth, null);
    assert.equal((await panel('proximo', { data: '1990-02-31' })).artisticBirth, null);
    assert.equal((await panel('proximo', { nome: civil })).artisticBirth, null);
    assert.equal((await panel('proximo', { registro: 'sem-snapshot' })).artisticBirth, null);
    assert.equal((await panel('proximo', { registro: 'legado' })).artisticBirth?.nome, civil);
  });
});
