import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { checkoutAuthHref, hasCheckoutPrice, publicCheckoutHref, withCurrentOfferFaq } from './public-checkout';

test('oferta pública funciona sem conta e só transporta cupom e UTMs permitidos', () => {
  assert.equal(
    publicCheckoutHref('https://site.test/?checkout=nome_social&coupon=test-10&utm_source=campanha&redirect=https://external.test'),
    '/precos?checkout=nome_social&cupom=TEST-10&utm_source=campanha#oferta',
  );
});

test('cadastro e login preservam o checkout do SKU único sem aceitar redirect externo', () => {
  const current = 'https://site.test/precos?checkout=nome_social&cupom=teste&utm_campaign=dezembro';
  for (const action of ['login', 'cadastro'] as const) {
    const auth = new URL(checkoutAuthHref(action, current), 'https://site.test');
    assert.equal(auth.pathname, `/auth/${action}`);
    assert.equal(auth.searchParams.get('redirect'), '/precos?checkout=nome_social&cupom=TESTE&utm_campaign=dezembro#oferta');
    assert.equal(auth.searchParams.get('utm_campaign'), 'dezembro');
  }
});

test('checkout não abre com preço indisponível, zero ou inválido', () => {
  for (const value of [undefined, null, 0, -1, NaN, Infinity, 1.2]) assert.equal(hasCheckoutPrice(value), false);
  assert.equal(hasCheckoutPrice(9800), true);
});

test('FAQ lista os três caminhos do mesmo preço sem repetir o preço estático do banco', () => {
  const original = [{ question: 'Quais são os preços de cada produto?', answer: '', answer_html: 'Tabela desatualizada' }];
  const [faq] = withCurrentOfferFaq(original, 10425);
  assert.match(faq.answer_html!, /R\$\s*104,25/);
  assert.match(faq.answer_html!, /Nome Social, Nome Artístico ou Nome do Bebê/);
  assert.match(faq.answer_html!, /precos#oferta/);
  assert.doesNotMatch(withCurrentOfferFaq(original, 0)[0].answer_html!, /R\$\s*0/);
  assert.equal(original[0].answer_html, 'Tabela desatualizada');
});
