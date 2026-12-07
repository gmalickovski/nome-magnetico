import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { activate, healthy, smoke } from './activate.mjs';

function fixture(t, previous = true) {
  const root = mkdtempSync(join(tmpdir(), 'dev428-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of previous ? ['dist', '.deploy-staging/dist'] : ['.deploy-staging/dist']) {
    mkdirSync(join(root, dir, 'client'), { recursive: true });
    mkdirSync(join(root, dir, 'server'));
    writeFileSync(join(root, dir, 'server/entry.mjs'), dir);
    writeFileSync(join(root, dir, 'RELEASE'), dir === 'dist' ? 'old' : 'new');
  }
  return root;
}
const release = root => readFileSync(join(root, 'dist/RELEASE'), 'utf8');
const mocks = { check: async () => true, service() {}, telemetry() {} };

test('promoção só remove backup após PM2, health e smoke', async t => {
  const root = fixture(t);
  const steps = [];
  await activate(root, {
    service: ([cmd]) => steps.push(cmd),
    check: () => { steps.push(release(root)); return true; },
    telemetry: () => { assert.ok(existsSync(join(root, 'dist.old'))); steps.push('smoke'); },
  });
  assert.deepEqual(steps, ['old', 'restart', 'new', 'save', 'smoke']);
  assert.ok(!existsSync(join(root, 'dist.old')));
});
for (const failure of ['restart', 'health', 'rollback']) {
  test('recuperação e repetição após falha de ' + failure, async t => {
    const root = fixture(t);
    let healthCalls = 0;
    await assert.rejects(activate(root, { ...mocks,
      check: () => ++healthCalls === 1 || (release(root) === 'old' && failure !== 'rollback'),
      service: () => { if (failure === 'restart' && release(root) === 'new') throw Error(); },
    }), failure === 'rollback' ? /recuperação falharam/ : /restaurado/);
    assert.equal(release(root), 'old');
    const evidence = readdirSync(root).find(x => x.startsWith('deploy-failed-'));
    assert.equal(readFileSync(join(root, evidence, 'dist/RELEASE'), 'utf8'), 'new');
    await assert.rejects(activate(root, mocks), /Staging incompleto/);
    assert.equal(release(root), 'old');
  });
}
test('backup pendente bloqueia nova troca', async t => {
  const root = fixture(t);
  mkdirSync(join(root, 'dist.old'));
  await assert.rejects(activate(root, mocks), /preexistente/);
  assert.equal(release(root), 'old');
});
test('primeiro deploy que falha preserva o único dist', async t => {
  const root = fixture(t, false);
  await assert.rejects(activate(root, { ...mocks, check: () => false }), /sem backup/);
  assert.equal(release(root), 'new');
});
test('health exige HTTP 200 e db ok; esgota 60 s em 12 tentativas', async () => {
  let clock = 0, calls = 0;
  const ok = await healthy({ now: () => clock, delay: ms => { clock += ms; },
    request: async (url, options) => {
      assert.equal(url, 'http://127.0.0.1:4321/api/health?deep=1');
      assert.equal(options.redirect, 'error');
      calls++;
      return Response.json({ db: calls % 2 ? 'ok' : 'error' }, { status: calls % 2 ? 503 : 200 });
    },
  });
  assert.equal(ok, false); assert.equal(calls, 12); assert.equal(clock, 60000);
  assert.equal(await healthy({ request: async () => Response.json({ db: 'ok' }) }), true);
});
test('smoke usa segredo somente no header local e registra só ID válido ou aviso', async t => {
  const root = fixture(t);
  const secret = 'synthetic-fixture-value', eventId = 'a'.repeat(32);
  writeFileSync(join(root, '.env'), 'INTERNAL_API_SECRET=' + secret);
  const log = t.mock.method(console, 'log', () => {});
  const warn = t.mock.method(console, 'warn', () => {});
  for (const [status, id] of [[200, eventId], [503, secret], [200, secret]]) {
    await smoke(root, async (url, options) => {
      assert.equal(url, 'http://127.0.0.1:4321/api/internal/sentry-test');
      assert.equal(options.headers['X-Internal-Secret'], secret);
      assert.equal(options.redirect, 'error');
      return Response.json({ ok: true, eventId: id }, { status });
    });
  }
  assert.deepEqual(log.mock.calls.map(c => c.arguments), [[eventId]]);
  assert.equal(warn.mock.callCount(), 2);
  assert.ok(!JSON.stringify(warn.mock.calls.map(c => c.arguments)).includes(secret));
});
