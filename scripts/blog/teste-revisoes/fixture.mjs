// Adaptador HTTP local para o subconjunto de Auth/PostgREST usado pelo smoke.
// As duas ações editoriais executam as funções da migration em PostgreSQL em memória.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const editor = '00000000-0000-4000-8000-000000000011';
const reviewer = '00000000-0000-4000-8000-000000000012';
await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create table auth.users(id uuid primary key);
  create table public.profiles(id uuid primary key, role text, nome text, email text);
`);
const schema = await readFile(
  new URL(
    '../../../supabase/migrations/021_blog_glossary.sql',
    import.meta.url,
  ),
  'utf8',
);
await db.exec(
  schema.slice(
    schema.indexOf('CREATE TABLE'),
    schema.indexOf('-- GLOSSARY TERMS'),
  ),
);
await db.exec(
  await readFile(
    new URL(
      '../../../supabase/migrations/20261208130100_dev394_blog_revisions.sql',
      import.meta.url,
    ),
    'utf8',
  ),
);
for (const id of [editor, reviewer]) {
  await db.query('insert into auth.users values ($1)', [id]);
  await db.query(
    "insert into profiles values ($1,'admin','Staff','staff@example.test')",
    [id],
  );
}
await db.query('insert into blog_reviewers values ($1)', [reviewer]);
await db.exec(
  "insert into blog_posts(slug,title,is_published) select 'artigo-'||i,'Artigo '||i,true from generate_series(1,13) i",
);
const draftCols =
  'id,title,slug,description,content_markdown,updated_at,public.blog_review_token(blog_posts.*) as blog_review_token';
const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname;
  const query = url.searchParams;
  const eq = (field) => query.get(field)?.replace(/^eq\./, '');
  const token = req.headers.authorization?.replace(/^Bearer /, '');
  const single = req.headers.accept?.includes('vnd.pgrst.object');
  const reply = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  try {
    if (path === '/auth/v1/user') {
      const id =
        token === 'fixture-editor'
          ? editor
          : token === 'fixture-reviewer'
            ? reviewer
            : null;
      return id
        ? reply(200, { id, email: 'staff@example.test', app_metadata: {} })
        : reply(401, { message: 'Sessão inválida' });
    }
    let body = '';
    for await (const chunk of req) body += chunk;
    const data = body ? JSON.parse(body) : {};
    let result = [];
    if (path.endsWith('/rpc/pending_blog_revisions'))
      return reply(
        200,
        await rows('select * from public.pending_blog_revisions()'),
      );
    if (path.endsWith('/profiles'))
      result = await rows('select * from profiles where id=$1', [eq('id')]);
    if (path.endsWith('/blog_reviewers'))
      result = await rows(
        'select user_id from blog_reviewers where user_id=$1',
        [eq('user_id')],
      );
    if (path.endsWith('/blog_revisions')) {
      result = await rows(
        `select r.*, (select to_jsonb(a) from blog_revision_approvals a where a.revision_id=r.id) as blog_revision_approvals
        from blog_revisions r where post_id=$1 and ($2::uuid is null or id=$2) order by version desc`,
        [eq('post_id'), eq('id') ?? null],
      );
    }
    if (path.endsWith('/blog_posts')) {
      if (req.method === 'POST') {
        result = await rows(
          'insert into blog_posts(title,slug,description,content_markdown,is_published) values ($1,$2,$3,$4,$5) returning ' +
            draftCols,
          [
            data.title,
            data.slug,
            data.description,
            data.content_markdown,
            data.is_published,
          ],
        );
      } else if (req.method === 'PATCH') {
        result = await rows(
          'update blog_posts set title=$1,slug=$2,description=$3,content_markdown=$4,updated_at=$5 where id=$6 and updated_at=$7 and is_published=$8 returning ' +
            draftCols,
          [
            data.title,
            data.slug,
            data.description,
            data.content_markdown,
            data.updated_at,
            eq('id'),
            eq('updated_at'),
            eq('is_published'),
          ],
        );
      } else {
        const projection =
          query.get('select')?.includes('content_markdown') && eq('id')
            ? draftCols
            : '*';
        result = await rows(
          'select ' +
            projection +
            ' from blog_posts where ($1::uuid is null or id=$1) and ($2::boolean is null or is_published=$2) and ($3::text is null or slug=$3)',
          [
            eq('id') ?? null,
            eq('is_published') ?? null,
            query.get('slug')?.startsWith('eq.') ? eq('slug') : null,
          ],
        );
      }
    }
    if (
      path.endsWith('/rpc/submit_blog_revision') ||
      path.endsWith('/rpc/approve_blog_revision')
    ) {
      const submit = path.endsWith('/submit_blog_revision');
      const fn = submit ? 'submit_blog_revision' : 'approve_blog_revision';
      const [{ id }] = await rows(`select public.${fn}($1,$2,$3) as id`, [
        data.p_post,
        submit ? data.p_expected : data.p_revision,
        data.p_actor,
      ]);
      return reply(200, id);
    }
    return reply(200, single ? (result[0] ?? null) : result);
  } catch (e) {
    return reply(400, { code: e.code, message: e.message });
  }
});
server.listen(4395, '127.0.0.1');
