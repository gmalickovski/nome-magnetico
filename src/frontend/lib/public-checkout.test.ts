import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { checkoutEntry, checkoutAuthHref, hasCheckoutPrice, publicCheckoutHref, withCurrentOfferFaq } from './public-checkout';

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
  const original = [{ slug: 'quais-sao-os-precos', question: 'Texto alterado pelo editor', answer: '', answer_html: 'Tabela desatualizada' }];
  const [faq] = withCurrentOfferFaq(original, 10425);
  assert.match(faq.answer_html!, /R\$\s*104,25/);
  assert.match(faq.answer, /R\$\s*104,25/);
  assert.equal(withCurrentOfferFaq([faq], 14500)[0].question, faq.question);
  assert.match(faq.answer_html!, /Meu nome atual, Nome Artístico ou Nome do Bebê/);
  assert.match(faq.answer_html!, /precos#oferta/);
  assert.doesNotMatch(withCurrentOfferFaq(original, 0)[0].answer_html!, /R\$\s*0/);
  assert.equal(original[0].answer_html, 'Tabela desatualizada');
});

test('FAQ de preço não sobrescreve outro slug com o mesmo título', () => {
  const item = { slug: 'outro-item', question: 'Quais são os preços de cada produto?', answer: 'Não alterar' };
  assert.deepEqual(withCurrentOfferFaq([item], 10425), [item]);
});

test('a oferta só abre automaticamente após decisão prévia, inclusive recusa', () => {
  const url = 'https://site.test/precos?checkout=nome_social&cupom=TESTE&utm_source=google&utm_medium=cpc&utm_id=123456&gclid=fixture1234#oferta';
  for (const decision of [null, '', 'invalid', 'essential', 'all']) {
    const entry = checkoutEntry(url, 'nome_social', decision);
    assert.equal(entry?.autoOpen, decision === 'essential' || decision === 'all');
    assert.equal(entry?.href, '/precos?cupom=TESTE&utm_source=google&utm_medium=cpc&utm_id=123456&gclid=fixture1234#oferta');
    assert.equal(checkoutEntry(new URL(entry!.href, url).href, 'nome_social', 'all'), null);
  }
  assert.equal(checkoutEntry(url, 'outro', 'all'), null);
});
