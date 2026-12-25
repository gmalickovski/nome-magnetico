import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { avaliarNome } from './score';
import type { Analysis } from '../db/analyses';
import { buildSavedAnalysesItems } from './saved-analyses-view';

function makeBaseAnalysis(overrides: Partial<Analysis>): Analysis {
  return {
    id: 'id-1',
    user_id: 'user-1',
    product_type: 'nome_social',
    nome_completo: 'ANA PAULA FERREIRA LIMA',
    data_nascimento: '1985-03-15',
    numero_expressao: 3,
    numero_destino: 5,
    numero_motivacao: 6,
    numero_missao: 5,
    numero_impressao: 6,
    numero_personalidade: 1,
    arcano_regente: 12,
    bloqueios: [],
    triangulo_da_vida: null,
    triangulo_vida: null,
    triangulo_pessoal: null,
    triangulo_social: null,
    triangulo_destino: null,
    licoes_carmicas: null,
    tendencias_ocultas: null,
    debitos_carmicos: null,
    frequencias_numeros: null,
    analise_texto: null,
    score: 88,
    score_version: 'v3',
    score_v3: 92,
    nivel: null,
    potencial: null,
    score_detalhe: null,
    parent_analysis_id: null,
    recalculated_from_version: null,
    recalculated_at: null,
    opt_in: false,
    opt_in_data: null,
    status: 'complete',
    is_free: false,
    is_analyst_generated: false,
    error_message: null,
    created_at: '2026-11-10T10:00:00.000Z',
    updated_at: '2026-11-10T10:00:00.000Z',
    completed_at: '2026-11-10T10:00:00.000Z',
    ...overrides,
  };
}

