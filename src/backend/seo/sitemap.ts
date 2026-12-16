type PublishedPost = { slug: string; updated_at?: string | null; published_at?: string | null };
type SitemapPage = { url: string; changefreq: string; priority: string; lastmod?: string };

const baseUrl = 'https://www.nomemagnetico.com.br';
const staticPages: SitemapPage[] = [
    { url: '/', changefreq: 'weekly', priority: '1.0' },
    { url: '/blog', changefreq: 'daily', priority: '0.9' },
    { url: '/blog/sobre', changefreq: 'monthly', priority: '0.6' },
    { url: '/sobre', changefreq: 'monthly', priority: '0.6' },
    { url: '/glossario', changefreq: 'monthly', priority: '0.5' },
    { url: '/nome-social', changefreq: 'weekly', priority: '0.9' },
    { url: '/nome-artistico', changefreq: 'weekly', priority: '0.9' },
    { url: '/nome-bebe', changefreq: 'weekly', priority: '0.9' },
    { url: '/precos', changefreq: 'monthly', priority: '0.8' },
    { url: '/comprar', changefreq: 'weekly', priority: '0.8' },
    { url: '/analise-gratuita', changefreq: 'monthly', priority: '0.8' },
    { url: '/como-funciona-o-score', changefreq: 'monthly', priority: '0.7' },
    { url: '/perguntas-frequentes', changefreq: 'monthly', priority: '0.6' },
    { url: '/suporte', changefreq: 'monthly', priority: '0.6' },
    { url: '/privacidade', changefreq: 'yearly', priority: '0.3' },
    { url: '/termos', changefreq: 'yearly', priority: '0.3' },
    { url: '/reembolso', changefreq: 'yearly', priority: '0.3' },
];

function editorialDate(value?: string | null): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}(?::?\d{2})?)?)?$/.test(value)) return;
  const day = value.slice(0, 10);
  const parsed = new Date(day);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== day || day.startsWith('0000')) return;
  // PostgREST timestamps may express offsets as +00. Normalize only for validation.
  if (value.length > 10) {
    const timestamp = value.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00');
    const clock = value.slice(11, 19).split(':').map(Number);
    if (clock[0] > 23 || clock[1] > 59 || clock[2] > 59 || !Number.isFinite(Date.parse(timestamp))) return;
  }
  return day;
}

function escapeXml(value: string): string {
  const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
  return value.replace(/[&<>"']/g, (char) => entities[char]);
}

export function sitemapHandler({
  listPosts,
  listTerms,
}: {
  listPosts: () => Promise<PublishedPost[]>;
  listTerms: () => Promise<{ slug: string }[]>;
}): () => Promise<Response> {
  return async () => {
    try {
      const [posts, terms] = await Promise.all([Promise.resolve().then(listPosts), Promise.resolve().then(listTerms)]);
      const pages: SitemapPage[] = [
        ...staticPages,
        ...terms.map(({ slug }) => ({ url: `/glossario/${slug}`, changefreq: 'monthly', priority: '0.4' })),
        ...posts.map(({ slug, updated_at, published_at }) => ({
          url: `/blog/${slug}`,
          changefreq: 'monthly',
          priority: '0.7',
          lastmod: editorialDate(updated_at) ?? editorialDate(published_at),
        })),
      ];
      const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(page => `  <url>
    <loc>${escapeXml(baseUrl + page.url)}</loc>${page.lastmod ? `\n    <lastmod>${page.lastmod}</lastmod>` : ''}
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>`).join('\n')}
</urlset>`;
      return new Response(sitemap, {
        headers: {
          'Content-Type': 'application/xml; charset=UTF-8',
          'Cache-Control': 'public, max-age=3600, s-maxage=3600',
        },
      });
    } catch {
      return new Response('Sitemap temporarily unavailable.\n', {
        status: 503,
        headers: { 'Cache-Control': 'no-store', 'Retry-After': '300' },
      });
    }
  };
}
