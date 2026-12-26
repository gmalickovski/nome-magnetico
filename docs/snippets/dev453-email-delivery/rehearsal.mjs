// Execução exclusivamente local. Nunca aceita DSN ou nome de banco externo.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { acceptedReceipt, normalizeProviderObservation } from './provider-observation.mjs';

const dir = await mkdtemp(join(tmpdir(), 'nm-dev453-'));
let db;
const scopeA = '00000000-0000-4000-8000-000000000001';
const scopeB = '00000000-0000-4000-8000-000000000002';
const key = (fixture) => createHash('sha256').update(fixture).digest('hex');
const at = (sec) => '2026-12-13T18:00:' + String(sec).padStart(2, '0') + 'Z';
const purchase = 'payment.confirmed';
const lifecycle = 'access.lifecycle';
const record = (provider, scope, fixture, kind, seconds, notice = null) =>
  db.query('select nm_dev453_fixture.record($1,$2,$3,$4,$5,$6)',
    [provider, scope, key(fixture), kind, at(seconds), notice]);
const claim = async () => (await db.query('select * from nm_dev453_fixture.claim_alert()')).rows;
const milestones = async (provider, scope, fixture, storedKey = key(fixture)) => {
  const result = await db.query(`
    select s.outcome, s.notification,
           exists (select 1 from nm_dev453_fixture.alert_intent a where a.message_id = s.id) as alert,
           (select count(*)::int from nm_dev453_fixture.fact f where f.message_id = s.id) as facts
    from nm_dev453_fixture.status s
    where s.provider=$1 and s.account_scope=$2 and s.message_key=$3
  `, [provider, scope, storedKey]);
  return result.rows[0];
};
const status = (outcome, notification, alert, facts) => ({ outcome, notification, alert, facts });

