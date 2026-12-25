import { paidTouchFromSearch } from '../../shared/paid-attribution';
import { publicCheckoutHref } from './public-checkout';
import { withAuthUtm } from './utm';
import { withLinkedCoupon } from '../../shared/checkout-coupon-link';

export function harmonyHref(url: URL) {
  return withAuthUtm(withLinkedCoupon('/harmonizacao', url.searchParams), url.href);
}

type Section = 'meu-nome-atual' | 'nome-artistico' | 'nome-do-bebe';

// Só a primeira página precisa dos IDs para o fluxo de consentimento.
// Não copiá-los para links internos, login ou cadastro.
export function legacyProductUrl(url: URL, section: Section) {
  const entry = new URL(url);
  const params = entry.searchParams;
  const ambiguous = [...params.keys()].some(key => params.getAll(key).length > 1);
  for (const [key, value] of [...params]) {
    if (params.getAll(key).length > 1 ||
        (key.startsWith('utm_') && (value.length > 200 || /[\x00-\x1f\x7f]/.test(value))) ||
        (['cupom', 'coupon'].includes(key) && !/^[a-zA-Z0-9_-]{1,100}$/.test(value.trim()))) {
      params.delete(key);
    }
  }
  const checkout = params.get('checkout') === 'nome_social';
  const next = new URL(checkout ? publicCheckoutHref(entry.href) : harmonyHref(entry) + '#' + section, url);
  const touch = !ambiguous && paidTouchFromSearch(entry.search);
  if (touch) {
    next.searchParams.set('utm_id', touch.campaign_id);
    if (touch.ad_id) next.searchParams.set('ad_id', touch.ad_id);
    if (touch.gclid) next.searchParams.set('gclid', touch.gclid);
    if (touch.fbclid) next.searchParams.set('fbclid', touch.fbclid);
  }
  return next.pathname + next.search + next.hash;
}

export function legacyProductRedirect(url: URL, section: Section) {
  const location = legacyProductUrl(url, section);
  const checkout = location.startsWith('/precos?');
  const headers = new Headers({ Location: location });
  if (checkout || url.search) headers.set('Cache-Control', 'private, no-store');
  return new Response(null, { status: checkout ? 302 : 301, headers });
}
