// Ensaio descartável: abre um Postgres próprio somente em loopback, com senha descartável e sem DSN.
import assert from 'node:assert/strict';
import { execFile as execFileCb } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';

const execFile = promisify(execFileCb);
const binaries = process.argv[2];
assert(binaries && isAbsolute(binaries), 'Informe o diretório absoluto dos binários locais do PostgreSQL.');
assert.notEqual(process.getuid?.(), 0, 'Execute sem privilégios de root.');
const run = await mkdtemp(join(tmpdir(), 'dev453-race-'));
const data = join(run, 'data');
const scope = '00000000-0000-4000-8000-000000000001';
const clients = [];
let running = false;
let locked = 0;
const delay = ms => new Promise(r => setTimeout(r,ms));
const command = (bin, args) => execFile(join(binaries, bin), args, { timeout: 20000 });
const key = fixture => createHash('sha256').update(fixture).digest('hex');
const sql = 'select nm_dev453_fixture.record($1,$2,$3,$4,$5,$6)';

try {
  const password = randomBytes(32).toString('hex');
  const pwFile = join(run,'pw');
  await writeFile(pwFile, password+'\n', { mode:0o600, flag:'wx' });
  await command('initdb', ['-D',data,'-U','dev453','--auth-local=reject','--auth-host=scram-sha-256','--pwfile='+pwFile,'--encoding=UTF8','--no-locale']);
  await rm(pwFile);
  const port = await new Promise((resolve,reject) => {
    const srv=createServer();
    srv.once('error',reject);
    srv.listen(0,'127.0.0.1',()=>{
      const port=srv.address().port;
      srv.close(error=>error?reject(error):resolve(port));
    });
  });
  await appendFile(join(data,'postgresql.conf'), `\nlisten_addresses = '127.0.0.1'\nunix_socket_directories = ''\nport = ${port}\n`);
  try {
    await command('pg_ctl', ['-D',data,'-l',join(run,'pg.log'),'-w','start']);
  } catch (error) {
    console.error((await readFile(join(run,'pg.log'),'utf8').catch(()=>'' )).slice(-3000));
    throw error;
  }
  running = true;
  async function client(name) {
    const c = new pg.Client({ host:'127.0.0.1',port,user:'dev453',password,database:'postgres',
      application_name:name,connectionTimeoutMillis:3000,statement_timeout:10000,ssl:false });
    await c.connect();
    clients.push(c);
    return c;
  }
  const [reader,a,b] = await Promise.all([client('observar'),client('worker_a'),client('worker_b')]);
  await reader.query(await readFile(new URL('./ledger.sql', import.meta.url), 'utf8'));

  const write = (c, f, kind) => c.query(sql, [
    'ses',scope,key(f),kind,kind==='accepted'?'2026-12-13T18:00:00Z':'2026-12-13T18:00:03Z',
    kind==='accepted'?'payment.confirmed':null,
  ]);
  const read = async (f) => (await reader.query(`
    select s.outcome,
      (select count(*)::int from nm_dev453_fixture.fact f where f.message_id=s.id) as facts,
      (select count(*)::int from nm_dev453_fixture.alert_intent a where a.message_id=s.id) as alerts
    from nm_dev453_fixture.status s where s.message_key=$1
  `,[key(f)])).rows[0];

  async function race(f, first, second, stop, expected) {
    await a.query('begin isolation level read committed');
    await b.query('begin isolation level read committed');
    let pending;
    try {
      await write(a,f,first);
      pending = write(b,f,second).then(() => ({ ok:true }), err => ({ err }));
      const until = Date.now()+4000;
      let lockSeen = false;
      while(Date.now()<until) {
        const {rows} = await reader.query(`
          select wait_event_type from pg_stat_activity where application_name='worker_b'
        `);
        if (rows[0]?.wait_event_type === 'Lock') {lockSeen=true;break;}
        await delay(30);
      }
      assert(lockSeen, 'B deve aguardar o lock de A em outra conexão.');
      locked++;
      await a.query(stop);
      const result = await pending;
      if (result.err) throw result.err;
      await b.query('commit');
      assert.deepEqual(await read(f),expected);
    } finally {
      await a.query('rollback').catch(()=>{});
      await pending;
      await b.query('rollback').catch(()=>{});
    }
  }
  const failed = {outcome:'failed',facts:1,alerts:1};
  const claim = async c => (await c.query('select nm_dev453_fixture.claim_alert() as id')).rows;
  await race('evento-primeiro','hard_bounce','accepted','commit',failed);
  await a.query('begin');
  const reserved = await claim(a);
  assert.equal(reserved.length, 1);
  assert.deepEqual(await claim(b), []);
  await a.query('rollback');
  assert.deepEqual(await claim(b), reserved);
  assert.deepEqual(await claim(a), []);
  await a.query('begin');
  await write(a, 'sem-commit', 'accepted');
  await write(a, 'sem-commit', 'blocked');
  assert.deepEqual(await claim(b), []);
  await a.query('rollback');
  await race('recibo-primeiro','accepted','hard_bounce','commit',failed);
  await write(reader,'replay-paralelo','accepted');
  await race('replay-paralelo','hard_bounce','hard_bounce','commit',failed);
  await race('rollback-do-evento','hard_bounce','accepted','rollback',
    {outcome:'awaiting_provider',facts:0,alerts:0});
  const { rows } = await reader.query('select count(*)::int as intents from nm_dev453_fixture.alert_intent');
  assert.deepEqual(rows,[{intents:3}]);
  console.log(JSON.stringify({ blocked_races:locked, intents:rows[0].intents, external_sends:0 }));
} finally {
  await Promise.allSettled(clients.map(c=>c.end()));
  if(running) await command('pg_ctl',['-D',data,'-m','fast','-w','stop']);
  await rm(run,{recursive:true,force:true});
}
