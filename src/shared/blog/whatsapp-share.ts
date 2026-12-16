const PUBLIC_SITE = 'https://www.nomemagnetico.com.br';

/** Only the public article title and canonical path are shared. */
export function blogWhatsAppShareHref(slug: string, title: string): string | undefined {
  if (!slug || slug === '.' || slug === '..') return undefined;
  const articleUrl = PUBLIC_SITE + '/blog/' + encodeURIComponent(slug);
  const destination = new URL('https://wa.me/');
  destination.searchParams.set('text', `${title}\n${articleUrl}`);
  return destination.href;
}
