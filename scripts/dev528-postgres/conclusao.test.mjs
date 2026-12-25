import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync, fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { initdb, pg_ctl } from '@embedded-postgres/linux-x64';
import { concluirEnsaio } from '../../src/backend/mapa/conclusao.ts';
import { lerConclusao, repositorioPostgres, ReservaPendente } from '../../src/backend/mapa/conclusao-postgres.ts';

const pedido = { tenant: 'a', titular: 'um', mapa: 'exemplo', versao: 1 };
const pacote = {
  metodo: 'fixture', referencia: '2026-12-20',
  trechos: ['expressao', 'tensao_vibracional', 'arcano', 'mes_pessoal'].map((tema, i) => ({
    tema, valor: [8, 4, 12, 9][i], revisao: 2, aprovado: true, texto: 'Trecho sintético.',
  })),
};

test('DEV-528 em PostgreSQL isolado', { timeout: 60000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'dev528-'));
  const data = join(dir, 'cluster');
  const config = user => ({ host: dir, port: 5432, database: 'postgres', user, ssl: false });
  const conectar = async user => {
    const cliente = new pg.Client(config(user));
    await cliente.connect();
    return cliente;
  };
  const parar = () => execFileSync(pg_ctl, ['-D', data, '-m', 'fast', '-w', 'stop']);
  const iniciar = () => execFileSync(pg_ctl, ['-D', data, '-l', join(dir, 'pg.log'),
    '-o', `-k ${dir} -c listen_addresses='' -c unix_socket_permissions=0700`, '-w', 'start']);
  let ativo = false;
  const clientes = [];
  t.after(async () => {
    for (const c of clientes) await c.end();
    if (ativo) parar();
    rmSync(dir, { recursive: true, force: true });
  });
  execFileSync(initdb, ['-D', data, '-U', 'preparador', '--auth-local=trust', '--auth-host=reject',
    '--no-locale', '-E', 'UTF8']);
  iniciar();
  ativo = true;
  const admin = await conectar('preparador');
  await admin.query(readFileSync(new URL('ensaio.sql', import.meta.url), 'utf8'));
  await admin.query(`
    CREATE ROLE autor LOGIN IN ROLE mapa_geracao;
    CREATE ROLE pdf LOGIN IN ROLE mapa_leitura;
    CREATE ROLE outro LOGIN IN ROLE mapa_geracao;
    CREATE ROLE externo LOGIN IN ROLE mapa_geracao;
    CREATE ROLE anonimo LOGIN;
    INSERT INTO mapa_ensaio.sessoes VALUES
      ('autor','a','um'), ('pdf','a','um'), ('outro','a','dois'), ('externo','b','um');
  `);
  await admin.query(`INSERT INTO mapa_ensaio.pacotes
    SELECT 'a','um','exemplo',i,$1 FROM generate_series(1,4) i`, [pacote]);
  await admin.end();

  let original;
  await t.test('dois processos, uma reserva e uma chamada', { timeout: 25000 }, async sub => {
    const filhos = [1, 2].map(() => fork(new URL('disputa.mjs', import.meta.url), [], {
      execArgv: ['--import', 'tsx'],
    }));
    sub.after(() => filhos.forEach(f => { if (f.exitCode === null) f.kill(); }));
    const saidas = filhos.map(f => once(f, 'exit'));
    const prontos = filhos.map(f => once(f, 'message'));
    filhos.forEach(f => f.send([config('autor'), pedido]));
    assert.deepEqual((await Promise.all(prontos)).map(([msg]) => msg), ['pronto', 'pronto']);
    const eventos = filhos.map(f => once(f, 'message').then(([msg]) => msg));
    filhos.forEach(f => f.send('iniciar'));
    const respostas = await Promise.all(eventos);
    assert.deepEqual([...respostas].sort(), ['chamou', 'pendente']);
    const vencedor = filhos[respostas.indexOf('chamou')];
    const entrega = once(vencedor, 'message');
    vencedor.send('concluir');
    [original] = await entrega;
    assert.equal(original.motivo, 'erro');
    assert.equal(original.origem, 'fallback');
    assert.deepEqual(await Promise.all(saidas), [[0, null], [0, null]]);
  });

  parar();
  ativo = false;
  iniciar();
  ativo = true;
  for (const login of ['autor', 'pdf', 'outro', 'externo', 'anonimo']) clientes.push(await conectar(login));
  const [autor, pdf, outro, externo, anonimo] = clientes;
  const repo = repositorioPostgres(autor);

  await t.test('reinício do PostgreSQL, reabertura e PDF sem geração', async () => {
    assert.deepEqual(await lerConclusao(pdf, pedido), original);
    assert.equal(await lerConclusao(pdf, { ...pedido, versao: 2 }), null);
    let chamadas = 0;
    assert.deepEqual(await concluirEnsaio(pedido, repo, async () => chamadas++, 100), original);
    assert.equal(chamadas, 0);
  });

  await t.test('RLS por tenant e titular e privilégios mínimos', async () => {
    for (const banco of [externo, outro]) {
      assert.equal(await lerConclusao(banco, pedido), null);
      let chamadas = 0;
      await assert.rejects(concluirEnsaio(pedido, repositorioPostgres(banco), async () => chamadas++, 100),
        /Mapa indisponível/);
      assert.equal(chamadas, 0);
      await assert.rejects(banco.query(`INSERT INTO mapa_ensaio.reservas (tenant,titular,mapa,versao)
        VALUES ('a','um','exemplo',2)`), { code: '42501' });
    }
    await assert.rejects(lerConclusao(anonimo, pedido), { code: '42501' });
    await assert.rejects(pdf.query('SELECT * FROM mapa_ensaio.pacotes'), { code: '42501' });
    await assert.rejects(pdf.query('DELETE FROM mapa_ensaio.retratos'), { code: '42501' });
    await assert.rejects(autor.query('UPDATE mapa_ensaio.retratos SET retrato = NULL'), { code: '42501' });
    await assert.rejects(autor.query('DELETE FROM mapa_ensaio.reservas'), { code: '42501' });
  });

  await t.test('timeout, falha tardia e tentativa de sobrescrita, versão anterior intacta', async () => {
    const novo = { ...pedido, versao: 2 };
    let falhar;
    const r = await concluirEnsaio(novo, repo, () => new Promise((_, rejeitar) => { falhar = rejeitar; }), 10);
    assert.equal(r.motivo, 'timeout');
    falhar(new Error('Tardia'));
    await assert.rejects(autor.query(`INSERT INTO mapa_ensaio.retratos (tenant,titular,mapa,versao,retrato)
      VALUES ('a','um','exemplo',2,$1)`, [{ ...original, versao: 2 }]), { code: '23505' });
    assert.deepEqual(await lerConclusao(pdf, novo), r);
    assert.deepEqual(await lerConclusao(pdf, pedido), original);
  });

  await t.test('resposta simulada aprovada ganha nova versão sem alterar o fallback', async () => {
    const p = { ...pedido, versao: 4 };
    const simulado = await concluirEnsaio(p, repo, async fatos => ({
      referencias: fatos.map(({ tema, valor }) => ({ tema, valor })),
      paragrafos: original.paragrafos,
    }), 100);
    assert.equal(simulado.origem, 'simulado');
    assert.equal(simulado.motivo, null);
    assert.deepEqual(await lerConclusao(pdf, p), simulado);
    assert.deepEqual(await lerConclusao(pdf, pedido), original);
    assert.deepEqual(simulado.pacote, pacote);
  });

  await t.test('falha real de gravação mantém reserva e impede nova chamada', async () => {
    const p = { ...pedido, versao: 3 };
    let chamadas = 0;
    await assert.rejects(repo.obterOuCriar(p, async () => {
      chamadas++;
      return { ...original, versao: 99 };
    }), { code: '23514' });
    assert.equal(await lerConclusao(pdf, p), null);
    await assert.rejects(concluirEnsaio(p, repo, async () => chamadas++, 100), ReservaPendente);
    assert.equal(chamadas, 1);
  });
});
