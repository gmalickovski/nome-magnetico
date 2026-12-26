import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite');
const sql = await readFile(new URL('../../supabase/migrations/20261212225535_dev395_dashboard_exclude_stripe_sandbox.sql', import.meta.url), 'utf8');

test('vendas no intervalo sem sandbox, trial, teste, estorno ou sessão repetida', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create table public.subscriptions (
        stripe_session_id text unique, payment_provider text, amount_paid integer,
        refunded_at timestamptz, currency text default 'brl',
        created_at timestamptz default '2026-12-12T03:00:00Z'
      );
      alter table public.subscriptions enable row level security;
      grant select on public.subscriptions to service_role;
      insert into public.subscriptions (stripe_session_id, payment_provider, amount_paid, refunded_at) values
        ('cs_live_fixture','stripe',100,null), ('cs_live_fixture','stripe',100,null),
        (null,null,200,null), ('csXtestYfixture','stripe',300,null),
        ('cs_test_fixture','stripe',400,null), ('trial_fixture','stripe',500,null),
        ('test_fixture','test',600,null), ('zero','stripe',0,null), ('refund','stripe',700,now())
      on conflict (stripe_session_id) do nothing;
      insert into public.subscriptions (amount_paid, created_at) values (800,'2026-12-12T02:59:59Z');
    `);
    await db.exec(sql);
    const read = () => db.query("select * from public.ops_dashboard_sales('2026-12-12T03:00:00Z','2026-12-13T02:59:59Z')");
    for (const role of ['anon','authenticated']) {
      await db.exec('set role ' + role);
      await assert.rejects(read, { code: '42501' });
      await db.exec('reset role');
    }
    await db.exec('set role service_role');
    assert.deepEqual((await read()).rows, [{ sales: 3, revenue_cents: 600 }]);
  } finally {
    await db.close();
  }
});
