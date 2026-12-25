import assert from 'node:assert/strict';
import { beforeEach, it, mock } from 'node:test';
import { calcularCincoNumeros } from '../numerology/numbers';
import { calcularTodosTriangulos } from '../numerology/triangle';
import { getModel, getOpenAIReserve } from './config/models';
import { TASK_CONFIG } from './config/temperatures';

// Processo isolado pelo node:test. SDKs reais com transporte e persistência em memória.
const rows: Record<string, unknown>[] = [];
const calls: Record<string, any>[] = [];
const db = {
  update: () => db, gte: async () => ({ data: [] }),
  select: () => db, eq: () => db, single: async () => ({ data: null }),
  insert: (row: Record<string, unknown>) => rows.push(row),
};
const supabase = { from: (table: string) => table === 'social_name_inputs' ? { insert: async () => ({}) } : db };
mock.module('../db/supabase.ts', { namedExports: { supabase, createUserClient: () => supabase } });
mock.module('../db/subscriptions.ts', { namedExports: { hasActiveSubscription: async () => true } });
const completed = Promise.withResolvers<Record<string, unknown>>();
mock.module('../db/analysis-processing.ts', { namedExports: {
  failStaleAnalysesForUser: async () => {}, markAnalysisFailed: completed.reject, STALE_ERROR_MESSAGE: 'fixture',
} });
mock.module('../db/analyses.ts', { namedExports: {
  createAnalysis: async () => ({ id: 'fixture' }),
  updateAnalysis: async (_id: string, patch: Record<string, unknown>) => {
    if (patch.status === 'complete') completed.resolve(patch);
  },
  saveMagneticNames: async () => {}, hasUsedFreeAnalysis: async () => false,
  findRecentNomeSocialAnalysisForPdf: async () => null, findReusableFreeAnalysisForUser: async () => null,
} });
mock.module('../env/proxy-fetch.ts', { namedExports: { opcoesFetchDoAmbiente: () => ({ fetch: globalThis.fetch }) } });

const candidate = 'gpt-6-luna';
const usage = { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 };
const decision = {
  escopo_pronto_noul: 0.9, clareza_relato_score: 2, area_foco: 'carreira_negocios',
  onde_assina: 'rotina_trabalho', estilo_presenca: 'sobrenome_forte',
  subfoco_momento: 'lideranca_promocao', alerta_compliance_legal_noul: 0,
};
let groqOk = false;
let invalid = false;
let partial = false;
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(String(init?.body));
  calls.push(body);
  const groq = String(url) === 'https://api.groq.com/openai/v1/chat/completions';
  if (!groq) assert.equal(String(url), 'https://api.openai.com/v1/chat/completions');
  if (groq && !groqOk) return Response.json({ error: { message: 'fixture' } }, { status: 404 });
  const model = groq ? body.model : 'modelo-efetivo-fixture';
  const content = body.response_format ? JSON.stringify(invalid ? { ...decision, area_foco: 'fora' } : decision) : 'Texto de teste';
  if (!body.stream) return Response.json({ model, choices: [{ message: { content } }], usage });
  const chunks = [
    { model, choices: [{ delta: { content } }] },
    partial ? { error: { message: 'quota' } } : { model, choices: [], usage },
  ];
  return new Response(chunks.map(c => 'data: ' + JSON.stringify(c) + '\n\n').join('') + 'data: [DONE]\n\n',
    { headers: { 'content-type': 'text/event-stream' } });
};

const { generateAnalysis, streamAnalysis } = await import('./brain');
const { callAI } = await import('./router');
const { POST } = await import('../../pages/api/decide-live');
const nomeCompleto = 'Ana Exemplo Silva';
const dataNascimento = '10/02/1990';
const params = {
  nomeCompleto, dataNascimento, gender: 'F', arcanoRegente: null,
  cincoNumeros: calcularCincoNumeros(nomeCompleto, dataNascimento),
  todosTriangulos: calcularTodosTriangulos(nomeCompleto, dataNascimento),
  bloqueios: [], licoesCarmicas: [], tendenciasOcultas: [], debitosCarmicos: [],
};

beforeEach(() => {
  rows.length = calls.length = 0;
  groqOk = invalid = partial = false;
  for (const key of ['TYPESAFE_API_KEY', 'NM_JEV_REMOTE_DISABLED', 'NM_JEV_MOCK_ONLY', 'GROQ_DECIDE_MODEL']) delete process.env[key];
  Object.assign(process.env, {
    GROQ_API_KEY: 'fixture', OPENAI_API_KEY: 'fixture', AI_DEFAULT_PROVIDER: 'groq',
    OPENAI_FALLBACK_MODEL: candidate, OPENAI_DECIDE_MODEL: candidate,
  });
});

function checkContract(max: number) {
  const body = calls.at(-1)!;
  assert.equal(body.model, candidate);
  assert.equal(body.reasoning_effort, 'none');
  assert.equal(body.max_completion_tokens, max);
  assert.ok(!('temperature' in body || 'max_tokens' in body));
}