describe('buildSavedAnalysesItems', () => {
  it('abre o nascimento sintetizado a partir da análise clicada, sem trocar pela mais recente', () => {
    const newer = makeBaseAnalysis({ id: 'newer', nome_harmonizado: 'Ana Vale', frequencias_numeros: { selectedNomeSocial: 'Ana Vale' } });
    const older = makeBaseAnalysis({ id: 'older', nome_harmonizado: 'Ana Vále', created_at: '2026-10-01T00:00:00Z', frequencias_numeros: { selectedNomeSocial: 'Ana Vále' } });
    const items = buildSavedAnalysesItems([newer, older], { preferredBirthSourceAnalysisId: 'older' });
    assert.ok(items.some(item => item.id === 'older__birth'));
    assert.ok(!items.some(item => item.id === 'newer__birth'));
    const fallback = buildSavedAnalysesItems([newer, older], { preferredBirthSourceAnalysisId: 'foreign-id' });
    assert.ok(fallback.some(item => item.id === 'newer__birth'), 'ID inexistente não cria uma análise nem acessa dados de outro usuário');
  });
  it('inclui análise gratuita concluída do nome de nascimento, ordena por mais recente primeiro e preenche vidaBloqueiosCodigos', () => {
    const older = makeBaseAnalysis({
      id: 'older',
      created_at: '2026-11-01T10:00:00.000Z',
      nome_completo: 'ANA PAULA FERREIRA LIMA',
      score_v3: 42,
    });
    const newer = makeBaseAnalysis({
      id: 'newer',
      created_at: '2026-11-14T10:00:00.000Z',
      nome_completo: 'ANA PAULA FERREIRA LIMA',
      score_v3: 95,
      frequencias_numeros: {
        selectedNomeSocial: 'ANA PAULA FÉRREIRA',
        is_favorite: true,
        areaFoco: 'carreira',
        ondeVaiUsar: ['Redes sociais'],
        ranking: {
          nomeNascimento: 'ANA PAULA FERREIRA LIMA',
          dataNascimento: '15/03/1985',
        },
      },
    });
    const free = makeBaseAnalysis({
      id: 'free-1',
      product_type: 'analise_gratuita',
      is_free: true,
      created_at: '2026-10-15T10:00:00.000Z',
      nome_completo: 'ANA PAULA FERREIRA LIMA',
    });

    const items = buildSavedAnalysesItems([older, free, newer], { isAdmin: false });

    assert.equal(items.length, 3);
    assert.equal(items[0].id, 'newer');
    assert.equal(items[1].id, 'older');
    assert.equal(items[2].id, 'free-1');
    assert.equal(items[0].nomeExibido, 'ANA PAULA FÉRREIRA');
    assert.equal(items[0].isFavorite, true);
    assert.ok(items[0].cardData);
    assert.equal(items[0].cardData.nome, 'ANA PAULA FÉRREIRA');
    // DEV-421: a nota exibida é a de hoje para o nome exibido, não a salva (95 no fixture).
    assert.equal(items[0].cardData.score, avaliarNome('ANA PAULA FÉRREIRA', '15/03/1985').score_v3);
    assert.ok(Array.isArray(items[0].cardData.vidaBloqueiosCodigos));
    assert.ok(items[0].panelData.birthPanel);
    assert.ok(items[0].panelData.harmonizedPanel);
    assert.equal(items[0].panelData.isSuggestion, true);
    assert.equal(items[0].panelData.showRadar, true);
    assert.equal(items[0].panelData.showReadingSummary, true);
    assert.equal(items[2].canFavorite, false);
  });

  it('sintetiza análise padrão do nome de nascimento não harmonizado quando não há analise_gratuita', () => {
    const harmonized = makeBaseAnalysis({
      id: 'harm-only',
      created_at: '2026-11-14T10:00:00.000Z',
      nome_completo: 'ANA PAULA FERREIRA LIMA',
      score_v3: 95,
      frequencias_numeros: {
        selectedNomeSocial: 'ANA PAULA FÉRREIRA',
        ranking: {
          nomeNascimento: 'ANA PAULA FERREIRA LIMA',
          dataNascimento: '15/03/1985',
        },
      },
    });

    const items = buildSavedAnalysesItems([harmonized], { isAdmin: false });

    assert.equal(items.length, 2);
    assert.equal(items[0].id, 'harm-only');
    assert.equal(items[1].id, 'harm-only__birth');
    assert.equal(items[1].isSynthetic, true);
    assert.equal(items[0].pdfAnalysisId, 'harm-only');
    assert.equal(items[1].pdfAnalysisId, null);
    assert.equal(items[1].nomeExibido, 'ANA PAULA FERREIRA LIMA');
    assert.equal(items[1].panelData.harmonizedPanel, null);
    assert.equal(items[1].canFavorite, false);
    assert.equal(items[1].canDelete, false);
  });
});

