import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { comando, executarFixture } from './ciclo-retencao-fixture';

function banco(t: TestContext) {
  const pasta = mkdtempSync(join(tmpdir(), 'dev-468-'));
  t.after(() => rmSync(pasta, { recursive: true, force: true }));
  const db = join(pasta, 'teste.sqlite');
  return (entrada: unknown, resolver: Parameters<typeof executarFixture>[2] = async () => ({ destination: 'ciclo' })) =>
    executarFixture(db, comando.parse(entrada), resolver);
}

const abrir = (sessao: string, mes: string, aceite = sessao + ':0') =>
  ({ sessao, mes, aceite, acao: 'abrir', visivel: true, consentido: true });

test('DEV-468: conexão nova por chamada, concorrência, reload e contas distintas', async t => {
  const executar = banco(t);
  assert.equal(await executar(abrir('a1', '2027-01')), null);
  for (const sessao of ['a1', 'a2', 'b1']) await executar({ acao: 'consentir', sessao });
  assert.equal(await executar(abrir('b1', '2027-02', 'a1:0')), null);
  for (const [sessoes, meses] of [
    [['a1', 'a2'], ['2027-01', '2027-02']],
    [['b1', 'b1'], ['2027-02', '2027-03']],
  ]) {
    for (const mes of meses) {
      const tentativas = await Promise.all([...sessoes, ...sessoes].map(s => executar(abrir(s, mes))));
      assert.equal(tentativas.filter(t => t?.novo).length, 1);
    }
    const retorno = await executar(abrir(sessoes[0], meses[1]));
    assert.deepEqual(retorno, { novo: false, registro: { primeira: meses[0], segunda: meses[1] } });
  }
});

test('DEV-468: revalida acesso e consentimento entre abertura e gravação', async t => {
  for (const acao of ['recusar', 'revogar', 'expirar']) {
    const executar = banco(t);
    const sessao = 'a1';
    await executar({ acao: 'consentir', sessao });
    const leitura = abrir(sessao, '2027-01');
    assert.equal(await executar(leitura, async () => {
      await executar({ acao, sessao });
      return { destination: 'ciclo' };
    }), null);
    assert.equal(await executar(leitura), null);
    await executar({ acao: 'restaurar', sessao });
    await executar({ acao: 'consentir', sessao });
    assert.equal(await executar(leitura), null);
    assert.equal((await executar(abrir(sessao, '2027-02', 'a1:2')))?.registro?.primeira, '2027-02');
  }
});

test('DEV-468: rejeita invisível, dados extras, sessão desconhecida e destino negado', async t => {
  const executar = banco(t);
  const base = abrir('a1', '2027-02');
  for (const dados of [{ visivel: false }, { consentido: false }, { sessao: 'outra' }, { nome: 'exemplo' }]) {
    assert.equal(comando.safeParse({ ...base, ...dados }).success, false);
  }
  await executar({ sessao: 'a1', acao: 'consentir' });
  assert.equal(await executar(base, async () => ({ destination: 'denied' })), null);
  await assert.rejects(executar(base, async () => { throw Error('falha da fonte'); }));
  assert.equal((await executar(abrir('a1', '2027-03')))?.registro?.primeira, '2027-03');
});

// Worktree opcional de #386 fixada pelo roteiro. Sem importar código de outra branch no app.
if (process.env.DEV468_ACCESS_FIXTURE) {
  test('DEV-468: resolveEntry de #386, fim exclusivo, titular trocado e direito revogado', async t => {
    const { resolveEntry } = await import(pathToFileURL(process.env.DEV468_ACCESS_FIXTURE!).href);
    const executar = banco(t);
    await executar({ sessao: 'a1', acao: 'consentir' });
    const leitura = abrir('a1', '2027-01');
    for (const [ownerId, status, now, ok] of [
      ['a', 'active', 2, false], ['b', 'active', 1, false],
      ['a', 'cancelled', 1, false], ['a', 'active', 1, true],
    ] as const) {
      const r = await executar(leitura, scope => resolveEntry(scope, async () => ({
        ownerId, grants: [{ product: 'ciclo', status, startsAt: 0, paidUntil: 2 }], legacy: [],
      }), { kind: 'link', target: 'ciclo' }, now, { enabled: true }));
      assert.equal(!!r?.novo, ok);
    }
  });
}
