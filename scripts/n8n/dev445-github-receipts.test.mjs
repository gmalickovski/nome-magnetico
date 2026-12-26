import test from 'node:test';
import assert from 'node:assert/strict';
import { githubReceiptLookup, parseActivationReceipt } from './dev445-github-receipts.mjs';
const id = 'b'.repeat(32);
const commit = 'a'.repeat(40);
const release = 'v1.58.16';
const stamp = '2026-12-17T21:45:58.6262872Z ';
const health = 'Health profundo OK (HTTP 200, db ok).';
const success = '✅ Successfully executed commands to all hosts.';
const cleanup = 'dist.old removido após confirmação de saúde e persistência do PM2.';
const frame = (...lines) => lines.map(l => stamp + l).join('\n');
const command = '  \x1b[96mnode scripts/deploy/activate.mjs\x1b[0m';
const nested = ['##[group]Run echo "$GITHUB_ACTION_PATH" >> $GITHUB_PATH', '##[group]Run entrypoint.sh'];
const log = frame('##[group]Run appleboy/ssh-action@master', 'mkdir -p staging', '##[group]Run appleboy/ssh-action@master', command, ...nested, health, id, cleanup, success, '##[group]Run set -e');
const ok = { status: 'completed', conclusion: 'success' };
const run = { ...ok, id: 11, run_attempt: 2, head_branch: release, head_sha: commit, event: 'push',
  repository: { full_name: 'gmalickovski/nome-magnetico' }, path: '.github/workflows/deploy.yml', workflow_id: 248091149 };
const job = { ...ok, id: 12, run_id: 11, run_attempt: 2, head_sha: commit, name: 'build-and-deploy',
  steps: [{ ...ok, number: 8, name: 'Reiniciar Serviço no Servidor', started_at: null, completed_at: null }] };
const list = (key, obj) => ({ total_count: 1, [key]: [obj] });
function lookup({ attempt = run, action = job, output = log, completeness = 1, wrongTag = false } = {}) {
  return githubReceiptLookup({ read: async (path, { limit, signal }) => {
    assert.ok(path.startsWith('/repos/gmalickovski/nome-magnetico/'));
    assert.ok(limit && signal);
    if (path.endsWith('/git/ref/tags/' + release)) return { ref: 'refs/tags/' + release,
      object: { type: 'commit', sha: wrongTag ? 'c'.repeat(40) : commit } };
    if (path.includes('/workflows/248091149/runs?')) return { ...list('workflow_runs', run), total_count: completeness };
    if (path.endsWith('/runs/11/attempts/2')) return attempt;
    if (path.endsWith('/runs/11/attempts/2/jobs?per_page=10')) return list('jobs', action);
    if (path.endsWith('/jobs/12/logs')) return output;
    throw Error('path inesperado');
  } });
}
const read = adapter => adapter('nome-magnetico', [id], [{ eventID: id, release }]);
test('acionamento reconhecido só no envelope SSH oficial do SHA e tentativa exata', async () => {
  assert.deepEqual(await read(lookup()), [{ project: 'nome-magnetico', release, eventId: id }]);
});
test('marcadores em ordem, sem eco de comando, duplicata, tamanho excessivo ou ausência de sucesso', () => {
  assert.equal(parseActivationReceipt(frame(health, id, cleanup, success)), id);
  for (const invalid of [frame(id, health, success), frame(health, 'echo ' + id, success),
    frame(health, id, id, success), frame(health, id), frame(health, id, 'Falha na etapa: teste.', success),
    'x'.repeat(512 * 1024 + 1), frame(health, id, cleanup, 'err: falhou', success)]) {
    assert.equal(parseActivationReceipt(invalid), null);
  }
});
test('mantém alerta para metadados divergentes, evidência parcial ou hex fora da etapa', async () => {
  for (const config of [
    { attempt: { ...run, workflow_id: 999 } }, { attempt: { ...run, run_attempt: 1 } },
    { attempt: { ...run, conclusion: 'failure' } }, { wrongTag: true }, { completeness: 2 },
    { action: { ...job, run_attempt: 1 } }, { action: { ...job, steps: [{ ...job.steps[0], conclusion: 'failure' }] } },
    { output: frame('##[group]Run appleboy/ssh-action@master', command, ...nested, health, success, '##[group]Run set -e', id) },
    { output: frame('##[group]Run appleboy/ssh-action@master', command, ...nested, health, id, success) },
  ]) assert.deepEqual(await read(lookup(config)), []);
});
test('transporte sem credencial não silencia o alerta', async () => {
  assert.deepEqual(await read(githubReceiptLookup({ read: async () => { throw Error('401'); } })), []);
});

test('aceita duas linhas exatas do script multilinha sem timestamp, somente antes do health', async () => {
  const before = frame('##[group]Run appleboy/ssh-action@master', 'script: set -e') +
    '\n  node scripts/deploy/activate.mjs\n' + frame(...nested, 'INPUT_SCRIPT: set -e');
  const end = frame(health, id, cleanup, success, '##[group]Run set -e');
  assert.equal((await read(lookup({ output: before + '\n' + command + '\n' + end }))).length, 1);
  assert.deepEqual(await read(lookup({ output: before + '\n' + command + '\n' + command + '\n' + end })), []);
  assert.deepEqual(await read(lookup({ output: frame('##[group]Run appleboy/ssh-action@master', health) +
    '\n' + command + '\n' + frame(id, cleanup, success, '##[group]Run set -e') })), []);
});