it('a seleção da reserva não altera o principal e pode ser desligada', () => {
  assert.equal(getModel('openai', 'analysis'), 'gpt-4o');
  delete process.env.OPENAI_FALLBACK_MODEL;
  assert.equal(getOpenAIReserve('analysis', true), null);
  assert.equal(getOpenAIReserve('analysis'), getModel('openai', 'analysis'));
  for (const value of ['off', 'desconhecido']) {
    process.env.OPENAI_FALLBACK_MODEL = value;
    assert.equal(getOpenAIReserve('analysis'), null);
  }
});

it('rollback com Groq indisponível não chama a OpenAI nem repete a tentativa', async () => {
  process.env.OPENAI_FALLBACK_MODEL = 'off';
  await assert.rejects(generateAnalysis(params, null, null), /GROQ_UNAVAILABLE/);
  await assert.rejects(streamAnalysis(params, null, null).next(), /GROQ_UNAVAILABLE/);
  assert.deepEqual(calls.map(c => c.model), ['openai/gpt-oss-120b', 'openai/gpt-oss-120b']);
});

it('Groq disponível não chama a reserva', async () => {
  groqOk = true;
  assert.equal(await generateAnalysis(params, null, null), 'Texto de teste');
  assert.equal(calls.length, 1);
  assert.equal(rows[0]?.model, 'openai/gpt-oss-120b');
});

for (const streaming of [false, true]) {
  it('Brain com Groq 404 e reserva, streaming=' + streaming, async () => {
    let text = '';
    if (streaming) {
      for await (const part of streamAnalysis(params, null, null)) text += part;
      assert.equal(calls[1]?.stream_options.include_usage, true);
    } else text = await generateAnalysis(params, null, null);
    assert.equal(text, 'Texto de teste');
    assert.equal(calls.length, 2);
    checkContract(6000);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.provider, 'openai');
    assert.equal(rows[0]?.model, 'modelo-efetivo-fixture');
    assert.equal(rows[0]?.tokens_total, 120);
  });
}

it('falha após o primeiro trecho não recomeça a análise', async () => {
  groqOk = partial = true;
  const stream = streamAnalysis(params, null, null);
  assert.equal((await stream.next()).value, 'Texto de teste');
  await assert.rejects(stream.next());
  assert.equal(calls.length, 1);
});

it('limites de cada tarefa no adaptador de reserva', async () => {
  for (const task of Object.keys(TASK_CONFIG) as Array<keyof typeof TASK_CONFIG>) {
    await callAI('Sistema', 'Teste', task, 'openai', candidate);
    checkContract(TASK_CONFIG[task].maxTokens);
  }
});

async function decide() {
  const request = new Request('http://localhost/api/decide-live', { method: 'POST', body: JSON.stringify({
    nome_completo: nomeCompleto, data_nascimento: dataNascimento, objetivo_texto: 'Quero crescer no trabalho',
    onde_assina: ['presenca_digital'],
  }) });
  const res = await POST({ request, locals: { user: { id: 'fixture' } } } as Parameters<typeof POST>[0]);
  assert.equal(res.status, 200);
  return res.json();
}

it('POST decide-live mantém os chips, o painel e as opções quando o JSON de reserva falha', async () => {
  const ok = await decide();
  assert.equal(ok.providerUsed, 'openai-structured');
  assert.equal(ok.ondeAssina, 'presenca_digital');
  assert.equal(ok.subfocoMomento, 'lideranca_promocao');
  assert.equal(rows[0]?.model, 'modelo-efetivo-fixture');
  assert.equal(rows[0]?.tokens_total, 120);
  assert.equal(calls[1]?.response_format.json_schema.strict, true);
  checkContract(600);
  invalid = true;
  const local = await decide();
  assert.equal(local.providerUsed, 'deterministic');
  assert.equal(local.jevTelemetry.attempts[1].outcome, 'invalid-output');
  assert.deepEqual(local.panel, ok.panel);
  assert.deepEqual(local.previewTop3, ok.previewTop3);
  process.env.OPENAI_DECIDE_MODEL = 'off';
  calls.length = 0;
  assert.equal((await decide()).providerUsed, 'deterministic');
  assert.equal(calls.length, 1);
});

it('POST analyze conclui a análise de Nome Atual em segundo plano pela reserva', { timeout: 15000 }, async () => {
  const { POST: analyze } = await import('../../pages/api/analyze');
  const request = new Request('http://localhost/api/analyze', { method: 'POST', body: JSON.stringify({
    nome_completo: nomeCompleto, data_nascimento: dataNascimento, product_type: 'nome_social',
    nomes_candidatos: ['Ana Silva'], ranking_somente_chat: true,
  }) });
  const res = await analyze({ request, locals: { user: { id: 'fixture' }, accessToken: 'fixture' } } as Parameters<typeof analyze>[0]);
  assert.equal(res.status, 200);
  assert.equal((await completed.promise).analise_texto, 'Texto de teste');
  assert.equal(rows[0]?.provider, 'openai');
  assert.equal(rows[0]?.analysis_id, 'fixture');
  checkContract(6000);
});
