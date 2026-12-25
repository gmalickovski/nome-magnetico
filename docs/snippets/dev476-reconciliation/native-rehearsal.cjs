/* Run against a new disposable database over a local Unix socket only. */
const { Pool } = require('pg');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
assert(process.env.PGHOST?.startsWith('/'));
assert.equal(process.env.PGDATABASE, 'dev476_rehearsal');
const db = new Pool();
const sql = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');
const value = async (query, args) =>
  Object.values((await db.query(query, args)).rows[0])[0];
async function main() {
  for (const role of [
    'anon',
    'authenticated',
    'service_role',
    'nm_client_mcp_bot',
  ]) {
    if (
      !(await value('SELECT EXISTS(SELECT FROM pg_roles WHERE rolname=$1)', [
        role,
      ]))
    ) {
      await db.query('CREATE ROLE ' + role);
    }
  }
  await db.query(
    'CREATE TABLE subscriptions(id uuid PRIMARY KEY, payment_provider text, stripe_payment_intent_id text, refunded_at timestamptz, ends_at timestamptz, user_id uuid, product_type text, starts_at timestamptz, renewed_from uuid)',
  );
  async function contract(
    parent = null,
    starts = 'now()',
    user = null,
    product = 'nome_social',
  ) {
    const id = randomUUID();
    await db.query(
      `INSERT INTO subscriptions(id,payment_provider,stripe_payment_intent_id,ends_at,user_id,product_type,starts_at,renewed_from) VALUES ($1,'stripe',$2,${starts}+interval '1 day',$3,$4,${starts},$5)`,
      [id, id, user ?? parent ?? id, product, parent],
    );
    return id;
  }
  const legacy = await contract();
  await db.query(`GRANT SELECT,INSERT,UPDATE ON subscriptions TO service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO service_role`);
  await db.query(sql('../../../supabase/migrations/20261214145129_dev476_refund_reconciliation_notices.sql'));
  await db.query(sql('../../../supabase/migrations/20261214213500_dev476_refund_privileges.sql'));
  await db.query(sql('privileges.sql'));
  // Exercise permissions on a single session, independently of catalog checks.
  const client = await db.connect();
  try {
    for (const role of ['anon', 'authenticated']) {
      await client.query('SET ROLE ' + role);
      for (const statement of [
        'SELECT * FROM public.refund_state',
        'SELECT * FROM public.refund_status_notice',
        "SELECT public.apply_refund_observation(gen_random_uuid(),'fake','fake',0,'full','{fake}','{}')",
        "UPDATE public.refund_status_notice SET confirmation='sent' WHERE false",
      ]) {
        await assert.rejects(client.query(statement), { code: '42501' });
      }
      await client.query('RESET ROLE');
    }
  } finally {
    client.release(true);
  }
  await db.query(sql('local-notice-sink.sql'));
  await db.query(`CREATE SCHEMA client_mcp;
    CREATE TABLE client_mcp.client_tokens(id uuid PRIMARY KEY, user_id uuid,
      subscription_id uuid, token_hash text UNIQUE, quota_limit int, used_count int,
      is_active boolean, expires_at timestamptz)`);
  await db.query(sql('../../../supabase/migrations/20261214145240_dev476_client_mcp_refund_access.sql'));
  for (const role of ['anon', 'authenticated']) {
    assert.equal(
      await value(
        "SELECT has_function_privilege($1, 'public.apply_refund_observation(uuid,text,text,bigint,text,text[],text[])', 'EXECUTE')",
        [role],
      ),
      false,
    );
    assert.equal(
      await value(
        "SELECT has_table_privilege($1, 'public.refund_status_notice', 'SELECT')",
        [role],
      ),
      false,
    );
  }
  const apply = (
    id,
    revision,
    state,
    succeeded = [],
    failed = [],
    intent = id,
  ) =>
    value('SELECT apply_refund_observation($1,$2,$3,$4,$5,$6,$7)', [
      id,
      intent,
      'ch-' + id,
      revision,
      state,
      succeeded,
      failed,
    ]);
  const active = (id) =>
    value(
      'SELECT ends_at>now() AND refunded_at IS NULL AND refund_blocked IS NOT TRUE FROM subscriptions WHERE id=$1',
      [id],
    );
  const drain = async () =>
    Number(await value('SELECT dev476_local_sink.drain()'));
  assert.equal(await apply(legacy, 0, 'failed', [], ['r']), 'unattributed');
  for (const reason of [
    'ordinary',
    'expired',
    'replaced',
    'prepaid',
    'other_product',
    'other_user',
    'revoked',
  ]) {
    const id = await contract();
    await db.query(
      "INSERT INTO client_mcp.client_tokens VALUES ($1,$1,$1,$2,100,0,true,now()+interval '1 day')",
      [id, id],
    );
    const mcpActive = async () =>
      (await value('SELECT client_mcp.verify_client_access($1)', [id])).ok;
    assert.equal(await mcpActive(), true);
    assert.equal(await apply(id, 0, 'pending'), 'changed');
    assert.equal(await apply(id, 1, 'partial', ['partial']), 'changed');
    assert.equal(await active(id), true);
    assert.equal(await drain(), 0);
    const race = await Promise.all(
      [1, 2].map(() => apply(id, 2, 'full', ['partial', 'balance'])),
    );
    assert.deepEqual(race.sort(), ['changed', 'refetch']);
    assert.equal(await active(id), false);
    assert.equal(await mcpActive(), false);
    assert.equal(await drain(), 1);
    assert.equal(await drain(), 0);
    const protections = {
      expired: "ends_at=now()-interval '1 day'",
      revoked: 'refunded_at=now()',
    };
    const successor = reason === 'replaced' ? await contract(id) : null;
    if (reason === 'prepaid') await contract(id, "now()+interval '1 day'");
    if (reason === 'other_product')
      await contract(id, 'now()', id, 'nome_bebe');
    if (reason === 'other_user') await contract(id, 'now()', randomUUID());
    if (protections[reason])
      await db.query(
        'UPDATE subscriptions SET ' + protections[reason] + ' WHERE id=$1',
        [id],
      );
    assert.equal(await apply(id, 3, 'failed', [], ['unrelated']), 'refetch');
    assert.equal(
      await apply(id, 3, 'failed', [], ['balance'], legacy),
      'unattributed',
    );
    assert.equal(
      await apply(id, 3, 'failed', ['partial'], ['balance']),
      'changed',
    );
    assert.equal(
      await active(id),
      ['ordinary', 'prepaid', 'other_product', 'other_user'].includes(reason),
    );
    assert.equal(await mcpActive(), await active(id));
    if (successor) assert.equal(await active(successor), true);
    assert.equal(await apply(id, 2, 'full', ['partial', 'balance']), 'refetch');
    assert.equal(
      await apply(id, 4, 'failed', ['partial'], ['balance']),
      'unchanged',
    );
    assert.equal(await drain(), 1);
    assert.equal(await drain(), 0);
  }
  console.log(
    'PASS native SQL, concurrency, local receipts and entitlement predicates',
  );
}
main()
  .finally(() => db.end())
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
