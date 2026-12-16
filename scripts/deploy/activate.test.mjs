import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync, readlinkSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { activate, healthy, smoke } from './activate.mjs';

function writeDist(root, dir, name) {
  mkdirSync(join(root, dir, 'client'), { recursive: true });
  mkdirSync(join(root, dir, 'server'));
  writeFileSync(join(root, dir, 'server/entry.mjs'), dir);
  writeFileSync(join(root, dir, 'RELEASE'), name);
}

function fixture(t, previous = true) {
  const root = mkdtempSync(join(tmpdir(), 'dev428-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  if (previous) writeDist(root, 'dist', 'old');
  writeDist(root, '.deploy-staging/dist', 'new');
  return root;
}
const release = root => readFileSync(join(root, 'dist/RELEASE'), 'utf8');
const mocks = { check: async () => true, service() {}, telemetry() {} };
const missingProcess = () => Object.assign(new Error('restart falhou'), {
  status: 1, stderr: '[PM2][ERROR] Process or Namespace nome-magnetico not found',
});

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
test('dist anterior sem saúde permite ativar candidato saudável e libera o backup após save', async t => {
  const root = fixture(t);
  const steps = [];
  const warn = t.mock.method(console, 'warn', () => {});
  await activate(root, {
    ...mocks,
    check: () => { steps.push('health ' + release(root)); return release(root) === 'new'; },
    service: ([cmd]) => {
      assert.equal(readFileSync(join(root, 'dist.old/RELEASE'), 'utf8'), 'old');
      steps.push(cmd);
    },
  });
  assert.deepEqual(steps, ['health old', 'restart', 'health new', 'save']);
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(release(root), 'new');
  assert.ok(!existsSync(join(root, 'dist.old')));
});
test('candidato e anterior sem saúde preservam ambos sem salvar estado quebrado', async t => {
  const root = fixture(t);
  const steps = [];
  await assert.rejects(activate(root, {
    check: () => { steps.push('health ' + release(root)); return false; },
    service: ([cmd]) => steps.push(cmd + ' ' + release(root)),
    telemetry: () => steps.push('smoke'),
  }), /Ativação e recuperação falharam/);
  assert.deepEqual(steps, ['health old', 'restart new', 'health new', 'restart old', 'health old']);
  assert.equal(release(root), 'old');
  const evidence = readdirSync(root).find(x => x.startsWith('deploy-failed-'));
  assert.equal(readFileSync(join(root, evidence, 'dist/RELEASE'), 'utf8'), 'new');
});
test('artefato anterior incompleto é preservado e não é reiniciado em caso de falha', async t => {
  const root = fixture(t);
  rmSync(join(root, 'dist/server/entry.mjs'));
  const commands = [];
  await assert.rejects(activate(root, {
    ...mocks,
    check: () => false,
    service: ([cmd]) => commands.push(cmd),
  }), /sem backup íntegro; artefatos preservados/);
  assert.deepEqual(commands, ['restart']);
  assert.equal(release(root), 'new');
  assert.equal(readFileSync(join(root, 'dist.old/RELEASE'), 'utf8'), 'old');
});
test('backup pendente bloqueia nova troca sem alterar o conteúdo', async t => {
  const root = fixture(t);
  writeDist(root, 'dist.old', 'pending');
  await assert.rejects(activate(root, mocks), /preexistente/);
  assert.equal(release(root), 'old');
  assert.equal(readFileSync(join(root, 'dist.old/RELEASE'), 'utf8'), 'pending');
  assert.equal(readFileSync(join(root, '.deploy-staging/dist/RELEASE'), 'utf8'), 'new');
});
test('um link pendente no caminho do backup também bloqueia a troca', async t => {
  const root = fixture(t);
  symlinkSync('backup-pendente', join(root, 'dist.old'));
  await assert.rejects(activate(root, mocks), /preexistente/);
  assert.equal(readlinkSync(join(root, 'dist.old')), 'backup-pendente');
  assert.equal(release(root), 'old');
});
for (const rollback of [false, true]) {
  test('processo comprovadamente ausente usa start e persiste ' + (rollback ? 'o rollback' : 'o candidato'), async t => {
    const root = fixture(t);
    const target = rollback ? 'old' : 'new';
    const steps = [];
    const result = activate(root, {
      ...mocks,
      check: () => !rollback || release(root) === 'old',
      service: ([cmd, ...args]) => {
        if (cmd === 'restart' || cmd === 'start') assert.deepEqual(args, ['ecosystem.config.cjs', '--update-env']);
        steps.push(cmd + ' ' + release(root));
        if (cmd === 'restart' && release(root) === target) throw missingProcess();
        if (cmd === 'jlist') return JSON.stringify([{ name: 'outro-app' }]);
      },
    });
    if (rollback) await assert.rejects(result, /health profundo confirmado e estado do PM2 salvo/);
    else await result;
    assert.deepEqual(steps, [...(rollback ? ['restart new'] : []), ...['restart', 'jlist', 'start', 'save'].map(cmd => cmd + ' ' + target)]);
    assert.equal(release(root), target);
    assert.ok(!existsSync(join(root, 'dist.old')));
  });
}
for (const [label, restartError, listing] of [
  ['erro real mesmo com saída indicando ausência', { status: 1, stderr: missingProcess().stderr + '\nconfig inválida' }],
  ['timeout', { signal: 'SIGKILL', stderr: missingProcess().stderr }],
  ['processo ainda presente', missingProcess(), '[{"name":"nome-magnetico"}]'],
  ['listagem inválida', missingProcess(), '{"erro":true}'],
]) {
  test('sem fallback com ' + label, async t => {
    const root = fixture(t);
    const commands = [];
    await assert.rejects(activate(root, {
      ...mocks,
      service: ([cmd]) => {
        commands.push(cmd + ' ' + release(root));
        if (cmd === 'restart' && release(root) === 'new') throw restartError;
        if (cmd === 'jlist') return listing;
      },
    }), /dist anterior restaurado/);
    assert.deepEqual(commands, ['restart new', ...(listing ? ['jlist new'] : []), 'restart old', 'save old']);
    assert.equal(release(root), 'old');
  });
}
test('primeiro deploy que falha preserva o único dist', async t => {
  const root = fixture(t, false);
  await assert.rejects(activate(root, { ...mocks, check: () => false }), /sem backup/);
  assert.equal(release(root), 'new');
});
test('falha apenas no primeiro save restaura, verifica e salva a versão anterior; nova troca funciona', async t => {
  const root = fixture(t);
  const steps = [];
  let saves = 0;
  await assert.rejects(activate(root, {
    check: () => { steps.push('health ' + release(root)); return true; },
    service: ([cmd]) => {
      steps.push(cmd + ' ' + release(root));
      if (cmd === 'save' && ++saves === 1) {
        assert.equal(readFileSync(join(root, 'dist.old/RELEASE'), 'utf8'), 'old');
        throw new Error('save do candidato falhou');
      }
    },
    telemetry: () => steps.push('smoke'),
  }), /health profundo confirmado e estado do PM2 salvo/);
  assert.deepEqual(steps, ['health old', 'restart new', 'health new', 'save new', 'restart old', 'health old', 'save old']);
  const evidence = readdirSync(root).find(x => x.startsWith('deploy-failed-'));
  assert.equal(readFileSync(join(root, evidence, 'dist/RELEASE'), 'utf8'), 'new');
  assert.equal(release(root), 'old');
  assert.ok(!existsSync(join(root, 'dist.old')));

  writeDist(root, '.deploy-staging/dist', 'retry');
  await activate(root, mocks);
  assert.equal(release(root), 'retry');
  assert.ok(!existsSync(join(root, 'dist.old')));
  assert.equal(readFileSync(join(root, evidence, 'dist/RELEASE'), 'utf8'), 'new');
});
test('falha no save da versão restaurada informa health confirmado e persistência pendente', async t => {
  const root = fixture(t);
  const saves = [];
  const checked = [];
  const error = t.mock.method(console, 'error', () => {});
  await assert.rejects(activate(root, {
    check: () => { checked.push(release(root)); return true; },
    service: ([cmd]) => {
      if (cmd === 'save') {
        saves.push(release(root));
        throw new Error('save falhou');
      }
    },
    telemetry: mocks.telemetry,
  }), /dist anterior restaurado e health profundo confirmado, mas pm2 save falhou na recuperação/);
  assert.deepEqual(checked, ['old', 'new', 'old']);
  assert.deepEqual(saves, ['new', 'old']);
  assert.equal(release(root), 'old');
  const evidence = readdirSync(root).find(x => x.startsWith('deploy-failed-'));
  assert.equal(readFileSync(join(root, evidence, 'dist/RELEASE'), 'utf8'), 'new');
  assert.ok(error.mock.calls.some(({ arguments: args }) => args.includes('persistência do PM2 para o candidato')));
});
test('falha no primeiro save sem versão anterior mantém o único dist e não executa smoke', async t => {
  const root = fixture(t, false);
  const steps = [];
  await assert.rejects(activate(root, {
    check: () => { steps.push('health'); return true; },
    service: ([cmd]) => {
      steps.push(cmd);
      if (cmd === 'save') throw new Error('save falhou');
    },
    telemetry: () => steps.push('smoke'),
  }), /Ativação falhou sem backup íntegro; artefatos preservados/);
  assert.deepEqual(steps, ['start', 'health', 'save']);
  assert.equal(release(root), 'new');
  assert.ok(!existsSync(join(root, 'dist.old')));
});
test('Sentry indisponível mantém ativação saudável persistida', async t => {
  const root = fixture(t);
  writeFileSync(join(root, '.env'), 'INTERNAL_API_SECRET=synthetic-fixture-value');
  const warn = t.mock.method(console, 'warn', () => {});
  const saved = [];
  await activate(root, {
    ...mocks,
    service: ([cmd]) => { if (cmd === 'save') saved.push(release(root)); },
    telemetry: dir => smoke(dir, async () => Response.json({ ok: false }, { status: 503 })),
  });
  assert.deepEqual(saved, ['new']);
  assert.equal(release(root), 'new');
  assert.equal(warn.mock.callCount(), 1);
  assert.ok(!existsSync(join(root, 'dist.old')));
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
