import type { APIRoute } from 'astro';
import { z } from 'zod';
import { supabase } from '@/backend/db/supabase';
import { opsGate, opsJson } from '@/backend/security/opsGate';

const fields = z
  .object({
    slug: z
      .string()
      .max(160)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    title: z.string().trim().min(3).max(200),
    description: z.string().max(4000),
    content_markdown: z.string().max(250000),
  })
  .strict();
const revision = z.object({
  id: z.string().uuid(),
  updated_at: z.string().datetime({ offset: true }),
});
const update = fields.extend(revision.shape);
const columns = 'id, slug, title, description, content_markdown, updated_at, blog_review_token';

export const GET: APIRoute = async ({ request, locals, url }) => {
  const gate = await opsGate(request, locals, 'blog');
  if (gate instanceof Response) return gate;
  if (url.searchParams.has('id')) {
    const id = revision.shape.id.safeParse(url.searchParams.get('id'));
    if (!id.success) return opsJson({ error: 'Identificador inválido.' }, 400);
    const { data, error } = await supabase
      .from('blog_posts')
      .select(columns)
      .eq('id', id.data)
      .eq('is_published', false)
      .maybeSingle();
    if (error) return opsJson({ error: 'Falha ao abrir rascunho.' }, 503);
    return data
      ? opsJson({ post: data })
      : opsJson({ error: 'Rascunho indisponível.' }, 404);
  }
  const { data, error } = await supabase
    .from('blog_posts')
    .select('id, title, slug, is_published, updated_at')
    .order('updated_at', { ascending: false });
  return error
    ? opsJson({ error: 'Falha ao listar artigos.' }, 503)
    : opsJson({ posts: data });
};

const save: APIRoute = async ({ request, locals }) => {
  const gate = await opsGate(request, locals, 'blog');
  if (gate instanceof Response) return gate;
  const body = await request.json().catch(() => null);
  const create = request.method === 'POST';
  const values = fields.strip().safeParse(body);
  const parsed = (create ? fields : update).safeParse(body);
  if (!parsed.success || !values.success)
    return opsJson(
      { error: 'Confira título, slug e tamanho dos campos.' },
      400,
    );
  const table = supabase.from('blog_posts');
  const query = create
    ? table.insert({ ...values.data, is_published: false, published_at: null })
    : table
        .update({ ...values.data, updated_at: new Date().toISOString() })
        .eq('id', body.id)
        .eq('is_published', false)
        .eq('updated_at', body.updated_at);
  const { data, error } = await query.select(columns).maybeSingle();
  if (error?.code === '23505')
    return opsJson({ error: 'Este slug já está em uso.' }, 409);
  if (error) return opsJson({ error: 'Falha ao salvar rascunho.' }, 503);
  if (!data)
    return opsJson(
      {
        error:
          'O artigo mudou. Reabra o rascunho para conferir a versão atual.',
      },
      409,
    );
  return opsJson({ post: data }, create ? 201 : 200);
};
export const POST = save;
export const PATCH = save;
