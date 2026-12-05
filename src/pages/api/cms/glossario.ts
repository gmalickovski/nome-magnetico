import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getSupabaseAdmin } from '@/backend/db/supabase';
import { readServerEnv } from '@/backend/env/runtime';
import { listPublishedGlossaryTerms } from '@/backend/glossary/glossary-service';
import { reportRouteError } from '../../../sentry/fluxo';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

import { isValidInternalBearerToken } from '@/backend/security/internalSecret';

function checkAuth(request: Request): boolean {
  return isValidInternalBearerToken(request.headers.get('authorization'));
}

const createSchema = z.object({
  slug: z.string().optional(),
  term: z.string().min(2).max(100),
  definition_markdown: z.string().default(''),
  related_number: z.number().int().min(1).max(22).optional(),
  tags: z.array(z.string()).optional(),
  meta_title: z.string().optional(),
  meta_description: z.string().optional(),
  is_published: z.boolean().default(false),
});

export const GET: APIRoute = async ({ request }) => {
  if (!checkAuth(request)) {
    return new Response(JSON.stringify({ error: 'Não autorizado' }), { status: 401 });
  }

  const url = new URL(request.url);
  const includeUnpublished = url.searchParams.get('all') === 'true';

  if (includeUnpublished) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('glossary_terms')
      .select('id, slug, term, related_number, tags, is_published, created_at')
      .order('term', { ascending: true });

    if (error) {
      reportRouteError('ops', error, { rota: '/api/cms/glossario', fase: 'listar', status: 500 });
      return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }

    return new Response(JSON.stringify({ terms: data, total: data?.length ?? 0 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const merged = await listPublishedGlossaryTerms();
  return new Response(
    JSON.stringify({
      terms: merged.map((item) => ({
        slug: item.slug,
        term: item.term,
        category: item.category,
        short_summary: item.shortSummary,
        related_number: item.relatedNumber,
        tags: item.tags,
        is_published: true,
        source: item.isCanonicalFallback ? 'canonical' : 'database',
      })),
      total: merged.length,
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    },
  );
};

export const POST: APIRoute = async ({ request }) => {
  if (!checkAuth(request)) {
    return new Response(JSON.stringify({ error: 'Não autorizado' }), { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Body inválido' }), { status: 400 });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: parsed.error.issues[0]?.message }), { status: 400 });
  }

  const data = parsed.data;
  const slug = data.slug || slugify(data.term);

  const { data: term, error } = await supabase
    .from('glossary_terms')
    .insert({ ...data, slug })
    .select('id, slug, term, is_published, created_at')
    .single();

  if (error) {
    if (error.code === '23505') {
      return new Response(JSON.stringify({ error: `Slug "${slug}" já existe` }), { status: 409 });
    }
    reportRouteError('ops', error, { rota: '/api/cms/glossario', fase: 'criar', status: 500 });
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  return new Response(JSON.stringify(term), { status: 201, headers: { 'Content-Type': 'application/json' } });
};
