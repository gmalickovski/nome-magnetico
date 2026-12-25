import { avaliarNome } from '../../backend/numerology/score';
import { describe, it, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let mockReusableFreeAnalysis: { id: string; status: string } | null = null;
let mockHasUsedFreeAnalysis = false;
let mockCreatedAnalysisId = 'created-free-id-1';
let createAnalysisCalls = 0;
let paidAccess = false;
let priorRows: Record<string, unknown>[] = [];
const priorFilters: unknown[][] = [];
let mockRecentSocial: Record<string, unknown> | null = null;
let updates: Record<string, any>[] = [];
let profileUpdates: Record<string, any>[] = [];
let socialInputsInserts: Record<string, any>[] = [];

const mockUserSupabase = {
  from: (table: string) => {
    const builder: any = {
      select: () => builder,
      eq: (...args: unknown[]) => {
        if (table === 'analyses') priorFilters.push(args);
        return builder;
      },
      order: () => builder,
      limit: async () => ({ data: priorRows.filter(row => priorFilters.slice(-6).every(([field, value]) =>
        row[String(field)] === value)), error: null }),
      single: async () => ({
        data: {
          gender: 'Feminino',
          role: 'user',
          email: 'user@example.com',
          nome: 'Maria Silva',
          birth_name: 'Maria Silva',
          birth_date: '1990-01-01',
        },
        error: null,
      }),
      update: (payload: Record<string, any>) => {
        if (table === 'profiles') profileUpdates.push(payload);
        return builder;
      },
      insert: async (payload: Record<string, any>) => {
        if (table === 'social_name_inputs') socialInputsInserts.push(payload);
        return { data: null, error: null };
      },
    };
    return builder;
  },
};

mock.module('../../backend/db/supabase', {
  namedExports: {
    supabase: mockUserSupabase,
    createUserClient: () => mockUserSupabase,
  },
});

mock.module('../../backend/db/subscriptions', {
  namedExports: {
    hasActiveSubscription: async () => paidAccess,
  },
});

mock.module('../../backend/db/analyses', {
  namedExports: {
    createAnalysis: async () => {
      createAnalysisCalls += 1;
      const id = mockCreatedAnalysisId;
      mockReusableFreeAnalysis = { id, status: 'complete' };
      mockHasUsedFreeAnalysis = true;
      return { id, status: 'pending' };
    },
    updateAnalysis: async (_id: string, value: Record<string, any>) => { updates.push(value); return null; },
    saveMagneticNames: async () => [],
    hasUsedFreeAnalysis: async () => mockHasUsedFreeAnalysis,
    findRecentNomeSocialAnalysisForPdf: async () => mockRecentSocial,
    findReusableFreeAnalysisForUser: async () => mockReusableFreeAnalysis,
  },
});

mock.module('../../backend/db/analysis-processing', {
  namedExports: {
    failStaleAnalysesForUser: async () => {},
    markAnalysisFailed: async () => {},
    STALE_ERROR_MESSAGE: 'stale',
  },
});

mock.module('../../backend/notifications/analysis-complete', { namedExports: { notifyPaidAnalysisComplete: async () => {} } });

const { buildSelectedSocialSummary, POST } = await import('./analyze.ts');

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const analyzeSrc = readFileSync(path.join(currentDir, 'analyze.ts'), 'utf8');
const analysesDbSrc = readFileSync(
  path.join(currentDir, '../../backend/db/analyses.ts'),
  'utf8'
);
const nomeSocialChatSrc = readFileSync(
  path.join(currentDir, '../../frontend/components/app/chat/NomeSocialChat.tsx'),
  'utf8'
);

describe('analyze chat PDF (sem LLM)', () => {
  beforeEach(() => {
    mockReusableFreeAnalysis = null;
    mockRecentSocial = null;
    mockHasUsedFreeAnalysis = false;
    mockCreatedAnalysisId = 'free-analysis-123';
    createAnalysisCalls = 0;
    paidAccess = false; updates = [];
  });

  it('reutiliza análise recente quando nome_ja_escolhido + nome_social_principal', () => {
    assert.match(analyzeSrc, /isChatPdfChosenSocial/);
    assert.match(analyzeSrc, /findRecentNomeSocialAnalysisForPdf/);
    assert.match(analyzeSrc, /reused:\s*true/);
  });

  it('não devolve outro PDF apenas porque a grafia escolhida e as opções são iguais', async () => {
    paidAccess = true;
    mockRecentSocial = {
      id: 'historico-recente', status: 'complete', data_nascimento: '1990-02-14',
      frequencias_numeros: { areaFoco: null, perfilChat: { motivo: 'dia_a_dia' }, ranking: {
        nomeNascimento: 'Ana Vale Silva', dataNascimento: '1990-02-14',
        nomesCandidatos: [{ nomeCompleto: 'Ana Vale', origem: 'manual' }],
      } },
    };
    const post = (nome: string, date: string, intent?: string) => POST({
      request: new Request('http://localhost/api/analyze', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ product_type: 'nome_social', nome_completo: nome, data_nascimento: date,
          nome_social_principal: 'Ana Vale', nome_ja_escolhido: true, ranking_somente_chat: true,
          nomes_candidatos: ['Ana Vale'], nomes_manuais: ['Ana Vale'], perfil_chat: { motivo: 'dia_a_dia' }, prior_chat_intent: intent }) }),
      locals: { accessToken: 'token-fixture', user: { id: 'u123', email: 'user@example.invalid', email_confirmed_at: '2026-01-01T00:00:00Z' } },
    } as any);
    assert.deepEqual(await (await post('Ana Vale Silva', '14/02/1990')).json(), { analysisId: 'historico-recente', reused: true });
    assert.equal(createAnalysisCalls, 0);
    assert.notEqual((await (await post('Ana Vale Silva', '15/02/1990')).json()).analysisId, 'historico-recente');
    assert.notEqual((await (await post('Ana Prado Silva', '14/02/1990')).json()).analysisId, 'historico-recente');
    assert.equal(createAnalysisCalls, 2);
    assert.notEqual((await (await post('Ana Vale Silva', '14/02/1990', 'continue')).json()).analysisId, 'historico-recente');
    assert.equal(createAnalysisCalls, 3);
    mockRecentSocial.status = 'processing';
    assert.deepEqual(await (await post('Ana Vale Silva', '14/02/1990', 'continue')).json(),
      { analysisId: 'historico-recente', reused: true });
    assert.equal(createAnalysisCalls, 3);
    mockRecentSocial.status = "complete";
    const freq = mockRecentSocial.frequencias_numeros as Record<string, unknown>;
    freq.metodoNumerologico = 'nm-dev260';
    assert.equal((await (await post('Ana Vale Silva', '14/02/1990')).json()).analysisId, 'historico-recente');
    freq.metodoNumerologico = 'curso-letra-v1-candidato';
    const nova = await post('Ana Vale Silva', '14/02/1990');
    assert.equal((await nova.json()).analysisId, mockCreatedAnalysisId);
    assert.equal(createAnalysisCalls, 4);
    mockRecentSocial = null;
  });

  it('ramo nome escolhido chama buildSelectedSocialSummary antes de generateSocialAnalysis', () => {
    const idxChosen = analyzeSrc.indexOf('if (nome_social_principal || nome_ja_escolhido)');
    const idxSocialAi = analyzeSrc.indexOf('await withTimeout(generateSocialAnalysis');
    assert.ok(idxChosen >= 0 && idxSocialAi > idxChosen);
    const chosenBranch = analyzeSrc.slice(idxChosen, idxSocialAi);
    assert.match(chosenBranch, /buildSelectedSocialSummary/);
  });

  it('buildSelectedSocialSummary monta texto determinístico', () => {
    const text = buildSelectedSocialSummary({
      nomeNascimento: 'Maria Silva',
      nomeSocial: 'Ana Silva',
      score: 88,
      bloqueios: 0,
      compatibilidade: 'total',
    });
    assert.match(text, /Ana Silva/);
    assert.match(text, /Maria Silva/);
    assert.match(text, /88/);
  });

  it('define findReusableFreeAnalysisForUser em src/backend/db/analyses.ts com filtros corretos', () => {
    assert.match(analysesDbSrc, /export async function findReusableFreeAnalysisForUser/);
    assert.match(analysesDbSrc, /\.or\('is_free\.eq\.true,product_type\.eq\.analise_gratuita'\)/);
    assert.match(analysesDbSrc, /\.in\('status',\s*\['complete',\s*'processing',\s*'pending'\]\)/);
  });

  it('verifica findReusableFreeAnalysisForUser antes de hasUsedFreeAnalysis quando isGratuita e nome_ja_escolhido === true', () => {
    const idxReusable = analyzeSrc.indexOf('findReusableFreeAnalysisForUser(user.id)');
    const idxHasUsed = analyzeSrc.indexOf('hasUsedFreeAnalysis(user.id)');
    assert.ok(idxReusable >= 0 && idxHasUsed > idxReusable);
  });

  it('reutiliza análise gratuita (is_free: true, nome_ja_escolhido: true) retornando 200 { analysisId, reused: true } sem dar 403 na segunda chamada', async () => {
    const locals = {
      user: { id: 'user-free-1', email: 'user@example.com' },
      accessToken: 'token-123',
    };

    const makeReq = () =>
      new Request('http://localhost/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_type: 'analise_gratuita',
          nome_completo: 'Maria Silva',
          data_nascimento: '01/01/1990',
          is_free: true,
          nome_ja_escolhido: true,
        }),
      });

    // 1ª chamada: cria a análise gratuita
    const res1 = await POST({ request: makeReq(), locals } as any);
    assert.equal(res1.status, 200);
    const body1 = await res1.json();
    assert.equal(body1.analysisId, 'free-analysis-123');
    assert.equal(body1.reused, undefined);
    assert.equal(createAnalysisCalls, 1);

    // 2ª chamada: já existe análise gratuita e hasUsedFreeAnalysis = true -> retorna 200 reused: true sem 403
    const res2 = await POST({ request: makeReq(), locals } as any);
    assert.equal(res2.status, 200);
    const body2 = await res2.json();
    assert.deepEqual(body2, {
      analysisId: 'free-analysis-123',
      reused: true,
    });
    assert.equal(createAnalysisCalls, 1);
  });

  it('bloqueia com 403 quando is_free: true mas nome_ja_escolhido não é true e usuário já usou análise gratuita', async () => {
    mockHasUsedFreeAnalysis = true;
    mockReusableFreeAnalysis = { id: 'free-analysis-123', status: 'complete' };

    const req = new Request('http://localhost/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product_type: 'analise_gratuita',
        nome_completo: 'Maria Silva',
        data_nascimento: '01/01/1990',
        is_free: true,
      }),
    });

    const res = await POST({
      request: req,
      locals: { user: { id: 'user-free-1', email: 'user@example.com' }, accessToken: 'token-123' },
    } as any);

    assert.equal(res.status, 403);
  });

  it('NomeSocialChat alinha ensureFreeAnalysisRecord e handleFreePdfDownload com single-flight, overlay e poll 202', () => {
    assert.match(nomeSocialChatSrc, /runChatPdfEnsureOnce/);
    assert.match(nomeSocialChatSrc, /freePdfOverlayPhase/);
    assert.match(nomeSocialChatSrc, /freePdfRunLockRef/);
    assert.match(nomeSocialChatSrc, /freePdfAbortRef/);
    assert.match(nomeSocialChatSrc, /waitAnalysisCompleteForPdf/);
  });
});

