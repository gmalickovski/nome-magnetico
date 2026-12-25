import assert from 'node:assert/strict';
import { beforeEach, describe, it, mock } from 'node:test';
import { resolveCheckoutDistinctId, sanitizePostHogSessionId } from '../../backend/analytics/posthog-server';
import { createRenewalIntent, resolveRenewalIntent } from '../../backend/payments/renewal-intent';
import { COUPON_ACCOUNT_INELIGIBLE, type HqCouponValidation } from '../../backend/payments/promo-math';

type ProfileRow = {
  role: 'user' | 'admin';
  is_test: boolean;
  test_ends_at: string | null;
};

let profile: ProfileRow = { role: 'user', is_test: false, test_ends_at: null };
let hasActiveProductSubscription = false;
let ownedAnalysisId: string | null = null;
const testCheckoutCalls: unknown[] = [];
const notifyCalls: { event: string; payload: Record<string, unknown> }[] = [];
const stripeSessionCalls: Record<string, unknown>[] = [];
let allowStripeSession = false;
let couponValidation: HqCouponValidation | null = null;
const routeReports: { fluxo: string; message: string; extra: Record<string, unknown> }[] = [];
const generalCaptures: unknown[] = [];
let promotionActive = false;
let promotionFailure = false;
let catalogAvailable = true;
let availableReservation: string | null = null;
const releasedReservations: string[] = [];

function profileFrom() {
  const builder = {
    select() {
      return builder;
    },
    eq() {
      return builder;
    },
    single() {
      return Promise.resolve({ data: profile, error: null });
    },
  };
  return builder;
}

