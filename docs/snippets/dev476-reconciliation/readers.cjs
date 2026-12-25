const { Client } = require('pg');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');

const migrations = path.resolve(__dirname, '../../../supabase/migrations');
function migration(prefix) {
  const matches = readdirSync(migrations).filter((f) => f.startsWith(prefix));
  assert.equal(matches.length, 1);
  return readFileSync(path.join(migrations, matches[0]), 'utf8');
}
function fn(prefix, name) {
  const sql = migration(prefix);
  const start = sql.indexOf('CREATE OR REPLACE FUNCTION ' + name + '(');
  const end = sql.indexOf('\n$$', start);
  assert.ok(start >= 0 && end > start);
  return sql.slice(start, sql.indexOf(';', end) + 1);
}
const settings = { host: '/tmp/dev476pg', port: 55476, user: 'localtest' };
const database = 'dev476_readers_' + randomUUID().replaceAll('-', '');
const owner = new Client({ ...settings, database: 'postgres' });
const db = new Client({ ...settings, database });
const query = (sql, params) => db.query(sql, params);
const one = async (sql, params) => (await query(sql, params)).rows[0];
const user = randomUUID(),
  other = randomUUID(),
  purchase = randomUUID();
const email = 'fixture@example.invalid';
const acl = async () =>
  (
    await query(`
  SELECT oid,proowner,proacl::text,prosecdef,proconfig,provolatile FROM pg_proc
  WHERE proname IN ('subscription_is_active','support_lookup_contact','get_lead_status',
    'get_lead_360','redeem_access_trial','verify_client_access')
  ORDER BY oid`)
  ).rows;