it('DEV-299 salva manual com nota inferior, proveniência e contexto para reabertura/PDF', async () => {
  paidAccess = true; updates = [];
  const nome = 'Aaaaaaa';
  const response = await POST({ request: new Request('http://localhost/api/analyze', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ product_type: 'nome_social', nome_completo: 'Alexandra Mendes Vale', data_nascimento: '07/03/1992', nome_social_principal: nome, nome_ja_escolhido: true, nomes_candidatos: [nome], nomes_manuais: [nome], ranking_somente_chat: true, area_foco: 'carreira_negocios', onde_vai_usar: ['contratos'] }),
  }), locals: { user: { id: 'fixture-owner', email: 'fixture@example.com' }, accessToken: 'token-fixture' } } as any);
  assert.equal(response.status, 200);
  for (let attempt = 0; attempt < 20 && !updates.some(u => u.status === 'complete'); attempt++) await new Promise<void>(resolve => setImmediate(resolve));
  const saved = updates.find(u => u.frequencias_numeros?.ranking);
  assert.ok(saved, 'persistiu frequência/ranking no background');
  const data = saved.frequencias_numeros;
  assert.equal(data.selectedNomeSocial, nome);
  assert.equal(data.ranking.nomesCandidatos[0].origem, 'manual');
  assert.equal(data.ranking.nomesCandidatos[0].score, avaliarNome(nome, '07/03/1992').score_v3);
  assert.equal(data.radarVersion, 'contextual-v1');
  assert.equal(data.radarSnapshot.birth.length, 5);
  assert.equal(data.radarSnapshot.selectedName, nome);
  assert.equal(data.areaFoco, 'carreira_negocios');
});

