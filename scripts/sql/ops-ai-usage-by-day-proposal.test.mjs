import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite');
const sql = await readFile(new URL('./ops-ai-usage-by-day-proposal.sql', import.meta.url), 'utf8');
test('agrupa chamadas em São Paulo sem truncar em mil logs; mantém ausência de tokens e ACL', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create table public.ai_usage (created_at timestamptz, provider text, model text, tokens_input integer, tokens_output integer);
      alter table public.ai_usage enable row level security;
      grant select on table public.ai_usage to service_role;
      insert into public.ai_usage
      select '2026-02-02T03:00:00Z'::timestamptz, 'groq-structured', 'modelo', 120, 80 from generate_series(1,1201);
      insert into public.ai_usage values
        ('2026-02-02T02:59:59Z','jev','sem_tokens',0,0),
        ('2026-02-02T03:00:00Z','openai-structured','mod','90','55'),
        ('2026-02-02T04:00:00Z','openai','mod','0','120'),
        ('2026-02-03T03:00:00Z','groq','fora','1','1');
    `);
    await db.exec(sql);
    const query = () => db.query(
      'select dia::text, provedor, chamadas::int, sem_tokens::int, tokens_parciais::int, saida_registrados::int, chamadas_precificaveis::int, saida_precificaveis::int from public.ops_ai_usage_by_day($1,$2)',
      ['2026-02-01','2026-02-03'],
    );
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      await assert.rejects(query(), /permission denied for function/);
    }
    await db.exec('set role service_role');
    const { rows } = await query();
    assert.deepEqual(rows.map(r => Object.values(r)), [
      ['2026-02-01','jev',1,1,0,0,0,0],
      ['2026-02-02','groq',1201,0,0,96080,1201,96080],
      ['2026-02-02','openai',2,0,1,175,1,55],
    ]);
    assert.deepEqual((await db.query(`select * from public.ops_ai_usage_by_day('2026-01-01','2026-02-02')`)).rows, []);
  } finally { await db.close(); }
});
