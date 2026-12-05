import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FLUXOS, buildRouteErrorScope, fluxoForPath, toReportableError } from './fluxo';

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

describe('fluxoForPath (DEV-379)', () => {
  it('cobre os fluxos do produto', () => {
    assert.equal(fluxoForPath('/api/regenerate-suggestions'), 'nomes_dia_a_dia');
    assert.equal(fluxoForPath('/api/artistic-names'), 'nomes_artistico');
    assert.equal(fluxoForPath('/api/baby-names'), 'nomes_bebe');
    for (const p of ['/api/decide-live', '/api/adaptive-interview', '/api/evaluate-name', '/api/score-live', '/api/chat-reading-summary']) {
      assert.equal(fluxoForPath(p), 'questionario', p);
    }
    assert.equal(fluxoForPath('/api/generate-pdf'), 'pdf');
    assert.equal(fluxoForPath('/api/download-pdf'), 'pdf');
    assert.equal(fluxoForPath('/api/analysis-status'), 'painel_analise');
    assert.equal(fluxoForPath('/api/chat-resume'), 'painel_analise');
    assert.equal(fluxoForPath('/api/chat-resume/mark-pdf'), 'painel_analise');
    assert.equal(fluxoForPath('/api/analyses/checklist'), 'painel_analise');
    assert.equal(fluxoForPath('/app/analises'), 'painel_analise');
    assert.equal(fluxoForPath('/api/internal/ai-polish'), 'ia');
    assert.equal(fluxoForPath('/api/request-refund'), 'conta');
    assert.equal(fluxoForPath('/api/user/account'), 'conta');
    assert.equal(fluxoForPath('/api/auth/register'), 'conta');
    assert.equal(fluxoForPath('/api/ops/users/123'), 'ops');
    assert.equal(fluxoForPath('/api/admin/save-analysis'), 'ops');
  });

  it('não confunde prefixos parecidos', () => {
    assert.equal(fluxoForPath('/api/users'), undefined);
    assert.equal(fluxoForPath('/api/authx'), undefined);
    assert.equal(fluxoForPath('/api/opsx'), undefined);
    assert.equal(fluxoForPath('/api/generate-pdfs'), undefined);
  });
});

describe('buildRouteErrorScope', () => {
  it('monta tags com fluxo, rota, caminho, produto, fase e status', () => {
    const { tags, extra } = buildRouteErrorScope('nomes_bebe', {
      rota: '/api/baby-names',
      caminho: 'bebe',
      productType: 'nome_social',
      fase: 'calculo',
      analysisId: '7b0c3c9e-1111-2222-3333-444455556666',
      status: 500,
    });
    assert.deepEqual(tags, {
      fluxo: 'nomes_bebe',
      rota: '/api/baby-names',
      caminho: 'bebe',
      product_type: 'nome_social',
      fase: 'calculo',
      http_status: '500',
    });
    assert.deepEqual(extra, { registro_id: '7b0c3c9e-1111-2222-3333-444455556666' });
  });

  it('descarta chaves sensíveis, textos longos e valores não escalares', () => {
    const { extra } = buildRouteErrorScope('pdf', {
      extra: {
        email: 'a@b.com',
        nome_completo: 'Maria',
        data_nascimento: '2000-01-01',
        tentativas: 2,
        ok: false,
        motivo: 'x'.repeat(500),
        provedor: 'groq',
        vazio: null,
        // @ts-expect-error valor não escalar
        objeto: { a: 1 },
      },
    });
    assert.deepEqual(extra, { tentativas: 2, ok: false, provedor: 'groq', vazio: null });
  });

  it('ignora tag com espaço ou texto livre', () => {
    const { tags } = buildRouteErrorScope('questionario', { caminho: 'Maria da Silva', fase: 'ok' });
    assert.deepEqual(tags, { fluxo: 'questionario', fase: 'ok' });
  });

  it('a chave registro_id escapa do filtro de "analys" do scrub', () => {
    assert.equal(/analys|an[aá]lise/i.test('registro_id'), false);
  });

  it('todo fluxo listado é aceito', () => {
    for (const f of FLUXOS) assert.equal(buildRouteErrorScope(f).tags.fluxo, f);
  });
});

describe('toReportableError', () => {
  it('mantém Error e converte objeto do Supabase', () => {
    const e = new Error('x');
    assert.equal(toReportableError(e), e);
    const conv = toReportableError({ code: '57014', message: 'timeout' });
    assert.ok(conv instanceof Error);
    assert.equal(conv.message, '57014: timeout');
    assert.equal(toReportableError('falhou').message, 'falhou');
    assert.equal(toReportableError(undefined).message, 'erro desconhecido');
  });
});
