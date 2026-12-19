import { withLinkedCoupon } from '../../shared/checkout-coupon-link';
import { formatBRLDisplayFromCents } from '../../shared/format-brl-cents';
import { withAuthUtm } from './utm';

export const PUBLIC_OFFER_PATH = '/precos?checkout=nome_social';

export function publicCheckoutHref(currentUrl: string): string {
  const current = new URL(currentUrl);
  return withAuthUtm(withLinkedCoupon(PUBLIC_OFFER_PATH, current.searchParams), current.href) + '#oferta';
}

export function checkoutAuthHref(action: 'login' | 'cadastro', currentUrl: string): string {
  const intent = publicCheckoutHref(currentUrl);
  const params = new URLSearchParams({ redirect: intent });
  return withAuthUtm(`/auth/${action}?${params.toString()}`, currentUrl);
}

export function hasCheckoutPrice(cents: number | null | undefined): boolean {
  return typeof cents === 'number' && Number.isSafeInteger(cents) && cents > 0;
}

export const OFFER_FAQ_SLUG = 'quais-sao-os-precos';

export function withCurrentOfferFaq<T extends { slug?: string | null; question: string; answer: string; answer_html?: string | null }>(
  items: T[],
  cents: number | null | undefined,
): T[] {
  return items.map(item => {
    if (item.slug !== OFFER_FAQ_SLUG && (item.slug || item.question.trim() !== 'Quais são os preços de cada produto?')) return item;
    const price = hasCheckoutPrice(cents) ? ` por ${formatBRLDisplayFromCents(cents!)}` : '';
    const answer = `Há um único plano, com pagamento único${price}, sem mensalidade. No chat, escolha Meu nome atual, Nome Artístico ou Nome do Bebê. O preço é o mesmo para os três caminhos.`;
    return {
      ...item,
      question: 'Quanto custa a análise completa?',
      answer,
      answer_html: `<p>${answer}</p><p><a href="/precos#oferta">Veja o preço atual e como começar</a>.</p>`,
    };
  });
}