describe('análise do bebê salva (o chat grava como nome_social)', () => {
  const bebe = (situacao: string, escolhido: string) =>
    makeBaseAnalysis({
      id: 'bebe-1',
      nome_completo: escolhido,
      data_nascimento: '2026-08-10',
      frequencias_numeros: {
        selectedNomeSocial: escolhido,
        ranking: { nomeNascimento: escolhido, dataNascimento: '10/08/2026' },
        perfilChat: {
          motivo: 'bebe',
          bebeMae: 'Marina Teste Pereira',
          bebePai: 'Carlos Exemplo Souza',
          bebeData: '10/08/2026',
          bebeSituacao: situacao,
          ...(situacao === 'nasceu_registrado' ? { bebeNomeRegistrado: 'Helena Pereira Souza' } : {}),
        },
      },
    });
  const montar = (linha: ReturnType<typeof bebe>) =>
    buildSavedAnalysesItems([linha], {
      isAdmin: false,
      profileBirthName: 'Marina Teste Pereira',
      profileBirthDate: '1992-03-14',
    });

  it('abre o painel do bebê, sem nenhum bloco do painel adulto', () => {
    const item = montar(bebe('nasceu_sem_registro', 'Maria Pereira Souza')).find((i) => i.id === 'bebe-1')!;
    const p = item.panelData;
    assert.equal(p.babySelected?.leitura.nome, 'Maria Pereira Souza');
    assert.equal(p.babySelected?.rotulo, 'Nome escolhido');
    assert.ok(p.babyMap && p.babyMap.etapas > 0);
    assert.deepEqual(
      [p.birthPanel, p.harmonizedPanel, p.starPanelData, p.radarAxes, p.readingSummary],
      [null, null, null, null, null],
    );
    assert.deepEqual(
      [p.showScoreCard, p.showStarDetail, p.showRadar, p.showReadingSummary],
      [false, false, false, false],
    );
  });

  it('não é nome de nascimento da conta, não vira principal e pede o PDF do bebê', () => {
    const item = montar(bebe('nasceu_sem_registro', 'Maria Pereira Souza')).find((i) => i.id === 'bebe-1')!;
    assert.equal(item.origemNome, 'bebe');
    assert.equal(item.productType, 'nome_bebe');
    assert.equal(item.productName, 'Nome de Bebê');
    assert.equal(item.birthName, null);
    assert.equal(item.canFavorite, false);
    assert.equal(item.canDelete, true);
    assert.ok(item.cardData && item.score != null);
  });

  it('o card de nascimento da conta continua sendo o da própria pessoa', () => {
    const outros = montar(bebe('nasceu_sem_registro', 'Maria Pereira Souza')).filter((i) => i.id !== 'bebe-1');
    assert.deepEqual(outros.map((i) => i.nomeExibido), ['Marina Teste Pereira']);
  });

  it('bebê registrado compara a forma harmonizada com o nome do registro', () => {
    const sel = montar(bebe('nasceu_registrado', 'Helená Pereira Souzã')).find((i) => i.id === 'bebe-1')!
      .panelData.babySelected!;
    assert.equal(sel.rotulo, 'Forma harmonizada');
    assert.equal(sel.registrado?.leitura.nome, 'Helena Pereira Souza');
    assert.ok(sel.registrado!.nota < sel.nota);
  });
});

describe('painel salvo por rota', () => {
  const montar = (frequencias: Record<string, unknown>, nome: string, iso: string) =>
    buildSavedAnalysesItems(
      [makeBaseAnalysis({ id: 'rota-1', nome_completo: nome, data_nascimento: iso, frequencias_numeros: frequencias })],
      { isAdmin: false, profileBirthName: 'Marina Teste Pereira', profileBirthDate: '1992-03-14' },
    ).find((i) => i.id === 'rota-1')!;

  it('bebê com data prevista mostra o calendário dos dias do parto', () => {
    const item = montar(
      {
        selectedNomeSocial: 'Maria Pereira Souza',
        perfilChat: { motivo: 'bebe', bebeData: '10/03/2027', bebeSituacao: 'nao_nasceu', bebeDataTipo: 'prevista' },
      },
      'Maria Pereira Souza',
      '2027-03-10',
    );
    assert.equal(item.panelData.babySelected?.calendario?.length, 29);
  });

  it('DEV-505: ao reabrir Bebê, o piso da janela vem da origem do nome completo', () => {
    const nome = 'Maria Clara Prado';
    const perfilChat = { motivo: 'bebe', bebeData: '10/08/2027', bebeSituacao: 'nao_nasceu',
      bebeDataTipo: 'prevista', bebeNomesPais: ['Maria Clara'] };
    const manual = { nome, nota: 72, expressao: 1, bloqueios: [], grupo: 'seu' };
    const curado = { ...manual, grupo: 'menina' };
    const dias = (seusNomes: unknown[], sugestoes: unknown[]) => montar({
      selectedNomeSocial: nome, perfilChat, nomesBebe: { escolhido: nome, seusNomes, sugestoes },
    }, nome, '2027-08-10').panelData.babySelected!.calendario!.filter(dia => dia.status === 'bom').length;
    assert.equal(dias([manual], []), 22);
    assert.equal(dias([], [curado]), 0);
    assert.equal(dias([manual], [curado]), 22);
  });

  it('nome artístico abre o painel artístico e pede o PDF artístico', () => {
    const item = montar(
      {
        selectedNomeSocial: 'Lira',
        ranking: { nomeNascimento: 'Marina Teste Pereira', dataNascimento: '14/03/1992' },
        perfilChat: { motivo: 'artistico', areaArtistica: 'cantor', detalheArtistico: ['pop'], generoPersona: 'feminino' },
      },
      'Marina Teste Pereira',
      '1992-03-14',
    );
    const p = item.panelData;
    assert.equal(p.artisticSelected?.nome, 'Lira');
    assert.ok(p.artisticMap && p.artisticMap.etapas > 0);
    assert.deepEqual(
      [p.birthPanel, p.harmonizedPanel, p.starPanelData, p.radarAxes, p.readingSummary],
      [null, null, null, null, null],
    );
    assert.equal(item.origemNome, 'artistico');
    assert.equal(item.productName, 'Nome Artístico');
    assert.equal(item.birthName, 'Marina Teste Pereira');
    assert.ok(item.cardData && item.score != null);
  });
  it('DEV-505: a leitura artística salva não confunde afinidade com a área e relação com o Destino', () => {
    const item = montar({
      selectedNomeSocial: 'Guy',
      ranking: { nomeNascimento: 'Cláudio Monte Vale', dataNascimento: '14/02/1989' },
      perfilChat: { motivo: 'artistico', areaArtistica: 'cantor' },
    }, 'Cláudio Monte Vale', '1989-02-14');
    assert.equal(item.panelData.artisticSelected?.sintonia, 'neutro');
    assert.equal(item.panelData.artisticSelected?.afinidade.nivel, 'Boa afinidade com a área');
    assert.equal(item.cardData?.rotuloCompatibilidade, 'Relação neutra com o seu Destino');
    assert.equal(item.cardData?.afinidadeArea, 'Boa afinidade com a área');
  });

});

