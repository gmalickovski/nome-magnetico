import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildAiOpsMonthlyReport, type AiDayAggregate } from './ops-usage-report.js';

const book = { version: 'fixture', usdPerMillion: { 'openai/model-a': { input: 1, output: 3 } } };
const row = (day: string, o: Partial<AiDayAggregate> = {}): AiDayAggregate => ({
  dia: day, provedor: 'openai', modelo: 'model-a', chamadas: 1, sem_tokens: 0,
  tokens_parciais: 0, entrada_registrados: 100_000, saida_registrados: 50_000,
  chamadas_precificaveis: 1, entrada_precificaveis: 100_000, saida_precificaveis: 50_000, ...o,
});

test('mês civil São Paulo, zeros de calendário, modelos desconhecidos e zero JEV não são custo zero', () => {
  const noTokens = row('2026-12-01', {
    provedor: 'jev', modelo: 'desconhecido', chamadas: 190, sem_tokens: 190,
    entrada_registrados: 0, saida_registrados: 0, chamadas_precificaveis: 0,
    entrada_precificaveis: 0, saida_precificaveis: 0,
  });
  const unknownModel = row('2026-12-02', { modelo: 'novo' });
  const report = buildAiOpsMonthlyReport([
    row('2026-12-01'), noTokens, unknownModel, row('2026-12-04'), row('2026-12-05'), row('2026-11-30'),
  ], book, new Date('2026-12-05T02:59:59Z'), {
    brlPerUsd: 5, asOf: '2026-12-04', source: 'cotação fictícia de teste',
  });
  assert.equal(report.total.calls, 193);
  assert.equal(report.total.knownUsd, 0.50);
  assert.equal(report.total.knownBrl, 2.50);
  assert.equal(report.total.noTokens, 190);
  assert.equal(report.total.unpricedModelCalls, 1);
  assert.equal(report.total.estimatedCostCoverage, 2 / 193);
  assert.equal(report.byProvider.find(p => p.provider === 'jev')?.knownUsd, null);
  assert.equal(report.daily[2]?.calls, 0);
  assert.equal(report.forecast.closedDays, 3);
  assert.equal(report.forecast.knownUsd, null);
  assert.equal(report.forecast.partial, true);
});

test('parcial soma tokens registrados mas não estima custo; sem câmbio ou histórico não inventa preço', () => {
  const r = buildAiOpsMonthlyReport([row('2026-02-01', {
    tokens_parciais: 1, entrada_registrados: 0, chamadas_precificaveis: 0,
    entrada_precificaveis: 0, saida_precificaveis: 0,
  })], book, new Date('2026-02-02T10:00:00Z'));
  assert.equal(r.total.outputTokens, 50_000);
  assert.equal(r.total.knownUsd, null);
  assert.equal(r.total.knownBrl, null);
  assert.equal(r.total.partialTokens, 1);
  assert.equal(r.forecast.knownUsd, null);
  assert.equal(r.forecast.daysInMonth, 28);
});

test('dia sem registros bloqueia a previsão mesmo com todas as chamadas encerradas precificadas', () => {
  const report = buildAiOpsMonthlyReport([
    row('2026-12-01', { tarefa: 'chat' }), row('2026-12-03', { tarefa: 'revisão' }),
    row('2026-12-04', { modelo: 'sem-preço', tarefa: 'chat' }),
  ], book, new Date('2026-12-05T02:59:00Z'), {
    brlPerUsd: 5, asOf: '2026-12-04', source: 'cotação fictícia de teste',
  });
  assert.equal(report.forecast.coverage, 1);
  assert.equal(report.forecast.knownUsd, null);
  assert.equal(report.forecast.knownBrl, null);
  assert.equal(report.forecast.observedDays, 2);
  assert.equal(report.forecast.closedDays, 3);
  assert.equal(report.forecast.partial, true);
  assert.equal(report.total.calls, 3);
  assert.equal(report.total.knownUsd, 0.5);
  assert.equal(report.total.knownBrl, 2.5);
  assert.equal(report.daily[1]?.knownUsd, null);
  assert.equal(report.total.estimatedCostCoverage, 2 / 3);
  assert.deepEqual(report.detail.map(x => x.task), ['chat', 'revisão', 'chat']);
});

test('três dias encerrados completos permitem previsão sem incluir o dia em curso', () => {
  const days = [row('2026-12-01'), row('2026-12-02'), row('2026-12-03')];
  const now = new Date('2026-12-05T02:59:59Z');
  const { forecast } = buildAiOpsMonthlyReport([...days, row('2026-12-04', { modelo: 'sem-preço' })], book, now);
  assert.equal(forecast.observedDays, 3);
  assert.equal(forecast.knownUsd, 7.75);
  assert.equal(forecast.knownBrl, null);
  assert.equal(forecast.partial, false);
  for (const incomplete of [
    row('2026-12-02', { modelo: 'sem-preço' }),
    row('2026-12-02', { tokens_parciais: 1, entrada_registrados: 0, chamadas_precificaveis: 0,
      entrada_precificaveis: 0, saida_precificaveis: 0 }),
  ]) {
    const report = buildAiOpsMonthlyReport([...days, incomplete], book, now);
    assert.equal(report.forecast.observedDays, 3);
    assert.equal(report.forecast.knownUsd, null);
  }
});
