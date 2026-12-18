import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite');
const sql = await readFile(new URL('../../supabase/migrations/20261214150000_dev470_ops_ai_usage.sql', import.meta.url), 'utf8');
test('agrega >1.000 grupos em payload único, fuso civil, tarefa e ACL', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create table public.ai_usage (created_at timestamptz, provider text, model text, task text, tokens_input integer, tokens_output integer);
      alter table public.ai_usage enable row level security;
      grant select on table public.ai_usage to service_role;
      insert into public.ai_usage
      select '2026-02-02T03:00:00Z'::timestamptz, 'groq-structured', 'modelo', 'tarefa-' || n, 120, 80
      from generate_series(1,1201) n;
      insert into public.ai_usage values
        ('2026-02-02T02:59:59Z','typesafe-jev','sem_tokens','foo',0,0),
        ('2026-02-02T03:00:00Z','openai-structured','mod','bar',90,55),
        ('2026-02-02T04:00:00Z','openai','mod','bar',0,120),
        ('2026-02-03T03:00:00Z','groq','fora','foo',1,1);
    `);
    await db.exec(sql);
    const query = () => db.query('select public.ops_ai_usage_by_day($1,$2) as buckets', ['2026-02-01','2026-02-03']);
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      await assert.rejects(query(), /permission denied for function/);
    }
    await db.exec('set role service_role');
    const { rows } = await query();
    assert.equal(rows.length, 1);
    const [jev,...tail] = rows[0].buckets;
    assert.equal(tail.length, 1202);
    assert.equal(jev.dia, '2026-02-01');
    assert.equal(jev.provedor, 'jev');
    assert.equal(jev.sem_tokens, 1);
    const openai = tail.at(-1);
    assert.equal(openai.dia, '2026-02-02');
    assert.equal(openai.provedor, 'openai');
    assert.equal(openai.tarefa, 'bar');
    assert.equal(openai.chamadas, 2);
    assert.equal(openai.tokens_parciais, 1);
    assert.equal(openai.saida_registrados, 175);
    assert.equal(openai.saida_precificaveis, 55);
    assert.deepEqual((await db.query(`select public.ops_ai_usage_by_day('2026-01-01','2026-02-02') as buckets`)).rows[0].buckets, []);
  } finally { await db.close(); }
});