async function setup() {
  for (const role of ['anon', 'authenticated', 'service_role', 'nm_mcp_bot', 'support_bot']) {
    if (!(await one('SELECT 1 FROM pg_roles WHERE rolname=$1', [role]))) await query('CREATE ROLE ' + role);
  }
  await query('ALTER ROLE service_role BYPASSRLS');
  await query(readFileSync(path.join(__dirname, 'reader-schema.sql'), 'utf8'));
  await query(fn('001_', 'public.subscription_is_active'));
  await query(
    'ALTER FUNCTION public.subscription_is_active(subscriptions) SET search_path = public, pg_temp',
  );
  const view = migration('003_').match(/CREATE OR REPLACE VIEW public.user_status[\s\S]*?ON TRUE;/)[0];
  await query(
    view +
      ' ALTER VIEW public.user_status SET (security_invoker=true); GRANT SELECT ON user_status TO authenticated, service_role;',
  );
  for (const [prefix, name, role] of [
    ['033_', 'support_faq.support_lookup_contact', 'support_bot'],
    ['053_', 'mcp_admin.get_lead_status', 'nm_mcp_bot'],
    ['053_', 'mcp_admin.get_lead_360', 'nm_mcp_bot'],
  ]) {
    await query(fn(prefix, name));
    await query(
      `REVOKE ALL ON FUNCTION ${name}(text) FROM PUBLIC; GRANT EXECUTE ON FUNCTION ${name}(text) TO ${role}`,
    );
  }
  for (const prefix of [
    '046_',
    '20261109000041',
    '20261207210000',
    '20261214145129',
    '20261214145240',
    '20261214151631',
    '20261214213500',
  ]) {
    await query(migration(prefix));
  }
  await query(fn('20261207190200', 'public.reserve_access_coupon'));
  const incidents = migration('20261109025428').match(
    /CREATE VIEW nm_ops_alerts.incidents[\s\S]*?ORDER BY incident_at, kind, entity_id;/,
  )[0];
  await query('CREATE SCHEMA nm_ops_alerts; ' + incidents);
  await query('INSERT INTO auth.users VALUES ($1),($2)', [user, other]);
  await query(
    "INSERT INTO profiles(id,email,created_at) VALUES ($1,$3,now()-interval '1 day'),($2,'other@example.invalid',now())",
    [user, other, email],
  );
  await query(
    `INSERT INTO subscriptions(id,user_id,product_type,ends_at,amount_paid,payment_provider,stripe_payment_intent_id)
    VALUES($1,$2,'nome_social',now()+interval '30 days',9800,'stripe','pi_local')`,
    [purchase, user],
  );
  await query("SELECT apply_refund_observation($1,'pi_local','ch_local',0,'full','{first}','{}')", [
    purchase,
  ]);
}
const trial = () => one("SELECT redeem_access_trial('DEMO',$1,$2) AS result", [user, email]);
async function statuses() {
  return one(
    `SELECT subscription_is_active(s) AS computed, v.has_active_plan AS plan,
    (SELECT is_subscriber FROM support_faq.support_lookup_contact($2)) AS support,
    (SELECT is_subscriber FROM mcp_admin.get_lead_status($2)) AS lead,
    (mcp_admin.get_lead_360($2)->>'is_subscriber')::boolean AS full
    FROM subscriptions s JOIN user_status v ON v.id=s.user_id WHERE s.id=$1`,
    [purchase, email],
  );
}
async function test() {
  await setup();
  const before = await acl();
  // A linked token from a different profile was previously accepted.
  await query(
    `INSERT INTO client_mcp.client_tokens(user_id,subscription_id,token_hash,expires_at)
    VALUES ($1,$2,'wrong_owner',now()+interval '1 day')`,
    [other, purchase],
  );
  await query('BEGIN');
  await query('UPDATE subscriptions SET refund_blocked=false WHERE id=$1', [purchase]);
  assert.equal((await one("SELECT client_mcp.verify_client_access('wrong_owner',0) AS r")).r.ok, true);
  await query('ROLLBACK');
  await query('DELETE FROM client_mcp.client_tokens');
  assert.equal(before.length, 6);
  const viewAcl = () =>
    one("SELECT relowner,relacl::text,reloptions FROM pg_class WHERE oid='public.user_status'::regclass");
  const prev = await viewAcl();
  assert.deepEqual(await statuses(), { computed: true, plan: false, support: true, lead: true, full: true });
  assert.equal((await trial()).result.alreadyActive, true);
  const migrationSql = migration('20261225010000');
  // Abort a partial upgrade rather than silently replacing a different reader.
  await query('ALTER VIEW user_status RESET (security_invoker)');
  await assert.rejects(query(migrationSql), /DEV-253/);
  await query('ROLLBACK');
  await query('ALTER VIEW user_status SET (security_invoker=true)');
  await query(migrationSql);
  assert.deepEqual(await acl(), before);
  assert.deepEqual(await viewAcl(), prev);
  await assert.rejects(query(migrationSql), /Unexpected definition/);
  await query('ROLLBACK');
  for (const [role, rpc] of [
    ['support_bot', 'support_faq.support_lookup_contact'],
    ['nm_mcp_bot', 'mcp_admin.get_lead_status'],
  ]) {
    await query('SET ROLE ' + role);
    assert.equal((await one('SELECT is_subscriber FROM ' + rpc + '($1)', [email])).is_subscriber, false);
    if (role === 'nm_mcp_bot') {
      const info = (await one('SELECT mcp_admin.get_lead_360($1) AS info', [email])).info;
      assert.equal(info.subscriptions[0].is_active, false);
      assert.equal(info.summary.active_subscriptions_count, 0);
      assert.equal(info.summary.total_paid_cents, 9800);
    }
    await assert.rejects(query('SELECT * FROM subscriptions'), { code: '42501' });
    await query('RESET ROLE');
  }
  const inactive = { computed: false, plan: false, support: false, lead: false, full: false };
  const active = { computed: true, plan: true, support: true, lead: true, full: true };
  assert.deepEqual(await statuses(), inactive);
  // Commercial gate: the historical query still counts the blocked sale.
  const coupon = randomUUID();
  await query(
    `INSERT INTO access_codes(id,kind,is_active,expires_at,new_customers_only)
    VALUES($1,'coupon',true,now()+interval '1 day',true)`,
    [coupon],
  );
  const reserve = (id) =>
    one("SELECT reserve_access_coupon(gen_random_uuid(),$1,$2,null,'nome_social') AS id", [coupon, id]);
  assert.equal((await reserve(user)).id, null);
  assert.ok((await reserve(other)).id);
  await query("UPDATE subscriptions SET starts_at=now()-interval '2 days' WHERE id=$1", [purchase]);
  assert.equal(
    (await one('SELECT count(*)::int AS n FROM nm_ops_alerts.incidents WHERE entity_id=$1', [purchase])).n,
    1,
  );
  const money = () =>
    one(
      `SELECT sales::int, revenue_cents::int,
    EXISTS(SELECT FROM subscriptions WHERE user_id=$1 AND refunded_at IS NULL) AS coupon_history
    FROM ops_dashboard_sales(now()-interval '1 day',now())`,
      [user],
    );
  assert.deepEqual(await money(), { sales: 1, revenue_cents: 9800, coupon_history: true });
  await query('UPDATE profiles SET email=upper($1) WHERE id=$2', [email, other]);
  await query(
    "INSERT INTO subscriptions(user_id,product_type,ends_at) VALUES ($1,'nome_social',now()+interval '60 days')",
    [other],
  );
  assert.deepEqual(await statuses(), inactive);
  const legacy = randomUUID();
  await query(
    `INSERT INTO subscriptions(id,user_id,product_type,ends_at) VALUES($1,$2,'nome_social',now()+interval '1 day')`,
    [legacy, user],
  );
  assert.deepEqual(await statuses(), { ...active, computed: false });
  assert.equal(
    (await one('SELECT subscription_id FROM user_status WHERE id=$1', [user])).subscription_id,
    legacy,
  );
  assert.equal((await trial()).result.alreadyActive, true);
  for (const set of [
    'ends_at=now()',
    "ends_at=now()+interval '5 days', starts_at=now()+interval '1 day'",
    'starts_at=now(), refunded_at=now()',
  ]) {
    await query('UPDATE subscriptions SET ' + set + ' WHERE id=$1', [legacy]);
    assert.deepEqual(await statuses(), inactive);
  }
  await query("UPDATE subscriptions SET product_type='nome_bebe', refunded_at=null WHERE id=$1", [legacy]);
  assert.deepEqual(await statuses(), { ...active, plan: false, computed: false });
  await query('BEGIN; SET LOCAL ROLE service_role');
  assert.equal((await trial()).result.ok, true);
  assert.equal((await trial()).result.alreadyRedeemed, true);
  await query('ROLLBACK');
  await query('DELETE FROM subscriptions WHERE id=$1', [legacy]);
  await query("SELECT apply_refund_observation($1,'pi_local','ch_local',1,'failed','{}','{first}')", [
    purchase,
  ]);
  assert.deepEqual(await statuses(), active);
  assert.equal((await reserve(user)).id, null);
  assert.deepEqual(await money(), { sales: 1, revenue_cents: 9800, coupon_history: true });
  await query('UPDATE subscriptions SET refunded_at=now() WHERE id=$1', [purchase]);
  assert.deepEqual(await statuses(), inactive);
  await query('UPDATE subscriptions SET refunded_at=null WHERE id=$1', [purchase]);
  console.log(
    'PASS before/after, owner, duplicate email, product, legacy, term, trial, reversal, ACL, financial baseline',
  );
  if (process.env.POSTGREST_BIN)
    await require('./reader-http.cjs')({ query, one, user, other, purchase, email, settings, database });
}
(async () => {
  await owner.connect();
  await owner.query('CREATE DATABASE ' + database);
  try {
    await db.connect();
    await test();
  } finally {
    await db.end();
    await owner.query('DROP DATABASE ' + database + ' WITH (FORCE)');
    await owner.end();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