it('DEV-328 persiste perfil_chat, nomes_artisticos e nomes_bebe sem alterar perfil no caminho do bebê', async () => {
  paidAccess = true;
  updates = [];
  profileUpdates = [];
  socialInputsInserts = [];

  const resArtistico = await POST({
    request: new Request('http://localhost/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product_type: 'nome_social',
        nome_completo: 'Maria Silva',
        data_nascimento: '01/01/1990',
        nome_social_principal: 'Lira Sol',
        nome_ja_escolhido: true,
        nomes_candidatos: ['Mari Sol', 'Lira Sol'],
        ranking_somente_chat: true,
        perfil_chat: {
          motivo: 'artistico',
          areaArtistica: 'cantor',
          tipoNomeArtistico: 'ambos',
        },
        nomes_artisticos: {
          proximos: [{ nome: 'Mari Sol', nota: 78, expressao: 3, afinidade: 2, secao: 'proximo' }],
          novos: [{ nome: 'Lira Sol', nota: 91, expressao: 5, afinidade: 1, secao: 'novo' }],
          escolhido: 'Lira Sol',
        },
      }),
    }),
    locals: { user: { id: 'fixture-owner', email: 'fixture@example.com' }, accessToken: 'token-fixture' },
  } as any);
  assert.equal(resArtistico.status, 200);
  for (let i = 0; i < 20 && !updates.some((u) => u.status === 'complete'); i++) {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
  const savedArt = updates.find((u) => u.frequencias_numeros?.nomesArtisticos);
  assert.ok(savedArt, 'persistiu nomesArtisticos');
  assert.equal(savedArt.frequencias_numeros.perfilChat.motivo, 'artistico');
  assert.equal(savedArt.frequencias_numeros.nomesArtisticos.escolhido, 'Lira Sol');
  assert.ok(savedArt.frequencias_numeros.ranking.melhorNome, 'mantém melhorNome para caminho artístico');

  updates = [];
  profileUpdates = [];
  socialInputsInserts = [];

  const resBebe = await POST({
    request: new Request('http://localhost/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product_type: 'nome_social',
        nome_completo: 'Alice Silva',
        data_nascimento: '15/06/2027',
        nome_social_principal: 'Alice Silva',
        nome_ja_escolhido: true,
        nomes_candidatos: ['Alice Silva'],
        ranking_somente_chat: true,
        perfil_chat: {
          motivo: 'bebe',
          bebeMae: 'Maria Silva',
          bebeSituacao: 'nao_nasceu',
          bebeDataTipo: 'prevista',
          bebeSexo: 'menina',
          bebeData: '15/06/2027',
          bebeSobrenomes: ['Silva'],
        },
        nomes_bebe: {
          seusNomes: [],
          sugestoes: [{ nome: 'Alice Silva', nota: 88, expressao: 6, bloqueios: [], diasBons: 22, diasTotal: 29, grupo: 'menina' }],
          janela: { dias: 29, centro: '15/06/2027' },
          escolhido: 'Alice Silva',
        },
      }),
    }),
    locals: { user: { id: 'fixture-owner', email: 'fixture@example.com' }, accessToken: 'token-fixture' },
  } as any);
  assert.equal(resBebe.status, 200);
  for (let i = 0; i < 20 && !updates.some((u) => u.status === 'complete'); i++) {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
  const savedBebe = updates.find((u) => u.frequencias_numeros?.nomesBebe);
  assert.ok(savedBebe, 'persistiu nomesBebe');
  assert.equal(savedBebe.frequencias_numeros.metodoNumerologico, 'nm-dev260');
  assert.equal(savedBebe.frequencias_numeros.perfilChat.motivo, 'bebe');
  assert.equal(savedBebe.frequencias_numeros.nomesBebe.escolhido, 'Alice Silva');
  assert.equal(profileUpdates.length, 0, 'não sobrescreve birth_name/birth_date em profiles no caminho do bebê');
  assert.equal(socialInputsInserts.length, 0, 'não grava social_name_inputs no caminho do bebê');
  assert.ok(savedBebe.frequencias_numeros.ranking.melhorNome, 'mantém melhorNome para caminho bebê');
});


