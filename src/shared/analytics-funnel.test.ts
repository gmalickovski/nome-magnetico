import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventoLevaCaminho, parseChatCaminho } from './analytics-funnel.js';

test('caminho aceita só a lista fechada', () => {
  assert.equal(parseChatCaminho('bebe'), 'bebe');
  assert.equal(parseChatCaminho('Maria da Silva'), undefined);
  assert.equal(parseChatCaminho(undefined), undefined);
});

test('caminho entra só em eventos do funil', () => {
  for (const e of ['chat_completed', 'suggestions_shown', 'nm_paywall_shown', 'begin_checkout', 'checkout_viewed']) {
    assert.ok(eventoLevaCaminho(e), e);
  }
  for (const e of ['blog_view', 'cta_hero_click', 'pdf_downloaded']) assert.ok(!eventoLevaCaminho(e), e);
});
