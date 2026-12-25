import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { lerConclusao } from '../../src/backend/mapa/conclusao-postgres.ts';
import { cluster, confirmar } from './biblioteca.mjs';
import { exigirEnsaio, servidor } from './servidor.mjs';

exigirEnsaio();
for (const cenario of ['curto', 'timeout', 'longo664', 'longo665']) {
  test('Mapa integrado • ' + cenario, { timeout: 180000 }, t => exercitar(t, cenario));
}

async function exercitar(t, cenario) {
  const db = await cluster(t);
  const sessoes = new Map();
  const perfil = nome => ({ ownerId: 'um', confirmed: true, inUse: 'Nome fora do Mapa',
    saved: { birth_name: nome, birth_date: '1990-10-15' } });
  const estado = { cenario, chamadas: 0, consultas: 0, geracoes: 0, revisao: 1, perfil: perfil('Cauê Lima') };
  const origem = await servidor(t, db, sessoes, estado);
  const grant = v => ({ product: 'mapa', edition: 'exemplo-' + v, status: 'active', startsAt: 0 });
  const titular = { scope: { sessionUserId: 'um', ownerId: 'um' }, grants: [grant(1)],
    leitura: new Set([1]), geracao: 1, legacy: [] };
  const entrar = dados => {
    const cookie = 'lab=' + randomUUID();
    sessoes.set(cookie, dados);
    return cookie;
  };
  const cookie = entrar(titular);
  const terceiro = entrar({ ...titular, scope: { sessionUserId: 'dois', ownerId: 'um' } });
  const pedir = (cookie, rota, method = 'GET', body) => fetch(origem + rota, {
    method, headers: { cookie, origin: origem }, body, redirect: 'manual',
  });
  const quantidade = async () => (await db.leitor.query('SELECT versao FROM mapa_ensaio.biblioteca ORDER BY versao'))
    .rows.map(r => Number(r.versao));
  const pedido = { tenant: 'demo', titular: 'um', mapa: 'exemplo', versao: 1 };
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.context().addCookies([{ name: 'lab', value: cookie.slice(4), url: origem, httpOnly: true, sameSite: 'Strict' }]);
  const desvios = [];
  page.on('request', req => {
    if (!req.url().startsWith(origem + '/') || !/^\/(|preparar|abandonar|confirmar|leitor\.js|(edicao|pdf)\/[12])$/.test(req.url().slice(origem.length)))
      desvios.push('URL');
  });
  page.on('console', () => desvios.push('console'));
  page.on('pageerror', () => desvios.push('script'));
  const clicar = nome => page.getByRole('button', { name: nome, exact: true }).click({ timeout: 15000 });
  const conferir = async (versao, numero) => {
    await clicar('Preparar versão ' + versao);
    assert.equal(await page.locator('.cards').count(), 1);
    await page.locator('[data-index="1"]').click();
    assert.equal(await page.locator('article:visible h2').innerText(), 'Expressão · ' + numero);
    await clicar('Prévia A4');
    assert.ok(await page.locator('#folhas').isVisible());
    assert.equal(await page.locator('a[download]').count(), 0);
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  };
  const baixar = async () => {
    await clicar('Imprimir');
    const evento = page.waitForEvent('download');
    await page.click('a[download]');
    const partes = [];
    for await (const parte of await (await evento).createReadStream()) partes.push(parte);
    return Buffer.concat(partes);
  };
  const texto = input => execFileSync('pdftotext', ['-layout', '-', '-'], { input, encoding: 'utf8' })
    .replace(/\s+/g, ' ');
  const lerParagrafos = () => page.locator('#folhas article').filter({ has: page.locator('h2', { hasText: /^Conclusão$/ }) })
    .locator('p').allTextContents();
  const verificarLeitor = async (esperado, versao) => {
    assert.deepEqual(await lerParagrafos(), esperado);
    const folhas = page.locator('.miolo');
    assert.ok(await folhas.evaluateAll((els, v) => els.every(el => {
      const area = el.querySelector('.fluxo');
      return area.scrollHeight <= area.clientHeight && area.scrollWidth <= area.clientWidth
        && el.querySelector('footer').textContent.includes('Versão ' + v + ' ·');
    }), versao));
  };
  const verificarTexto = (bytes, paragrafos, versao) => {
    const conteudo = texto(bytes);
    assert.ok(conteudo.includes('Versão ' + versao + ' ·'));
    assert.ok(conteudo.includes(paragrafos.join(' ')), 'conclusão integral e na ordem do retrato');
    for (const p of paragrafos) assert.equal(conteudo.split(p).length, 2);
  };
  let pdf;
  let previa;
  await t.test('anônimo e outro titular bloqueados antes da fonte', async () => {
    for (const c of ['', terceiro]) {
      assert.equal((await pedir(c, '/preparar', 'POST')).status, 403);
      assert.equal((await pedir(c, '/pdf/1')).status, 403);
    }
    assert.equal(estado.consultas, 0);
    assert.equal(estado.geracoes, 0);
  });
  await t.test('descartar prévia não entrega, não reserva e não cria retrato', async () => {
    await page.goto(origem);
    await conferir(1, 22);
    assert.equal((await pedir(cookie, '/pdf/1')).status, 403);
    assert.equal((await pedir(cookie, '/amostra.pdf')).status, 403);
    assert.equal((await pedir(cookie, '/edicao/1')).status, 403);
    assert.equal((await pedir(cookie, '/confirmar', 'POST', 'chave=invalida')).status, 403);
    await clicar('Descartar prévia');
    await page.reload();
    assert.deepEqual(await quantidade(), []);
    assert.equal(await lerConclusao(db.leitor, pedido), null);
    assert.equal((await db.escritor.query('SELECT 1 FROM mapa_ensaio.reservas')).rowCount, 0);
    assert.equal((await pedir(cookie, '/confirmar', 'POST')).status, 403);
  });
  await t.test('revalida, confirma uma vez, preserva snapshot e A4', async () => {
    await conferir(1, 22);
    previa = await lerParagrafos();
    assert.equal(previa.length, 4);
    if (cenario.startsWith('longo')) assert.equal(previa[2].length, Number(cenario.slice(5)));
    await verificarLeitor(previa, 1);
    const chave = await page.locator('input[name=chave]').inputValue();
    titular.geracao = null;
    assert.equal((await pedir(cookie, '/confirmar', 'POST', 'chave=' + chave)).status, 403);
    titular.geracao = 1;
    await clicar('Confirmar versão');
    pdf = await baixar();
    assert.match(texto(pdf), /Expressão · 22/);
    assert.match(texto(pdf), /Motivação · 3/);
    assert.doesNotMatch(texto(pdf), /Nome fora do Mapa/);
    assert.match(execFileSync('pdfinfo', ['-'], { input: pdf, encoding: 'utf8' }), /\(A4\)/);
    assert.deepEqual(await quantidade(), [1]);
    assert.equal((await pedir(cookie, '/confirmar', 'POST', 'chave=' + chave)).status, 403);
    const retrato = await lerConclusao(db.leitor, pedido);
    assert.equal(retrato.pacote.metodo, 'curso-letra-v1-candidato');
    assert.equal(retrato.origem, cenario === 'timeout' ? 'fallback' : 'simulado');
    assert.equal(retrato.motivo, cenario === 'timeout' ? 'timeout' : null);
    assert.deepEqual(previa, retrato.paragrafos);
    await verificarLeitor(previa, 1);
    verificarTexto(pdf, previa, 1);
    assert.equal(estado.chamadas, 2);
    assert.ok(retrato.paragrafos.every(p => texto(pdf).includes(p)));
    const salvo = (await db.leitor.query('SELECT snapshot, pdf FROM mapa_ensaio.biblioteca')).rows[0];
    assert.ok(salvo.pdf.equals(pdf));
    assert.deepEqual(Object.keys(salvo.snapshot.conclusao).sort(), ['origem', 'paragrafos', 'versao']);
    assert.equal(salvo.snapshot.conclusao.origem, retrato.origem);
    assert.equal(salvo.snapshot.referencia, retrato.pacote.referencia);
    assert.equal(salvo.snapshot.versao, retrato.versao);
    assert.deepEqual(salvo.snapshot.conclusao.paragrafos, retrato.paragrafos);
    assert.equal(await lerConclusao(db.terceiro, pedido), null);
    assert.equal((await db.terceiro.query('SELECT * FROM mapa_ensaio.biblioteca')).rowCount, 0);
    await assert.rejects(db.escritor.query('UPDATE mapa_ensaio.biblioteca SET versao=3'), { code: '42501' });
    if (cenario === 'curto' && process.env.NM_EVIDENCIAS) {
      writeFileSync(process.env.NM_EVIDENCIAS + '/integrado-v1.pdf', pdf);
      await page.screenshot({ path: process.env.NM_EVIDENCIAS + '/integrado-mobile.png', fullPage: true });
    }
  });
  await t.test('falha ao gravar o PDF desfaz pacote, reserva e retrato', async () => {
    const retrato = await lerConclusao(db.leitor, pedido);
    const tentativa = { ...pedido, versao: 2 };
    await assert.rejects(confirmar(db.escritor, {
      pedido: tentativa, retrato: { ...retrato, versao: 2 },
      snapshot: { versao: 2 }, html: 'fixture', pdf: null,
    }), { code: '23502' });
    assert.deepEqual(await quantidade(), [1]);
    assert.equal(await lerConclusao(db.leitor, tentativa), null);
    for (const tabela of ['pacotes', 'reservas']) {
      assert.equal((await db.escritor.query('SELECT 1 FROM mapa_ensaio.' + tabela + ' WHERE versao=2')).rowCount, 0);
    }
  });
  await t.test('sem direito, outra edição, revogado, vencido, legado e gate indefinido', async () => {
    const cenarios = [
      { grants: [] }, { grants: [grant(2)] }, { grants: [{ ...grant(1), status: 'cancelled' }] },
      { grants: [{ product: 'ciclo', startsAt: 0, paidUntil: 1, status: 'active' }] },
      { grants: [], legacy: [{ id: 'v1', history: true, pdf: true }] }, { leitura: undefined },
    ];
    for (const c of [terceiro, ...cenarios.map(d => entrar({ ...titular, ...d }))]) {
      for (const rota of ['/pdf/1', '/edicao/1']) assert.equal((await pedir(c, rota)).status, 403);
      assert.equal((await pedir(c, '/preparar', 'POST')).status, 403);
    }
    const retomada = entrar({ ...titular, geracao: undefined });
    assert.ok(Buffer.from(await (await pedir(retomada, '/pdf/1')).arrayBuffer()).equals(pdf));
    assert.equal((await pedir(retomada, '/preparar', 'POST')).status, 403);
    assert.equal(estado.geracoes, 2);
  });
  await t.test('correção não regenera, leitura permanente e versão nova explícita', async () => {
    estado.perfil = perfil('Antônio Araújo');
    estado.revisao = 2;
    titular.geracao = null;
    titular.grants.push(grant(2), { product: 'harmonizacao', startsAt: 0, status: 'active' });
    titular.leitura.add(2);
    assert.equal((await pedir(cookie, '/preparar', 'POST')).status, 403);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(origem);
    await page.getByText('Versão 1').click();
    const reaberto = await baixar();
    assert.ok(pdf.equals(reaberto));
    await verificarLeitor(previa, 1);
    verificarTexto(reaberto, previa, 1);
    assert.equal(estado.chamadas, 2);
    assert.equal(estado.geracoes, 2);
    titular.geracao = 2;
    await page.goto(origem);
    assert.deepEqual(await quantidade(), [1]);
    await conferir(2, 3);
    const segunda = await lerParagrafos();
    await verificarLeitor(segunda, 2);
    await clicar('Confirmar versão');
    const novo = await baixar();
    verificarTexto(novo, segunda, 2);
    assert.match(texto(novo), /Expressão · 3/);
    assert.match(texto(novo), /Versão 2/);
    assert.ok(!novo.equals(pdf));
    assert.deepEqual(await quantidade(), [1, 2]);
    assert.equal((await pedir(cookie, '/preparar', 'POST')).status, 303);
    assert.ok(pdf.equals(Buffer.from(await (await pedir(cookie, '/pdf/1')).arrayBuffer())));
    assert.equal(estado.geracoes, 3);
    assert.equal(estado.chamadas, 3);
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
    assert.deepEqual(await page.evaluate(() => indexedDB.databases()), []);
    assert.deepEqual(desvios, []);
    if (cenario === 'curto' && process.env.NM_EVIDENCIAS) {
      writeFileSync(process.env.NM_EVIDENCIAS + '/integrado-v2.pdf', novo);
      await page.screenshot({ path: process.env.NM_EVIDENCIAS + '/integrado-desktop.png', fullPage: true });
    }
  });
}
