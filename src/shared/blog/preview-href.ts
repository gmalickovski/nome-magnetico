// Apenas destinos públicos do Nome Magnético podem sair da prévia de staff.
const origin = 'https://www.nomemagnetico.com.br';
const pages = new Set([
  '/', '/harmonizacao', '/meu-ciclo', '/mapa-magnetico', '/blog', '/glossario', '/nome-social', '/nome-artistico', '/nome-bebe',
  '/precos', '/analise-gratuita', '/como-funciona-o-score', '/perguntas-frequentes',
  '/suporte', '/sobre', '/privacidade', '/termos', '/reembolso', '/auth/login',
]);

export function articleHref(href: string, preview: boolean): string | undefined {
  if (!preview) return href;
  if (/^#[a-z0-9_-]+$/i.test(href)) return href;
  if (!href.startsWith('/') && !href.startsWith(origin + '/')) return undefined;
  if (href.startsWith('//') || /[\\\s]/.test(href)) return undefined;
  const url = new URL(href, origin);
  if (url.origin !== origin || (!pages.has(url.pathname) && !/^\/(blog|glossario)\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(url.pathname))) return undefined;
  if (url.search && !(url.pathname === '/blog' && /^\?categoria=[a-z0-9-]+$/.test(url.search))) return undefined;
  return url.href;
}
