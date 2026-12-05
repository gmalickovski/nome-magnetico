import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fluxoForPath, fluxoPorTipoDeErro } from './fluxo';

describe('fluxoForPath', () => {
  it('mapeia os caminhos críticos', () => {
    assert.equal(fluxoForPath('/api/create-checkout'), 'checkout');
    assert.equal(fluxoForPath('/api/stripe-webhook'), 'stripe_webhook');
    assert.equal(fluxoForPath('/api/internal/notify-expiring'), 'notify_expiring');
    assert.equal(fluxoForPath('/api/save-lead'), 'leads');
    assert.equal(fluxoForPath('/obrigado'), 'leads');
    assert.equal(fluxoForPath('/api/analyze'), 'resultado_gratis');
    assert.equal(fluxoForPath('/api/analyze-live'), 'resultado_gratis');
    assert.equal(fluxoForPath('/app/resultado'), 'resultado_gratis');
    assert.equal(fluxoForPath('/app/resultado/abc-123'), 'resultado_gratis');
    assert.equal(fluxoForPath('/api/support/contact'), 'suporte_contato');
  });

  it('aceita barra final e ignora o resto do site', () => {
    assert.equal(fluxoForPath('/api/create-checkout/'), 'checkout');
    assert.equal(fluxoForPath('/app/resultado/'), 'resultado_gratis');
    assert.equal(fluxoForPath('/api/health'), undefined);
    assert.equal(fluxoForPath('/api/create-checkout-session'), undefined);
    assert.equal(fluxoForPath('/app/resultados'), undefined);
    assert.equal(fluxoForPath('/api/analyz'), undefined);
    assert.equal(fluxoForPath('/obrigado/extra'), undefined);
  });
});

describe('fluxoForPath: fluxos novos (DEV-379)', () => {
  it('mapeia os caminhos de nomes', () => {
    assert.equal(fluxoForPath('/api/artistic-names'), 'nomes_artistico');
    assert.equal(fluxoForPath('/api/baby-names'), 'nomes_bebe');
    assert.equal(fluxoForPath('/api/regenerate-suggestions'), 'nomes_dia_a_dia');
    assert.equal(fluxoForPath('/api/recalculate-v3'), 'nomes_dia_a_dia');
  });

  it('mapeia questionário, PDF e painel', () => {
    for (const p of ['decide-live', 'adaptive-interview', 'evaluate-name', 'score-live', 'chat-reading-summary']) {
      assert.equal(fluxoForPath(`/api/${p}`), 'questionario', p);
    }
    for (const p of ['/api/generate-pdf', '/api/download-pdf', '/api/chat-resume/mark-pdf']) {
      assert.equal(fluxoForPath(p), 'pdf', p);
    }
    for (const p of ['/app/analises', '/api/analysis-status', '/api/chat-resume', '/api/analyses/favorite', '/api/delete-analysis']) {
      assert.equal(fluxoForPath(p), 'painel_analise', p);
    }
  });

  it('mapeia conta e ops', () => {
    assert.equal(fluxoForPath('/api/user/account'), 'conta');
    assert.equal(fluxoForPath('/api/auth/register'), 'conta');
    assert.equal(fluxoForPath('/api/request-refund'), 'conta');
    assert.equal(fluxoForPath('/api/ops/users'), 'ops');
    assert.equal(fluxoForPath('/api/internal/support/ingest'), 'ops');
  });

  it('não confunde rotas parecidas', () => {
    assert.equal(fluxoForPath('/api/baby-names-extra'), undefined);
    assert.equal(fluxoForPath('/app/analises-antigas'), undefined);
  });
});

describe('fluxoPorTipoDeErro', () => {
  it('deduz o fluxo do tipo do logError', () => {
    assert.equal(fluxoPorTipoDeErro('pdf_generation'), 'pdf');
    assert.equal(fluxoPorTipoDeErro('ai_timeout'), 'ia');
    assert.equal(fluxoPorTipoDeErro('ai_loop'), 'ia');
    assert.equal(fluxoPorTipoDeErro('checkout_stripe'), 'checkout');
    assert.equal(fluxoPorTipoDeErro('other'), undefined);
  });
});
