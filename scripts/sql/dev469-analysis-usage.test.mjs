import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite');
const sql = await readFile(new URL('../../supabase/migrations/20261214013000_dev469_analysis_usage.sql', import.meta.url), 'utf8');

test('contagens por dia civil, caminhos canônicos e isolamento das permissões', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create table public.free_analyses_leads (status text, completed_at timestamptz);
      insert into public.free_analyses_leads values ('complete','2026-12-13T12:00:00Z');
      grant select on public.free_analyses_leads to service_role;
      create table public.profiles (id integer primary key, role text, is_test boolean);
      create table public.analyses (
        id integer primary key, user_id integer, product_type text, is_free boolean,
        status text, completed_at timestamptz, frequencias_numeros jsonb
      );
      alter table public.profiles enable row level security;
      alter table public.analyses enable row level security;
      grant select on public.profiles, public.analyses to service_role;
      insert into public.profiles values (1,'user',false), (2,'admin',false), (3,'user',true);
    `);
    const rows = [
      [1, 1, 'nome_social', false, 'complete', '2026-12-13T02:59:59Z', 'artistico'],
      [2, 1, 'nome_social', false, 'complete', '2026-12-13T03:00:00Z', 'bebe'],
      [3, 1, 'nome_social', false, 'complete', '2026-12-13T03:00:01Z', 'dia_a_dia'],
      [4, 1, 'nome_social', false, 'complete', '2026-12-13T15:00:00Z', 'carreira'],
      [5, 1, 'nome_social', false, 'complete', '2026-12-13T16:00:00Z', 'recomeco'],
      [6, 1, 'nome_social', false, 'complete', '2026-12-13T19:00:00Z', 'artistico'],
      [7, 1, 'nome_bebe', false, 'complete', '2026-12-13T21:00:00Z', null],
      [8, 1, 'nome_social', true, 'complete', '2026-12-13T22:00:00Z', 'artistico'],
      [9, 1, 'analise_gratuita', false, 'complete', '2026-12-13T22:30:00Z', null],
      [10, 1, 'nome_social', false, 'complete', '2026-12-13T23:00:00Z', null],
      [11, 1, 'nome_social', false, 'complete', '2026-12-13T23:30:00Z', 'valor_não_canônico'],
      [12, 1, 'nome_empresa', false, 'complete', '2026-12-14T01:00:00Z', null],
      [13, 2, 'nome_social', false, 'complete', '2026-12-14T01:00:00Z', 'bebe'],
      [14, 3, 'nome_social', false, 'complete', '2026-12-14T01:00:00Z', 'bebe'],
      [15, 4, 'nome_social', false, 'complete', '2026-12-14T01:00:00Z', 'bebe'],
      [16, 1, 'nome_social', false, 'error', '2026-12-14T01:00:00Z', 'bebe'],
      [17, 1, 'nome_social', false, 'complete', null, 'bebe'],
      [18, 1, 'nome_social', false, 'complete', '2026-12-14T03:00:00Z', 'bebe'],
      [19, 1, 'nome_magnetico', false, 'complete', '2026-12-13T23:00:00Z', null],
    ];
    for (const [id, u, p, free, status, ts, motivo] of rows) {
      await db.query('insert into public.analyses values ($1,$2,$3,$4,$5,$6,$7::jsonb)', [
        id,u,p,free,status,ts,JSON.stringify({ perfilChat: { motivo } }),
      ]);
    }
    await db.exec(sql);
    const read = (start, end) => db.query(
      'select public.ops_analysis_usage_by_day($1,$2) as payload',
      [start, end],
    );
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      await assert.rejects(read('2026-12-12','2026-12-14'), /permission denied for function/);
    }
    await db.exec('set role service_role');
    const result = await read('2026-12-12','2026-12-14');
    assert.deepEqual(result.rows[0].payload.rows, [
      ['2026-12-12','artistico',1],
      ['2026-12-13','analise_gratuita',2],
      ['2026-12-13','artistico',1],
      ['2026-12-13','bebe',2],
      ['2026-12-13','dia_a_dia',3],
      ['2026-12-13','legado',1],
      ['2026-12-13','outro',1],
      ['2026-12-13','sem_classificacao',2],
    ].map(([dia,caminho,concluidas]) => ({dia,caminho,concluidas})));
    assert.equal(result.rows[0].payload.rows.reduce((sum, row) => sum + row.concluidas, 0), 13);
    assert.deepEqual((await read('2026-12-14','2026-12-14')).rows[0].payload, { groups: 0, total: 0, rows: [] });
    assert.deepEqual((await read('2026-12-15','2026-12-14')).rows[0].payload, { groups: 0, total: 0, rows: [] });
    assert.deepEqual((await read('2025-01-01','2026-12-14')).rows[0].payload, { groups: 0, total: 0, rows: [] });
    await db.exec('reset role');
    await db.exec(`
      insert into public.analyses
      select row_number() over () + 1000, 1, 'nome_social', false, 'complete',
             day + interval '12 hours', jsonb_build_object('perfilChat',jsonb_build_object('motivo',motivo))
      from generate_series('2024-01-01'::timestamptz,'2024-12-31'::timestamptz,'1 day'::interval) day
      cross join unnest(array['dia_a_dia','artistico','bebe']) motivo;
    `);
    await db.exec('set role service_role');
    const large = (await read('2024-01-01','2025-01-01')).rows[0].payload;
    assert.equal(large.groups, 1098);
    assert.equal(large.rows.length, 1098);
    assert.equal(large.total, 1098);
  } finally {
    await db.close();
  }
});