it('DEV-505: exporta cinco ideias da coleta e até cinco testes adicionais só no Bebê', async () => {
  paidAccess = true;
  updates = [];
  const nomes = ['Ana Silva', 'Clara Silva', 'Maria Silva', 'Lia Silva', 'Elisa Silva',
    'Lua Brisa', 'Clara Rocha', 'Ana Rosa', 'Lia Vale', 'Maria Luz'];
  const escolhido = nomes[5];
  const base = {
    product_type: 'nome_social', nome_completo: escolhido, data_nascimento: '10/08/2027',
    nome_social_principal: escolhido, nome_ja_escolhido: true, ranking_somente_chat: true,
    nomes_candidatos: nomes, nomes_manuais: nomes,
  };
  const bebe = {
    perfil_chat: { motivo: 'bebe', bebeSituacao: 'nao_nasceu', bebeDataTipo: 'prevista', bebeData: '10/08/2027' },
    nomes_bebe: {
      seusNomes: nomes.map(nome => ({ nome, nota: 63, expressao: 1, bloqueios: ['777'], grupo: 'seu' })),
      sugestoes: [], janela: { dias: 29, centro: '10/08/2027' }, escolhido,
    },
  };
  const post = (body: unknown) => POST({ request: new Request('http://localhost/api/analyze', {
    method: 'POST', body: JSON.stringify(body),
  }), locals: { user: { id: 'fixture-owner', email: 'fixture@example.com' }, accessToken: 'token-fixture' } } as any);
  assert.equal((await post({ ...base, nomes_manuais: nomes.slice(0, 6) })).status, 400);
  assert.equal((await post({ ...base, ...bebe, perfil_chat: { motivo: 'artistico' } })).status, 400);
  assert.equal((await post({ ...base, ...bebe, nomes_manuais: [...nomes, 'Nome Extra'] })).status, 400);
  assert.equal((await post({ ...base, ...bebe, nomes_manuais: [...nomes.slice(0, 5), 'Nome Extra'] })).status, 400);
  for (const quantidade of [6, 10]) {
    updates = [];
    const recorte = nomes.slice(0, quantidade);
    const res = await post({ ...base, ...bebe, nomes_manuais: recorte, nomes_candidatos: recorte,
      nomes_bebe: { ...bebe.nomes_bebe, seusNomes: bebe.nomes_bebe.seusNomes.slice(0, quantidade) } });
    assert.equal(res.status, 200, await res.text());
    for (let i = 0; i < 20 && !updates.some(u => u.status === 'complete'); i++) await new Promise<void>(resolve => setImmediate(resolve));
    const freq = updates.find(u => u.frequencias_numeros?.nomesBebe)?.frequencias_numeros;
    assert.equal(freq?.nomesBebe.seusNomes.length, quantidade);
    assert.equal(freq?.nomesBebe.escolhido, escolhido);
    assert.equal(freq?.ranking.nomesCandidatos.find((c: any) => c.nomeCompleto === escolhido)?.origem, 'manual');
  }
});