it('DEV-510: painel e PDF Social usam a mesma revisão salva e descartam uma versão incompatível', async () => {
  const { computeContextualRadarAxes, motorRadarToRecord } = await import('../../shared/interactive-engine/motor-radar');
  const { CONTEXTUAL_RADAR_VERSION } = await import('../../shared/interactive-engine/radar-context');
  const birthName = 'Alexandra Mendes Vale';
  const selectedName = 'Aléxandra M. Vale';
  const data = '14/02/1990';
  const birth = computeContextualRadarAxes(birthName, data, null);
  const selected = computeContextualRadarAxes(selectedName, data, null);
  // Simula uma revisão histórica válida que difere da leitura corrente.
  const snapshot = {
    birthName, selectedName, context: { areaFoco: null, ondeAssinaRaw: [] },
    birth: birth.map(a => ({ ...a, value: 0.47, valuePercent: 47 })),
    selected: selected.map(a => ({ ...a, value: 0.82, valuePercent: 82 })),
  };
  const open = (radarVersion: string) => {
    const row = makeBaseAnalysis({
      nome_completo: birthName, nome_harmonizado: selectedName, data_nascimento: '1990-02-14',
      frequencias_numeros: {
        ranking: { nomeNascimento: birthName, dataNascimento: data },
        selectedNomeSocial: selectedName, radarSnapshot: snapshot, radarVersion,
      },
    });
    return buildSavedAnalysesItems([row], { isAdmin: false }).find(item => item.id === row.id)!.panelData;
  };
  const saved = open(CONTEXTUAL_RADAR_VERSION);
  assert.deepEqual(saved.radarAxes, motorRadarToRecord(snapshot.birth));
  assert.deepEqual(saved.radarOverlayAxes, motorRadarToRecord(snapshot.selected));
  const fallback = open('incompativel');
  assert.deepEqual(fallback.radarAxes, motorRadarToRecord(birth));
  assert.deepEqual(fallback.radarOverlayAxes, motorRadarToRecord(selected));
});
