import { publicCheckoutHref } from './public-checkout';
import { withAuthUtm } from './utm';
import { withLinkedCoupon } from '../../shared/checkout-coupon-link';

export function harmonyHref(url: URL) {
  return withAuthUtm(withLinkedCoupon('/harmonizacao', url.searchParams), url.href);
}

export function legacyProductUrl(url: URL, section: 'meu-nome-atual' | 'nome-artistico' | 'nome-do-bebe') {
  if (url.searchParams.get('checkout') === 'nome_social') return publicCheckoutHref(url.href);
  return '/harmonizacao' + url.search + '#' + section;
}