it('DEV-508: consulta somente a conta autenticada, com acesso ativo e dados completos, sem gravar', async () => {
  paidAccess = true;
  const input = { nome_completo: 'Maria Silva', data_nascimento: '01/01/1990', nome_social_principal: 'Maria L Silva',
    nomes_candidatos: ['Maria L Silva'], nomes_manuais: ['Maria L Silva'],
    nome_ja_escolhido: true, ranking_somente_chat: true, perfil_chat: { motivo: 'dia_a_dia' },
    prior_chat_intent: 'check', objetivo_apresentacao: 'Projetos pessoais' };
  const request = (data: Record<string, unknown>, user = true) => POST({
    request: new Request('https://app.example.invalid/api/analyze', { method: 'POST', body: JSON.stringify(data) }),
    locals: user ? { user: { id: 'fixture-owner' }, accessToken: 'token-fixture' } : {},
  } as any);
  priorRows = [{
    id: 'synthetic-prior', user_id: 'fixture-owner', 'social_name_inputs.user_id': 'fixture-owner',
    product_type: 'nome_social', is_free: false, status: 'complete', nome_completo: 'Maria L Silva',
    data_nascimento: '1990-01-01',
    frequencias_numeros: { rankingSomenteChat: true, perfilChat: { motivo: 'dia_a_dia' },
      ranking: { nomeNascimento: 'Maria Silva', dataNascimento: '01/01/1990', areaFoco: null, ondeVaiUsar: [],
        nomesCandidatos: [{ nomeCompleto: 'Maria L Silva', origem: 'manual' }] } },
    social_name_inputs: [{ nome_nascimento: 'Maria Silva', data_nascimento: '1990-01-01',
      nomes_candidatos: ['Maria L Silva'], onde_vai_usar: [], objetivo_apresentacao: 'Projetos pessoais', vibracoes_desejadas: null, contexto_uso: null,
      assinatura_atual: null, aceita_encurtar_apelido: false }],
  }];
  priorFilters.length = 0;
  const before = [createAnalysisCalls, profileUpdates.length, socialInputsInserts.length];
  const matched = await request({ ...input, user_id: 'wrong-client-id' });
  assert.equal(matched.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await matched.json(), { analysisId: 'synthetic-prior' });
  assert.deepEqual(priorFilters.slice(0, 6), [['social_name_inputs.user_id','fixture-owner'],
    ['user_id','fixture-owner'], ['product_type','nome_social'], ['is_free',false], ['status','complete'], ['nome_completo','Maria L Silva']]);
  for (const changed of [{ data_nascimento: '02/01/1990' }, { nome_completo: 'Maria Selva' },
    { perfil_chat: { motivo: 'artistico' } }, { objetivo_apresentacao: 'Outro contexto' }]) {
    assert.deepEqual(await (await request({ ...input, ...changed })).json(), { analysisId: null });
  }
  const original = priorRows[0];
  const freq = original.frequencias_numeros as Record<string, any>;
  for (const change of [{ user_id: 'other' }, { 'social_name_inputs.user_id': 'other' },
    { status: 'processing' }, { status: 'pending' }, { is_free: true }, { social_name_inputs: [] },
    { frequencias_numeros: { ...freq, perfilChat: undefined } },
    { frequencias_numeros: { ...freq, ranking: { ...freq.ranking, dataNascimento: undefined } } },
    { frequencias_numeros: { ...freq, ranking: { ...freq.ranking, ondeVaiUsar: undefined } } },
    { frequencias_numeros: { ...freq, ranking: { ...freq.ranking, nomesCandidatos: [null] } } },
    { data_nascimento: '1991-01-01' }]) {
    priorRows = [{ ...original, ...change }];
    assert.deepEqual(await (await request(input)).json(), { analysisId: null }, JSON.stringify(change));
  }
  const artistic = { motivo: 'artistico', areaArtistica: 'musica' };
  const names = { proximos: [{ nome: 'Maria L Silva', nota: 80, expressao: 3, secao: 'proximo' }],
    novos: [], escolhido: 'Maria L Silva' };
  priorRows = [{ ...original, frequencias_numeros: { ...freq, perfilChat: artistic, nomesArtisticos: names } }];
  assert.deepEqual(await (await request(input)).json(), { analysisId: null });
  assert.deepEqual(await (await request({ ...input, perfil_chat: artistic, nomes_artisticos: names })).json(),
    { analysisId: 'synthetic-prior' });
  const baby = { motivo: 'bebe', bebeSituacao: 'nasceu_sem_registro', bebeData: input.data_nascimento, bebeDataTipo: 'exata' };
  const babyNames = { seusNomes: [{ nome: 'Maria L Silva', nota: 80, expressao: 3, grupo: 'seu', bloqueios: [] }],
    sugestoes: [], janela: null, escolhido: 'Maria L Silva' };
  priorRows = [{ ...original, social_name_inputs: [], frequencias_numeros: { ...freq, perfilChat: baby,
    nomesBebe: babyNames, ranking: { ...freq.ranking, nomeNascimento: babyNames.escolhido } } }];
  const babyInput = { ...input, nome_completo: babyNames.escolhido, perfil_chat: baby, nomes_bebe: babyNames,
    objetivo_apresentacao: undefined };
  assert.deepEqual(await (await request(babyInput)).json(), { analysisId: 'synthetic-prior' });
  assert.deepEqual(await (await request({ ...babyInput, perfil_chat: { ...baby, bebeData: '02/01/1990' } })).json(),
    { analysisId: null });
  priorRows = [original];
  assert.deepEqual(await (await request({ ...input, is_free: true })).json(), { analysisId: null });
  paidAccess = false;
  assert.equal((await request(input)).status, 403);
  assert.equal((await request(input, false)).status, 401);
  assert.deepEqual([createAnalysisCalls, profileUpdates.length, socialInputsInserts.length], before);
  priorRows = [];
});
