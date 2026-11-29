/**
 * Conteúdo canônico de /robots.txt para o site público (www).
 * Mantido em TypeScript para servir só via `src/pages/robots.txt.ts`
 * (sem `public/robots.txt`, que o adapter costuma priorizar).
 */
export const PUBLIC_ROBOTS_TXT = `User-agent: *
Allow: /
Disallow: /app/
Disallow: /admin/
Disallow: /api/
Disallow: /auth/
Disallow: /*.json$

# Sitemap
Sitemap: https://www.nomemagnetico.com.br/sitemap.xml

# Crawl delay (respeita os servidores — remove se quiser rastreamento mais rápido)
Crawl-delay: 5

# Googlebot e Bingbot não têm grupo próprio de propósito: o robô obedece só ao
# grupo mais específico, e um grupo próprio anularia os Disallow acima.

# Bloquear bots maliciosos conhecidos
User-agent: MJ12bot
Disallow: /

# Rastreamento mais lento (grupo próprio: precisa repetir os Disallow)
User-agent: AhrefsBot
User-agent: SemrushBot
Disallow: /app/
Disallow: /admin/
Disallow: /api/
Disallow: /auth/
Disallow: /*.json$
Crawl-delay: 30
`;
