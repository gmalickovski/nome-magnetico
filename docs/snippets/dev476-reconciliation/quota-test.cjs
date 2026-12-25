// Local PostgreSQL only. Uses a new database with the approved reader as reference.
const { Pool } = require("pg");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { randomUUID } = require("node:crypto");
const path = require("node:path");
assert(process.env.PGHOST?.startsWith("/"));
const pool = new Pool({ database: "dev476_quota" });
const query = (sql, args) => pool.query(sql, args);
const read = (file) => readFileSync(file, "utf8");
const acl = async () =>
  (
    await query(
      "SELECT proacl::text,proowner,prosecdef,proconfig FROM pg_proc WHERE oid='client_mcp.verify_client_access(text,integer)'::regprocedure",
    )
  ).rows;
const id = randomUUID();
const call = async (db = pool, cost = 1) =>
  (
    await db.query(
      "SELECT client_mcp.verify_client_access($1,$2) AS response",
      [id, cost],
    )
  ).rows[0].response;
async function test() {
  await query(`CREATE SCHEMA client_mcp;
    CREATE TABLE client_mcp.client_tokens(id uuid primary key, user_id uuid, subscription_id uuid,
      token_hash text unique, quota_limit int, used_count int, is_active boolean, expires_at timestamptz);
    CREATE TABLE subscriptions(id uuid primary key, product_type text, ends_at timestamptz,
      refund_blocked boolean, refunded_at timestamptz);`);
  await query(
    "INSERT INTO subscriptions VALUES($1,'nome_social',now()+interval '1 day',false,null)",
    [id],
  );
  await query(
    "INSERT INTO client_mcp.client_tokens VALUES($1,$1,$1,$2,1,0,true,now()+interval '1 day')",
    [id, id],
  );
  await query(
    read(
      path.join(
        __dirname,
        "../../../supabase/migrations/20261214145240_dev476_client_mcp_refund_access.sql",
      ),
    ),
  );
  const before = await acl();
  const success = await call();
  const depleted = await call();
  assert.equal(success.ok, true);
  assert.equal(depleted.ok, false);
  await query("UPDATE client_mcp.client_tokens SET used_count=0");
  await query(
    read(
      path.join(
        __dirname,
        "../../../supabase/migrations/20261214151631_dev478_atomic_client_mcp_quota.sql",
      ),
    ),
  );
  assert.deepEqual(await acl(), before);
  for (const role of ["anon", "authenticated", "nm_client_mcp_bot"]) {
    const result = await query(
      "SELECT has_function_privilege($1,'client_mcp.verify_client_access(text,integer)','EXECUTE') AS allowed",
      [role],
    );
    assert.equal(result.rows[0].allowed, role === "nm_client_mcp_bot");
  }
  assert.equal(
    (
      await query(
        "SELECT client_mcp.verify_client_access('unknown',1) AS response",
      )
    ).rows[0].response.ok,
    false,
  );
  const first = await pool.connect();
  const second = await pool.connect();
  try {
    await first.query("BEGIN");
    assert.deepEqual(await call(first), success);
    const pending = call(second);
    let waiting = false;
    for (let i = 0; i < 100 && !waiting; i++) {
      waiting = (
        await first.query(
          "SELECT pg_backend_pid()=ANY(pg_blocking_pids($1)) AS waiting",
          [second.processID],
        )
      ).rows[0].waiting;
    }
    await first.query("COMMIT");
    assert.deepEqual(await pending, depleted);
    assert(waiting);
  } finally {
    first.release(true);
    second.release(true);
  }
  await query("UPDATE client_mcp.client_tokens SET used_count=0");
  await query("UPDATE subscriptions SET refund_blocked=true");
  assert.equal((await call()).error, "Compra cancelada por reembolso");
  await query(
    "UPDATE subscriptions SET refund_blocked=false,refunded_at=now()",
  );
  assert.equal((await call()).ok, false);
  await query("UPDATE subscriptions SET refund_blocked=null");
  assert.equal((await call()).ok, false);
  await query(
    "UPDATE subscriptions SET refunded_at=null,ends_at=now()-interval '1 hour'",
  );
  assert.equal((await call()).ok, false);
  await query("UPDATE subscriptions SET ends_at=now()+interval '1 hour'");
  assert.equal((await call(pool, -1)).ok, false);
  assert.equal((await call(pool, null)).ok, false);
  assert.deepEqual(await call(), success);
  console.log(
    "PASS last unit, lock observed, return equality, ACL/owner, refund, independent block, invalid costs",
  );
}
test()
  .finally(() => pool.end())
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
