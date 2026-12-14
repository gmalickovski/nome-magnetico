// Run on an empty, disposable local database with pg 8.
const { Pool } = require('pg');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
assert(process.env.PGHOST?.startsWith('/'));
assert.equal(process.env.PGDATABASE, 'dev476_notices');
const pool = new Pool();
const query = (sql, args) => pool.query(sql, args);
async function episode() {
  const id = randomUUID();
  await query(
    "INSERT INTO subscriptions(id,payment_provider,stripe_payment_intent_id) VALUES($1,'stripe',$2)",
    [id, id],
  );
  await query("SELECT apply_refund_observation($1,$2,$3,0,'full','{r}','{}')", [
    id,
    id,
    'ch' + id,
  ]);
  return id;
}
const fail = (id, revision = 1, db = pool) =>
  db.query("SELECT apply_refund_observation($1,$2,$3,$4,'failed','{}','{r}')", [
    id,
    id,
    'ch' + id,
    revision,
  ]);
async function check(id, confirmation, correction) {
  const result = await query(
    'SELECT confirmation,correction FROM refund_status_notice WHERE contract_id=$1',
    [id],
  );
  assert.deepEqual(result.rows, [{ confirmation, correction }]);
}
const drain = async () =>
  Number((await query('SELECT dev476_local_sink.drain() AS n')).rows[0].n);
const report = (id, status, db = pool) =>
  db.query(
    'UPDATE refund_status_notice SET confirmation=$2 WHERE contract_id=$1',
    [id, status],
  );
async function setup() {
  for (const role of ['anon', 'authenticated', 'service_role']) {
    if (
      !(await query('SELECT FROM pg_roles WHERE rolname=$1', [role])).rowCount
    )
      await query('CREATE ROLE ' + role);
  }
  await query(`CREATE TABLE subscriptions(id uuid PRIMARY KEY,payment_provider text,
    stripe_payment_intent_id text,refunded_at timestamptz,ends_at timestamptz,
    starts_at timestamptz,user_id uuid,product_type text,renewed_from uuid)`);
  for (const file of ['../../../supabase/migrations/20261214145129_dev476_refund_reconciliation_notices.sql', 'local-notice-sink.sql'])
    await query(fs.readFileSync(path.join(__dirname, file), 'utf8'));
}
async function run() {
  await setup();
  const early = await episode();
  await fail(early);
  await fail(early, 2);
  await check(early, 'suppressed', 'suppressed');
  assert.equal(await drain(), 0);

  const late = await episode();
  assert.equal(await drain(), 1);
  await query('UPDATE subscriptions SET refunded_at=now() WHERE id=$1', [late]);
  await fail(late);
  await fail(late, 2);
  assert.equal(await drain(), 1);
  await report(late, 'delivered');
  await check(late, 'delivered', 'sent');
  const correction = await query(
    "SELECT message FROM dev476_local_sink.receipts WHERE contract_id=$1 AND kind='correction'",
    [late],
  );
  assert.equal(correction.rowCount, 1);
  assert.doesNotMatch(correction.rows[0].message, /acesso|creditado/i);
  assert.equal(
    (
      await query(
        'SELECT refunded_at IS NOT NULL AS revoked FROM subscriptions WHERE id=$1',
        [late],
      )
    ).rows[0].revoked,
    true,
  );
  assert.equal(await drain(), 0);

  for (const outcome of ['not_sent', 'sent', 'delivered']) {
    const id = await episode();
    await report(id, 'in_flight');
    await fail(id);
    await check(id, 'in_flight', 'waiting');
    await report(id, 'unknown');
    assert.equal(await drain(), 0);
    await report(id, 'accepted');
    await check(id, 'accepted', 'waiting');
    assert.equal(await drain(), 0);
    await report(id, outcome);
    await report(id, outcome);
    const counts = await Promise.all([drain(), drain()]);
    assert.equal(counts[0] + counts[1], outcome === 'not_sent' ? 0 : 1);
    await check(id, outcome, outcome === 'not_sent' ? 'suppressed' : 'sent');
  }

  const waiting = await episode();
  await report(waiting, 'in_flight');
  await report(waiting, 'unknown');
  await fail(waiting);
  await check(waiting, 'unknown', 'waiting');
  await assert.rejects(
    report(waiting, 'queued'),
    /invalid refund transport transition/,
  );
  assert.equal(await drain(), 0);
  await report(waiting, 'not_sent');
  await check(waiting, 'not_sent', 'suppressed');

  for (const failureFirst of [true, false]) {
    const id = await episode();
    await report(id, 'in_flight');
    const owner = await pool.connect();
    const waiter = await pool.connect();
    try {
      await owner.query('BEGIN');
      if (failureFirst) await fail(id, 1, owner);
      else await report(id, 'sent', owner);
      const queued = failureFirst
        ? report(id, 'sent', waiter)
        : fail(id, 1, waiter);
      let blocked = false;
      for (let attempt = 0; attempt < 100 && !blocked; attempt++) {
        blocked = (
          await owner.query(
            'SELECT pg_backend_pid()=ANY(pg_blocking_pids($1)) AS waiting',
            [waiter.processID],
          )
        ).rows[0].waiting;
      }
      await owner.query('COMMIT');
      await queued;
      assert.equal(blocked, true);
    } finally {
      owner.release(true);
      waiter.release(true);
    }
    await check(id, 'sent', 'queued');
    await query(
      "UPDATE refund_status_notice SET correction='in_flight' WHERE contract_id=$1",
      [id],
    );
    await query(
      "UPDATE refund_status_notice SET correction='unknown' WHERE contract_id=$1",
      [id],
    );
    await fail(id, 2);
    assert.equal(await drain(), 0);
    await query(
      "UPDATE refund_status_notice SET correction='sent' WHERE contract_id=$1",
      [id],
    );
    await check(id, 'sent', 'sent');
    assert.equal(await drain(), 0);
  }
  console.log(
    'PASS early, late, replay, concurrent drain, unknown/accepted, two verified lock orders, ambiguous correction',
  );
}
run()
  .finally(() => pool.end())
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