try {
  db = new PGlite(dir);
  await db.exec(await readFile(new URL('./ledger.sql', import.meta.url), 'utf8'));
  await record('ses', scopeA, 'compra-A', 'accepted', 0, purchase);
  assert.deepEqual(await claim(), []);
  assert.deepEqual(await milestones('ses', scopeA, 'compra-A'), status('awaiting_provider', purchase, false, 0));
  await record('ses', scopeA, 'compra-A', 'delivered', 1);
  assert.deepEqual(await milestones('ses', scopeA, 'compra-A'), status('delivered', purchase, false, 1));
  await record('ses', scopeA, 'compra-A', 'hard_bounce', 3);
  assert.equal((await claim()).length, 1);
  assert.deepEqual(await milestones('ses', scopeA, 'compra-A'), status('failed', purchase, true, 2));

  await record('ses', scopeB, 'compra-A', 'accepted', 0, purchase);
  await record('brevo', scopeA, 'compra-A', 'accepted', 0, lifecycle);
  await record('brevo', scopeA, 'compra-A', 'deferred', 1);
  assert.deepEqual(await milestones('ses', scopeB, 'compra-A'), status('awaiting_provider', purchase, false, 0));
  assert.deepEqual(await milestones('brevo', scopeA, 'compra-A'), status('deferred', lifecycle, false, 1));

  await record('ses', scopeA, 'compra-B', 'blocked', 5);
  assert.deepEqual(await claim(), []);
  assert.deepEqual(await milestones('ses', scopeA, 'compra-B'), status('unknown', null, false, 1));
  await assert.rejects(record('ses', scopeA, 'recibo-invalido', 'delivered', 1, purchase), { code: '22023' });
  await assert.rejects(record('ses', scopeA, 'recibo-invalido', 'provider-invented', 1), { code: '23514' });
  assert.equal(await milestones('ses', scopeA, 'recibo-invalido'), undefined);
  await assert.rejects(record('ses', scopeA, 'compra-A', 'accepted', 0, lifecycle), { code: '22023' });

  // Reabra o mesmo banco para que os replays não dependam do estado do processo/worker.
  await db.close();
  db = new PGlite(dir);
  await record('ses', scopeA, 'compra-A', 'hard_bounce', 3);
  assert.deepEqual(await claim(), []);
  await record('ses', scopeA, 'compra-A', 'delivered', 1);
  await record('ses', scopeA, 'compra-A', 'delivered', 2);
  await record('ses', scopeA, 'compra-A', 'accepted', 0, purchase);
  assert.deepEqual(await milestones('ses', scopeA, 'compra-A'), status('failed', purchase, true, 3));

  await record('ses', scopeA, 'compra-B', 'accepted', 0, purchase);
  assert.equal((await claim()).length, 1);
  await record('ses', scopeA, 'compra-B', 'delivered', 1);
  await record('ses', scopeA, 'compra-B', 'blocked', 5);
  assert.deepEqual(await milestones('ses', scopeA, 'compra-B'), status('failed', purchase, true, 2));

  await record('brevo', scopeA, 'compra-A', 'delivered', 2);
  assert.deepEqual(await milestones('brevo', scopeA, 'compra-A'), status('delivered', lifecycle, false, 2));

  // Se a transação externa falhar, nem fato nem alerta ficam persistidos.
  await db.exec('begin');
  await record('ses', scopeB, 'compra-A', 'hard_bounce', 3);
  assert.deepEqual(await milestones('ses', scopeB, 'compra-A'), status('failed', purchase, true, 1));
  await db.exec('rollback');
  assert.deepEqual(await claim(), []);
  assert.deepEqual(await milestones('ses', scopeB, 'compra-A'), status('awaiting_provider', purchase, false, 0));

  const config = { provider:'ses', scope:scopeA, secret:Buffer.alloc(32,17) };
  const insert = ({provider,scope,key,kind,at,notification}) =>
    db.query('select nm_dev453_fixture.record($1,$2,$3,$4,$5,$6)', [provider,scope,key,kind,at,notification??null]);
  for (const [prefix,bounceType,outcome] of [
    ['010201aabbccddee','Transient','soft_failed'],
    ['010201aabbccdddd','Undetermined','unknown_failure'],
  ]) {
    const id=prefix+'-11111111-2222-4333-8444-555555555555-000000';
    const bounce=normalizeProviderObservation(config,{
      eventType:'Bounce',mail:{messageId:id,destination:['ficticio@example.test']},
      bounce:{bounceType,timestamp:at(3)},
    });
    const accepted=acceptedReceipt(config,{smtpResponse:'250 Ok '+id,recipientCount:1,notification:purchase,at:at(0)});
    assert.equal(bounce.key,accepted.key);
    await insert(bounce);
    assert.deepEqual(await milestones('ses',scopeA,null,bounce.key),status('unknown',null,false,1));
    await insert(accepted);
    assert.deepEqual(await milestones('ses',scopeA,null,bounce.key),status(outcome,purchase,false,1));
  }

  await db.exec('create role dev453_without_grants; set role dev453_without_grants');
  await assert.rejects(record('ses', scopeA, 'anon', 'hard_bounce', 1), { code: '42501' });
  await assert.rejects(db.query('select * from nm_dev453_fixture.status'), { code: '42501' });
  await assert.rejects(claim(), { code: '42501' });
  await db.exec('reset role');

  assert.deepEqual(await claim(), []);
  const { rows } = await db.query(`
    select (select count(*)::int from nm_dev453_fixture.alert_intent) as alertas,
           (select count(*)::int from nm_dev453_fixture.message) as mensagens,
           (select count(*)::int from nm_dev453_fixture.fact) as fatos
  `);
  assert.deepEqual(rows, [{ alertas: 2, mensagens: 6, fatos: 9 }]);
  console.log('OK: recibo, entrega, bounce tardio, replay após reabertura, ordem invertida, isolamento, rollback e permissões.');
  console.log(JSON.stringify(rows[0]));
} finally {
  if (db && !db.closed) await db.close();
  await rm(dir, { recursive: true, force: true });
}
