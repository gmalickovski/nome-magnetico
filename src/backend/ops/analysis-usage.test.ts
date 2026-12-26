import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadAnalysisUsage } from './analysis-usage';
import { classifyAdminPath, safeOpsRedirect } from '../security/adminHost';

test('published staff entry rewrites to the no-store admin page', () => {
  assert.deepEqual(classifyAdminPath('/caminhos'), {
    kind: 'staff', publicPath: '/caminhos', internalPath: '/ops/caminhos',
  });
  assert.equal(safeOpsRedirect('/caminhos'), '/caminhos');
});

test('complete days, preserves unknown in totals without ranking it, applies the São Paulo day', async () => {
  const data = await loadAnalysisUsage('7', async (start, end) => {
    assert.equal(start, '2026-12-07');
    assert.equal(end, '2026-12-14');
    return { groups: 3, total: 60, rows: [
      { dia: '2026-12-12', caminho: 'bebe', concluidas: 2 },
      { dia: '2026-12-13', caminho: 'artistico', concluidas: '3' },
      { dia: '2026-12-13', caminho: 'sem_classificacao', concluidas: 55 },
    ] };
  }, new Date('2026-12-14T02:59:59Z'));
  assert.equal(data.report?.total, 60);
  assert.deepEqual(data.report?.ranking.map(x => x.path), ['artistico', 'bebe', 'dia_a_dia']);
  assert.equal(data.report?.timeline.length, 7);
  assert.equal(data.report?.timeline[0]?.counts.bebe, 0);
});

test('error or inconsistent rows do not turn into zero', async () => {
  const now = new Date('2026-12-14T03:00:00Z');
  assert.equal((await loadAnalysisUsage('1', async () => ({groups: 1, total: 7, rows: []}), now)).report, null);
  assert.equal((await loadAnalysisUsage('0', async () => { throw Error(); }, now)).report, null);
  assert.equal((await loadAnalysisUsage('1', async () => ({groups: 2, total: 6, rows: [
    { dia: '2026-12-14', caminho: 'bebe', concluidas: 3 },
    { dia: '2026-12-14', caminho: 'bebe', concluidas: 3 },
  ] }), now)).report, null);
});

test('participação usa só os três caminhos e não sugere percentuais sem base', async () => {
  const now = new Date('2026-12-14T03:00:00Z');
  const rows = ['artistico','bebe','analise_gratuita'].map((caminho, i) => ({
    dia: '2026-12-14', caminho, concluidas: [3, 1, 96][i]!,
  }));
  const { report } = await loadAnalysisUsage('30', async () => ({groups: 3, total: 100, rows}), now);
  assert.deepEqual(report?.ranking.map(item => item.share), [0.75, 0.25, 0]);
  const empty = await loadAnalysisUsage('1', async () => ({groups: 0, total: 0, rows: []}), now);
  assert.deepEqual(empty.report?.ranking.map(item => item.share), [null, null, null]);
});
