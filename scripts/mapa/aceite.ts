import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { exemplo } from './snapshot';
import { renderizar } from './documento';

const origem = 'http://127.0.0.1:4516';
const pasta = process.argv[2];
const extrair = (input: Buffer) => execFileSync('pdftotext', ['-layout', '-', '-'], { input, encoding: 'utf8' })
  .replace(/\s+/g, ' ').trim();

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' });
try {
  for (const width of [390, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const falhas: string[] = [];
    page.on('pageerror', () => falhas.push('erro de página'));
    page.on('console', () => falhas.push('console'));
    page.on('request', req => {
      if (![origem + '/', origem + '/leitor.js', origem + '/amostra.pdf'].includes(req.url()))
        falhas.push('URL inesperada');
    });
    const capturar = async (tela: string) => {
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
      if (pasta) await page.screenshot({ path: pasta + '/' + width + '-' + tela + '.png', fullPage: true });
    };
    await page.goto(origem);
    await capturar('numeros');
    await page.click('[data-view=pdf]');
    await page.click('#voltar');
    await page.reload();
    assert.ok(await page.locator('#inicio').isVisible());
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
    assert.deepEqual(await page.evaluate(() => indexedDB.databases()), []);
    for (const [i, c] of exemplo.capitulos.entries()) {
      const card = page.locator('.cards button').nth(i);
      assert.equal(await card.locator('strong').textContent(), String(c.numero));
      await card.click();
      const aberto = page.locator('#capitulo article:visible');
      assert.equal(await aberto.locator('h2').innerText(), c.titulo + ' · ' + c.numero);
      assert.equal(await aberto.locator('b').innerText(), c.resumo);
      if (c.leitura) assert.equal(await aberto.locator('p').innerText(), c.leitura);
      await page.click('[data-view=inicio]');
    }
    await page.click('[data-view=capitulo]');
    assert.ok(await page.isDisabled('#proximo'));
    await page.click('#anterior');
    await capturar('capitulo');
    await page.click('#proximo');
    await page.click('#capitulo [data-view=pdf]');
    await capturar('previa');
    assert.ok(await page.locator('.fluxo').evaluateAll(els => els.every(el => el.childElementCount
      && el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth)));
    const download = page.waitForEvent('download');
    await page.click('a[download]');
    const arquivo = await (await download).createReadStream();
    const partes: Buffer[] = [];
    for await (const parte of arquivo) partes.push(parte);
    const pdf = Buffer.concat(partes);
    if (pasta) writeFileSync(pasta + '/DEV-516-amostra.pdf', pdf);
    const texto = extrair(pdf);
    assert.match(texto, /1\. Confira .*2\. Use .*3\. Leia/);
    assert.match(texto, /Ana Clara Martins Nascimento: 14\/01\/1991/);
    assert.match(texto, /Versão 1 · Textos 2 · NM-1 · Motor fictício/);
    for (const c of exemplo.capitulos) {
      const rotulo = c.titulo + ' · ' + c.numero;
      assert.equal(texto.split(rotulo).length, 2);
      assert.ok(texto.includes(rotulo + ' ' + c.resumo));
      if (c.leitura) assert.ok(texto.includes(c.leitura));
    }
    for (const p of exemplo.conclusao.paragrafos) assert.ok(texto.includes(p));
    await page.evaluate(() => { window.print = () => { document.title = 'Imprimindo'; }; });
    await page.click('#print');
    assert.equal(await page.title(), 'Imprimindo');
    const impresso = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    assert.equal(extrair(impresso), texto);
    assert.equal(page.url(), origem + '/');
    assert.deepEqual(falhas, []);
    await page.close();
    console.log(width, 'OK');
  }
} finally {
  await browser.close();
}

// Força várias quebras sem fixar quantas páginas há no produto.
const capitulos = Array.from('ABCDEFGHIJKL', letra => ({
  ...exemplo.capitulos[0],
  titulo: 'Amostra ' + letra,
  leitura: 'Texto fictício para conferir uma sequência longa de blocos. '.repeat(5),
}));
const longo = await renderizar({ ...exemplo, capitulos });
const paginas = execFileSync('pdftotext', ['-layout', '-', '-'], { input: longo.pdf, encoding: 'utf8' })
  .split('\f').filter(p => p.trim());
assert.ok(paginas.length > 3);
assert.match(paginas.at(-1)!, /Amostra L · 7[\s\S]+Conclusão/);
for (const capitulo of capitulos) {
  const pagina = paginas.findIndex(p => p.includes(capitulo.titulo + ' · 7'));
  assert.ok(pagina > 1);
  assert.match(paginas[1], new RegExp(capitulo.titulo + '\\s+' + (pagina + 1) + '\\b'));
}