function analysesFrom() {
  let queriedId = '';
  let queriedUser = '';
  const builder = {
    select() {
      return builder;
    },
    eq(col: string, val: string) {
      if (col === 'id') queriedId = val;
      if (col === 'user_id') queriedUser = val;
      return builder;
    },
    maybeSingle() {
      if (ownedAnalysisId && queriedId === ownedAnalysisId && queriedUser === 'user-1') {
        return Promise.resolve({ data: { id: ownedAnalysisId }, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    },
  };
  return builder;
}

function chatChoicesFrom() {
  return {
    upsert() {
      return Promise.resolve({ data: null, error: null });
    },
  };
}

mock.module('../../backend/db/supabase', {
  namedExports: {
    supabase: {
      async rpc(name: string) {
        assert.equal(name, 'nm_paid_checkout_snapshot');
        return { data: 'snapshot', error: null };
      },
      from(table: string) {
        if (table === 'promotions') {
          const query = {
            select() { return query; }, eq() { return query; }, lte() { return query; },
            gt() { return query; }, order() { return query; }, limit() { return query; },
            abortSignal(signal: AbortSignal) { assert.ok(signal); return query; },
            async maybeSingle() {
              if (promotionFailure) throw new DOMException('Tempo esgotado', 'TimeoutError');
              return { error: null, data: promotionActive ? { id: 'promo', name: 'Teste',
                product_types: ['nome_social'], discount_type: 'percent', discount_value: 40,
                ends_at: '2099-12-31T00:00:00Z' } : null };
            },
          };
          return query;
        }
        if (table === 'profiles') return profileFrom();
        if (table === 'analyses') return analysesFrom();
        if (table === 'chat_checkout_choices') return chatChoicesFrom();
        throw new Error(`unexpected table ${table}`);
      },
    },
  },
});

mock.module('../../backend/db/subscriptions', {
  namedExports: {
    hasActiveProductSubscription: async () => hasActiveProductSubscription,
  },
});

mock.module('../../backend/payments/test-checkout-success', {
  namedExports: {
    processTestCheckoutSuccess: async (args: unknown) => {
      testCheckoutCalls.push(args);
    },
  },
});

mock.module('../../backend/notifications/notify', {
  namedExports: {
    notify: async (event: string, payload: Record<string, unknown>) => {
      notifyCalls.push({ event, payload });
      return true;
    },
  },
});

mock.module('../../backend/payments/stripe', {
  namedExports: {
    createCheckoutSession: async (params: Record<string, unknown>) => {
      if (!allowStripeSession) {
        throw new Error('stripe should not run in these tests');
      }
      stripeSessionCalls.push(params);
      return { url: 'https://checkout.stripe.com/pay/cs_test_123', id: 'cs_test_123' };
    },
  },
});

mock.module('../../backend/pricing/product-prices-db', {
  namedExports: {
    fetchProductPriceMap: async () => new Map(catalogAvailable ? [['nome_social', {
      product_type: 'nome_social', base_cents: 9700, min_cents: 2000, is_active: true, label: 'Teste',
    }]] : []),
    fallbackRow: () => assert.fail('Checkout não deve usar preço de reserva'),
  },
});

mock.module('../../backend/payments/coupon-reservations', {
  namedExports: {
    reserveCouponUse: async () => {
      const id = availableReservation;
      availableReservation = null;
      return id;
    },
    releaseCouponReservation: async (id: string) => { releasedReservations.push(id); },
  },
});

mock.module('../../backend/payments/prices', {
  namedExports: {
    effectiveResultToPriceInfo: (effective: unknown) => effective,
    validateAccessCoupon: async () => couponValidation,
  },
});


mock.module('../../backend/analytics/posthog-server', {
  namedExports: {
    captureServerEvent: async () => {},
    resolveCheckoutDistinctId,
    sanitizePostHogSessionId,
  },
});

mock.module('../../backend/utils/error-logger', {
  namedExports: {
    logError: async () => {},
  },
});

mock.module('../../sentry/fluxo', {
  namedExports: {
    captureFluxoException: (...args: unknown[]) => { generalCaptures.push(args); },
    reportRouteError: (fluxo: string, error: Error, extra: Record<string, unknown>) => {
      routeReports.push({ fluxo, message: error.message, extra });
    },
  },
});

mock.module('../../utils/public-url', {
  namedExports: {
    getPublicBaseUrl: () => 'https://www.nomemagnetico.com.br',
  },
});

const { createCheckoutResponse } = await import('./create-checkout');

function post(body: object, userOverrides: { email_confirmed_at?: string | null } = {}, cookie = '') {
  return createCheckoutResponse({
    request: new Request('http://localhost/api/create-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify(body),
    }),
    user: {
      id: 'user-1',
      email: 'buyer@example.com',
      email_confirmed_at:
        'email_confirmed_at' in userOverrides
          ? userOverrides.email_confirmed_at
          : '2026-10-01T00:00:00.000Z',
    },
    url: new URL('http://localhost/api/create-checkout'),
  });
}

describe('create-checkout · DEV-239', () => {
  beforeEach(() => {
    profile = { role: 'user', is_test: false, test_ends_at: null };
    hasActiveProductSubscription = false;
    ownedAnalysisId = null;
    allowStripeSession = false;
    couponValidation = null;
    routeReports.length = 0;
    generalCaptures.length = 0;
    promotionActive = false;
    promotionFailure = false;
    catalogAvailable = true;
    availableReservation = null;
    releasedReservations.length = 0;
    testCheckoutCalls.length = 0;
    notifyCalls.length = 0;
    stripeSessionCalls.length = 0;
  });

  it('falha de promoção sem cupom cobra a tabela confirmada', async () => {
    promotionFailure = true;
    allowStripeSession = true;
    assert.equal((await post({ product_type: 'nome_social' })).status, 200);
    assert.equal(stripeSessionCalls[0].unitAmount, 9700);
    assert.deepEqual(routeReports, []);
    assert.deepEqual(generalCaptures, []);
  });

  it('falha de promoção com cupom bloqueia a sessão', async () => {
    promotionFailure = true;
    allowStripeSession = true;
    couponValidation = { valid: true, discountPercent: 10 };
    const res = await post({ product_type: 'nome_social', couponCode: 'TESTE' });
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: 'Não foi possível validar o cupom. Tente novamente.' });
    assert.equal(stripeSessionCalls.length, 0);
    assert.deepEqual(generalCaptures, []);
    assert.deepEqual(routeReports, [{
      fluxo: 'checkout',
      message: 'checkout_price_calculation_failed',
      extra: { rota: '/api/create-checkout', fase: 'calcular_preco', produto: 'nome_social', status_http: 503 },
    }]);
  });

  it('renovação com código ignora o desconto e usa a tabela', async () => {
    promotionFailure = true;
    allowStripeSession = true;
    assert.equal((await post({ product_type: 'nome_social', renewal: true, couponCode: 'TESTE' })).status, 200);
    assert.equal(stripeSessionCalls[0].unitAmount, 9700);
    assert.equal(stripeSessionCalls[0].couponCode, undefined);
  });

  it('mantém o contexto validado no retorno do Stripe sem aceitar URL ou token da entrada', async () => {
    allowStripeSession = true;
    const secret = 'dev473-fixture-only';
    const anchor = {
      id: 'aaaaaaaa-1111-4444-9999-aaaaaaaaaaaa',
      product_type: 'nome_social',
      ends_at: '2026-12-23T12:00:00Z',
      refunded_at: null,
    };
    const token = createRenewalIntent(anchor, 'd-7', secret)!;
    // Um token da URL externa ao fluxo validado não substitui o contexto do servidor.
    const url = new URL('https://example.test/app/renovar?etapa=d-7&r=descartar&next=https://fora.test');
    const response = await createCheckoutResponse({
      request: new Request(url, { method: 'POST' }),
      user: { id: 'user-1', email: 'buyer@example.com', email_confirmed_at: '2026-10-01T00:00:00Z' },
      url,
      renewal: true,
      productType: 'nome_social',
      etapa: 'd-7',
      validatedRenewalToken: token,
    });
    assert.equal(response.status, 200);
    assert.equal(stripeSessionCalls[0].cancelUrl, `https://www.nomemagnetico.com.br/app/renovar?etapa=d-7&r=${token}`);
    const query = new URL(String(stripeSessionCalls[0].cancelUrl)).searchParams;
    const getOwnedAnchor = async (id: string) => id === anchor.id ? anchor : null;
    const resolveReturn = (replaced: boolean) => resolveRenewalIntent({
      query, getOwnedAnchor, hasReplacement: async () => replaced,
    }, secret);
    assert.deepEqual(await resolveReturn(false), { kind: 'eligible', productType: 'nome_social', etapa: 'd-7', token });
    assert.deepEqual(await resolveReturn(true), { kind: 'renewed' });
    assert.equal(stripeSessionCalls.length, 1);
  });

  it('mantém o retorno neutro de renovação sem contexto validado e não altera compra nova', async () => {
    allowStripeSession = true;
    assert.equal((await post({ product_type: 'nome_social', renewal: true, etapa: 'd-7', r: 'sem-validar', validatedRenewalToken: 'sem-validar' })).status, 200);
    assert.equal(stripeSessionCalls[0].cancelUrl, 'https://www.nomemagnetico.com.br/app/renovar?etapa=d-7');
    assert.equal((await post({ product_type: 'nome_social' })).status, 200);
    assert.equal(stripeSessionCalls[1].cancelUrl, 'https://www.nomemagnetico.com.br/comprar?checkout=cancel');
  });

  it('comprador real com produto ativo retorna 409 already_active', async () => {
    hasActiveProductSubscription = true;

    const res = await post({ product_type: 'nome_social' });
    const data = await res.json();

    assert.equal(res.status, 409);
    assert.equal(data.code, 'already_active');
    assert.equal(testCheckoutCalls.length, 0);
    assert.deepEqual(routeReports, []);
    assert.deepEqual(generalCaptures, []);
  });

  it('cookie antigo não recupera anúncios revogados nem duplica GA4 quando há snapshot', async (t) => {
    const old = process.env.PAID_ATTRIBUTION_ENABLED;
    process.env.PAID_ATTRIBUTION_ENABLED = '1';
    t.after(() => {
      if (old === undefined) delete process.env.PAID_ATTRIBUTION_ENABLED;
      else process.env.PAID_ATTRIBUTION_ENABLED = old;
    });
    allowStripeSession = true;
    const cookie = 'nm-paid-visitor=72a13dcc-8aa2-4217-a345-06bb269c4c82; _ga=GA1.1.12.34';
    for (const [analytics_consent, ads_consent] of [[false, true], [true, false], [true, true]]) {
      assert.equal((await post({ product_type: 'nome_social', analytics_consent, ads_consent }, {}, cookie)).status, 200);
    }
    assert.deepEqual(stripeSessionCalls.map((call) => call.paidAttributionRef), [undefined, undefined, 'snapshot']);
    assert.deepEqual(stripeSessionCalls.map((call) => call.gaClientId), [undefined, '12.34', undefined]);
  });

  it('checkout sem snapshot preserva identidade GA4 apenas com consentimento explícito e cookie válido', async () => {
    allowStripeSession = true;
    const body = { product_type: 'nome_social' };
    for (const [consent, cookie] of [[true, '_ga=GA1.1.12.34'], [undefined, '_ga=GA1.1.12.34'], [true, '_ga=%ZZ'], [true, '']] as const) {
      assert.equal((await post({ ...body, analytics_consent: consent }, {}, cookie)).status, 200);
    }
    assert.deepEqual(stripeSessionCalls.map((call) => call.gaClientId), ['12.34', undefined, undefined, undefined]);
    assert.deepEqual(stripeSessionCalls.map((call) => call.gaAnalyticsConsent), [true, false, false, false]);
  });

  it('DEV-276: só encaminha distinct_id e sessão ao Stripe com consentimento', async () => {
    allowStripeSession = true;
    const id = '019af9f2-48f0-7a88-9a68-3c0202feb366';
    const body = { product_type: 'nome_social', ph_distinct_id: 'visitor', ph_session_id: id };
    assert.equal((await post(body)).status, 200);
    assert.equal(stripeSessionCalls[0].phDistinctId, undefined);
    assert.equal(stripeSessionCalls[0].phSessionId, undefined);

    assert.equal((await post({ ...body, ph_analytics_consent: true })).status, 200);
    assert.equal(stripeSessionCalls[1].phDistinctId, 'visitor');
    assert.equal(stripeSessionCalls[1].phSessionId, id);
    assert.equal((await post({ ...body, ph_session_id: 'a'.repeat(201) })).status, 400);
  });

  it('retorna o motivo da inelegibilidade e impede criar a sessão Stripe', async () => {
    couponValidation = { valid: false, error: COUPON_ACCOUNT_INELIGIBLE };
    allowStripeSession = true;

    const res = await post({ product_type: 'nome_social', couponCode: 'CUPOM-TESTE' });

    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, COUPON_ACCOUNT_INELIGIBLE);
    assert.equal(stripeSessionCalls.length, 0);
    assert.deepEqual(routeReports, []);
    assert.deepEqual(generalCaptures, []);
  });

  it('impede criar checkout com cupom quando a validação fica indisponível', async () => {
    allowStripeSession = true;

    const res = await post({ product_type: 'nome_social', couponCode: 'CUPOM-TESTE' });

    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: 'Não foi possível validar o cupom. Tente novamente.' });
    assert.equal(stripeSessionCalls.length, 0);
    assert.deepEqual(generalCaptures, []);
    assert.deepEqual(routeReports, [{
      fluxo: 'checkout',
      message: 'checkout_coupon_validation_unavailable',
      extra: { rota: '/api/create-checkout', fase: 'validar_cupom', produto: 'nome_social', status_http: 503 },
    }]);
  });

  it('DEV-447: reporta exatamente uma falha sanitizada de preço sem criar sessão', async () => {
    allowStripeSession = true;
    catalogAvailable = false;

    const res = await post({ product_type: 'nome_social' });

    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: 'Não foi possível calcular o preço. Tente novamente.' });
    assert.equal(stripeSessionCalls.length, 0);
    assert.deepEqual(generalCaptures, []);
    assert.deepEqual(routeReports, [{
      fluxo: 'checkout',
      message: 'checkout_price_calculation_failed',
      extra: { rota: '/api/create-checkout', fase: 'calcular_preco', produto: 'nome_social', status_http: 503 },
    }]);
  });

  it('DEV-268: somente o pedido que reservou o cupom abre uma sessão Stripe', async () => {
    couponValidation = { valid: true, discountPercent: 10, accessCodeId: 'code-1', code: 'CUPOM-TESTE' };
    availableReservation = 'reservation-1';
    allowStripeSession = true;
    const body = { product_type: 'nome_social', couponCode: 'CUPOM-TESTE' };

    const orders = await Promise.all([post(body), post(body)]);

    assert.deepEqual(orders.map((order) => order.status).sort(), [200, 409]);
    assert.equal(stripeSessionCalls.length, 1);
    assert.equal(stripeSessionCalls[0].couponReservationId, 'reservation-1');
    assert.deepEqual(releasedReservations, []);
  });

  it('DEV-268: libera a reserva quando a abertura da sessão falha', async () => {
    couponValidation = { valid: true, discountPercent: 10, accessCodeId: 'code-1', code: 'CUPOM-TESTE' };
    availableReservation = 'reservation-1';

    const res = await post({ product_type: 'nome_social', couponCode: 'CUPOM-TESTE' });

    assert.equal(res.status, 500);
    assert.deepEqual(releasedReservations, ['reservation-1']);
  });

  it('DEV-268: não reserva o cupom quando a promoção vence', async () => {
    couponValidation = { valid: true, discountPercent: 10, accessCodeId: 'code-1', code: 'CUPOM-TESTE' };
    promotionActive = true;
    availableReservation = 'reservation-1';
    allowStripeSession = true;

    const res = await post({ product_type: 'nome_social', couponCode: 'CUPOM-TESTE' });

    assert.equal(res.status, 200);
    assert.equal(availableReservation, 'reservation-1');
    assert.equal(stripeSessionCalls[0].couponCode, undefined);
  });

  it('perfil is_test sem assinatura ativa usa bypass test e não chama Stripe', async () => {
    profile = { role: 'user', is_test: true, test_ends_at: null };
    hasActiveProductSubscription = false;

    const res = await post({ product_type: 'nome_social' });
    const data = await res.json();

    assert.equal(res.status, 200);
    assert.equal(data.bypass, true);
    assert.equal(testCheckoutCalls.length, 1);
    assert.equal(notifyCalls.some((c) => c.event === 'admin.new_payment'), false);
  });

  it('e-mail não confirmado retorna 403 email_not_confirmed', async () => {
    const res = await post({ product_type: 'nome_social' }, { email_confirmed_at: null });
    const data = await res.json();

    assert.equal(res.status, 403);
    assert.equal(data.error, 'email_not_confirmed');
    assert.equal(testCheckoutCalls.length, 0);
  });

  it('perfil is_test com assinatura test ativa retorna 409', async () => {
    profile = { role: 'user', is_test: true, test_ends_at: null };
    hasActiveProductSubscription = true;

    const res = await post({ product_type: 'nome_social' });
    const data = await res.json();

    assert.equal(res.status, 409);
    assert.equal(data.code, 'already_active');
    assert.equal(testCheckoutCalls.length, 0);
  });

  it('DEV-261: repassa chosen_signature, analysis_id validado, source e successUrl com resume=1 sem forçar brevo', async () => {
    allowStripeSession = true;
    ownedAnalysisId = '550e8400-e29b-41d4-a716-446655440000';

    const res = await post({
      product_type: 'nome_social',
      chosen_signature: '  Maria Clara Luz  ',
      analysis_id: ownedAnalysisId,
      source: 'card_pdf',
      utm_source: 'app_chat',
      utm_campaign: 'card_pdf',
    });
    const data = await res.json();

    assert.equal(res.status, 200);
    assert.equal(data.url, 'https://checkout.stripe.com/pay/cs_test_123');
    assert.equal(stripeSessionCalls.length, 1);
    const call = stripeSessionCalls[0];
    assert.equal(call.chosenSignature, 'Maria Clara Luz');
    assert.equal(call.analysisId, ownedAnalysisId);
    assert.equal(call.source, 'card_pdf');
    assert.equal(call.utmSource, undefined);
    assert.equal(call.utmCampaign, undefined);
    assert.equal(call.utmMedium, undefined);
    assert.equal(
      call.successUrl,
      'https://www.nomemagnetico.com.br/app?checkout=success&produto=nome_social&resume=1'
    );
  });

  it('DEV-341: mantém a campanha de entrada real em uma compra iniciada pelo chat', async () => {
    allowStripeSession = true;
    const res = await post({
      product_type: 'nome_social',
      source: 'paywall_free',
      utm_source: 'qa_dev341',
      utm_campaign: 'origem',
    });

    assert.equal(res.status, 200);
    assert.equal(stripeSessionCalls[0].source, 'paywall_free');
    assert.equal(stripeSessionCalls[0].utmSource, 'qa_dev341');
    assert.equal(stripeSessionCalls[0].utmCampaign, 'origem');
  });

  it('DEV-261: descarta analysis_id que não pertence ao usuário sem falhar o checkout', async () => {
    allowStripeSession = true;
    ownedAnalysisId = '550e8400-e29b-41d4-a716-446655440000';

    const res = await post({
      product_type: 'nome_social',
      chosen_signature: 'Maria Clara Luz',
      analysis_id: '11111111-2222-4333-8444-555555555555',
      source: 'paywall_free',
    });

    assert.equal(res.status, 200);
    assert.equal(stripeSessionCalls.length, 1);
    const call = stripeSessionCalls[0];
    assert.equal(call.analysisId, undefined);
    assert.equal(call.chosenSignature, 'Maria Clara Luz');
    assert.equal(call.source, 'paywall_free');
  });

  it('DEV-261: rejeita chosen_signature acima de 80 caracteres', async () => {
    const res = await post({
      product_type: 'nome_social',
      chosen_signature: 'X'.repeat(81),
    });
    assert.equal(res.status, 400);
  });
  it('POST nativo de renovação aceita SDK pronto consentido sem confiar em produto ou bloquear quando o SDK falta', async () => {
    allowStripeSession = true;
    const id = '019af9f2-48f0-7a88-9a68-3c0202feb366';
    const request = (fields: Record<string, string>) => createCheckoutResponse({
      request: new Request('http://localhost/app/renovar', { method: 'POST', body: new URLSearchParams(fields) }),
      user: { id: 'user-1', email: 'buyer@example.test', email_confirmed_at: '2026-10-01T00:00:00.000Z' },
      url: new URL('http://localhost/app/renovar'),
      renewal: true,
      productType: 'nome_social',
    });
    for (const fields of [
      { ph_analytics_consent: '1', ph_distinct_id: 'visitor', ph_session_id: id, product_type: 'nome_bebe' },
      {},
      { ph_distinct_id: 'visitor', ph_session_id: id },
      { ph_analytics_consent: '1', ph_distinct_id: 'fixture@example.test', ph_session_id: id },
    ]) assert.equal((await request(fields as Record<string, string>)).status, 200);
    assert.deepEqual(stripeSessionCalls.map((c) => c.phDistinctId), ['visitor', undefined, undefined, undefined]);
    assert.deepEqual(stripeSessionCalls.map((c) => c.phSessionId), [id, undefined, undefined, undefined]);
    assert.ok(stripeSessionCalls.every((c) => c.productType === 'nome_social' && c.purchaseKind === 'renewal'));
  });
  it('renovação nativa preserva GA4 quando consentido mesmo sem SDK PostHog, com a flag ligada ou desligada', async () => {
    allowStripeSession = true;
    const previous = process.env.PAID_ATTRIBUTION_ENABLED;
    try {
      for (const flag of ['0', '1']) {
        process.env.PAID_ATTRIBUTION_ENABLED = flag;
        const base = stripeSessionCalls.length;
        for (const [consent, cookie] of [['1', '_ga=GA1.1.12.34'], ['0', '_ga=GA1.1.12.34'], ['1', '_ga=%ZZ'], [null, '_ga=GA1.1.12.34']] as const) {
          const body = new URLSearchParams();
          if (consent !== null) body.set('analytics_consent', consent);
          const response = await createCheckoutResponse({
            request: new Request('http://localhost/app/renovar', { method: 'POST', headers: { cookie }, body }),
            user: { id: 'user-1', email: 'buyer@example.test', email_confirmed_at: '2026-10-01T00:00:00.000Z' },
            url: new URL('http://localhost/app/renovar'),
            renewal: true,
            productType: 'nome_social',
          });
          assert.equal(response.status, 200);
        }
        const writes = stripeSessionCalls.slice(base);
        assert.deepEqual(writes.map((v) => v.gaClientId), ['12.34', undefined, undefined, undefined]);
        assert.deepEqual(writes.map((v) => v.gaAnalyticsConsent), [true, false, false, false]);
        assert.ok(writes.every((v) => !v.phDistinctId && !v.paidAttributionRef && v.purchaseKind === 'renewal'));
      }
    } finally {
      if (previous === undefined) delete process.env.PAID_ATTRIBUTION_ENABLED;
      else process.env.PAID_ATTRIBUTION_ENABLED = previous;
    }
  });

});
