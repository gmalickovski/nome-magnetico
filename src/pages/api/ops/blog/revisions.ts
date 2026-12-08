import type { APIRoute } from 'astro';
import { z } from 'zod';
import { supabase } from '@/backend/db/supabase';
import { opsGate, opsJson } from '@/backend/security/opsGate';

const id = z.string().uuid();
const action = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('submit'),
      post: id,
      expected: z.string().regex(/^[0-9a-f]{64}$/),
    })
    .strict(),
  z.object({ action: z.literal('approve'), post: id, revision: id }).strict(),
]);

export const GET: APIRoute = async ({ request, locals, url }) => {
  const staff = await opsGate(request, locals, 'blog');
  if (staff instanceof Response) return staff;
  if (!url.searchParams.has('post')) {
    const { data, error } = await supabase.rpc('pending_blog_revisions');
    return error
      ? opsJson({ error: 'Fila de revisão indisponível.' }, 503)
      : opsJson({ pending: data });
  }
  const post = id.safeParse(url.searchParams.get('post'));
  if (!post.success) return opsJson({ error: 'Rascunho inválido.' }, 400);
  const { data, error } = await supabase
    .from('blog_revisions')
    .select(
      'id,version,submitted_at,submitted_by,blog_revision_approvals(approved_at,approved_by)',
    )
    .eq('post_id', post.data)
    .order('version', { ascending: false });
  return error
    ? opsJson({ error: 'Histórico indisponível.' }, 503)
    : opsJson({ revisions: data });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const staff = await opsGate(request, locals, 'blog');
  if (staff instanceof Response) return staff;
  const parsed = action.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return opsJson({ error: 'Revisão inválida.' }, 400);
  const input = parsed.data;
  const common = { p_post: input.post, p_actor: staff.user.id };
  const { data, error } =
    input.action === 'submit'
      ? await supabase.rpc('submit_blog_revision', {
          ...common,
          p_expected: input.expected,
        })
      : await supabase.rpc('approve_blog_revision', {
          ...common,
          p_revision: input.revision,
        });
  if (error?.code === '42501')
    return opsJson(
      { error: 'Aprovação restrita aos revisores designados.' },
      403,
    );
  if (error?.code === '40001')
    return opsJson(
      {
        error: 'O rascunho mudou. Confira e envie a versão atual para revisão.',
      },
      409,
    );
  return error
    ? opsJson({ error: 'Falha ao registrar a revisão.' }, 503)
    : opsJson({ revision: data });
};
