import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';
import { listPublishedGlossaryTermsForSitemap } from '../backend/glossary/glossary-service';
import { sitemapHandler } from '../backend/seo/sitemap';

const timeoutMs = 2000;

export const GET: APIRoute = sitemapHandler({
  async listPosts() {
    const supabase = createClient(import.meta.env.PUBLIC_SUPABASE_URL, import.meta.env.PUBLIC_SUPABASE_ANON_KEY);
    const { data, error } = await supabase
      .from('blog_posts')
      .select('slug, updated_at, published_at')
      .eq('is_published', true)
      .abortSignal(AbortSignal.timeout(timeoutMs));
    if (error || !Array.isArray(data)) throw new Error('Artigos indisponíveis');
    return data;
  },
  listTerms: () => listPublishedGlossaryTermsForSitemap(AbortSignal.timeout(timeoutMs)),
});
