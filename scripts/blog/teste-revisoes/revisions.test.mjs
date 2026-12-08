import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const migration = await readFile(
  new URL(
    '../../../supabase/migrations/20261208130100_dev394_blog_revisions.sql',
    import.meta.url,
  ),
  'utf8',
);
test('revisão exata, autoria, autorização e isolamento em PostgreSQL descartável', async () => {
  const db = new PGlite();
  const actor = '00000000-0000-4000-8000-000000000001';
  const reviewer = '00000000-0000-4000-8000-000000000002';
  const post = '00000000-0000-4000-8000-000000000003';
  const stamp = '2026-12-08T10:00:00Z';
  const scalar = async (sql, params = []) =>
    Object.values((await db.query(sql, params)).rows[0])[0];
  let token;
  const currentToken = () =>
    scalar(
      'select public.blog_review_token(p) from public.blog_posts p where id=$1',
      [post],
    );
  const submit = () =>
    scalar('select public.submit_blog_revision($1,$2,$3)', [
      post,
      token,
      actor,
    ]);
  const approve = (rev, user = reviewer) =>
    scalar('select public.approve_blog_revision($1,$2,$3)', [post, rev, user]);
  const denied = { code: '42501' };
  const stale = { code: '40001' };
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
      CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid primary key);
      CREATE TABLE public.profiles(id uuid primary key, role text);
      CREATE TABLE public.blog_posts(id uuid primary key, title text, slug text, cover_alt text, is_published boolean, updated_at timestamptz);
      GRANT SELECT ON public.blog_posts TO service_role;
      INSERT INTO public.blog_posts SELECT gen_random_uuid(),'Publicado '||i,'artigo-'||i,'Capa',true,now() FROM generate_series(1,13) i;
    `);
    await db.query('insert into auth.users values ($1),($2)', [
      actor,
      reviewer,
    ]);
    await db.query(
      "insert into public.profiles values ($1,'admin'),($2,'admin')",
      [actor, reviewer],
    );
    await db.query(
      "insert into public.blog_posts values ($1,'Título','rascunho','Capa A',false,$2)",
      [post, stamp],
    );
    const publicRows = () =>
      db
        .query(
          'select * from public.blog_posts where is_published order by slug',
        )
        .then((r) => r.rows);
    const before = await publicRows();
    await db.exec(migration);
    await db.query('insert into public.blog_reviewers values ($1)', [reviewer]);
    token = await currentToken();
    await db.exec('set role service_role');
    const queue = () =>
      db
        .query('select revision_id from public.pending_blog_revisions()')
        .then((r) => r.rows.map((row) => row.revision_id));
    const v1 = await submit();
    assert.deepEqual(await queue(), [v1]);
    assert.equal(await submit(), v1);
    await assert.rejects(approve(v1, actor), denied);
    assert.equal(await approve(v1), v1);
    assert.deepEqual(await queue(), []);
    assert.equal(await approve(v1), v1);
    assert.equal(
      await scalar(
        'select approved_by from public.blog_revision_approvals where revision_id=$1',
        [v1],
      ),
      reviewer,
    );
    await assert.rejects(
      db.query("update public.blog_revisions set snapshot='{}'"),
      denied,
    );
    await assert.rejects(
      db.query('delete from public.blog_revision_approvals'),
      denied,
    );
    await assert.rejects(
      db.query('insert into public.blog_reviewers values ($1)', [actor]),
      denied,
    );
    for (const role of ['anon', 'authenticated']) {
      await db.exec('reset role; set role ' + role);
      await assert.rejects(submit(), denied);
      await assert.rejects(approve(v1), denied);
      await assert.rejects(
        db.query('select snapshot from public.blog_revisions'),
        denied,
      );
    }
    await db.exec('reset role');
    // Um consumidor legado pode alterar metadados sem tocar em updated_at.
    await db.query(
      "update public.blog_posts set cover_alt='Capa B' where id=$1",
      [post],
    );
    await assert.rejects(approve(v1), stale);
    await assert.rejects(submit(), stale);
    token = await currentToken();
    const v2 = await submit();
    assert.deepEqual(await queue(), [v2]);
    assert.notEqual(v2, v1);
    assert.equal(
      await scalar(
        "select snapshot->>'cover_alt' from public.blog_revisions where id=$1",
        [v1],
      ),
      'Capa A',
    );
    assert.equal(
      await scalar(
        'select count(*)::int from public.blog_revision_approvals where revision_id=$1',
        [v2],
      ),
      0,
    );
    await assert.rejects(approve(v1), stale);
    await approve(v2);
    assert.equal(
      await scalar(
        'select submitted_by from public.blog_revisions where id=$1',
        [v2],
      ),
      actor,
    );
    assert.equal(
      await scalar('select version from public.blog_revisions where id=$1', [
        v2,
      ]),
      2,
    );
    await assert.rejects(
      scalar('select public.submit_blog_revision($1,$2,$3)', [
        before[0].id,
        stamp,
        actor,
      ]),
      stale,
    );
    assert.deepEqual(await publicRows(), before);
  } finally {
    await db.close();
  }
});
