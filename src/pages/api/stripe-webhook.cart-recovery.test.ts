import assert from 'node:assert/strict';
import { beforeEach, describe, it, mock } from 'node:test';
import { failedPaymentDeduplicator } from '../../backend/payments/cart-recovery';
import { clearCache } from '../../backend/cache/memo';
import { resolveCheckoutDistinctId } from '../../backend/analytics/posthog-server';
import { scrubSentryEvent } from '../../sentry/scrub';

type StripeEvent = {
  id: string;
  type: string;
  livemode?: boolean;
  created?: number;
  data: { object: Record<string, unknown> };
};

let constructedEvent: StripeEvent;
const gaPurchases: Record<string, unknown>[] = [];
const notifyCalls: { event: string; payload: Record<string, unknown> }[] = [];
const createCheckoutCalls: Record<string, unknown>[] = [];
const posthogCalls: Array<{ event: string; distinctId: string; sessionId?: string; properties: Record<string, unknown> }> = [];
let checkoutSessionUrl: string | null = 'https://checkout.stripe.com/pay/cs_recovery_new';
let hasActiveSubscription = false;
let claimResult: 'claimed' | 'duplicate' | 'error' = 'claimed';
const releaseCalls: Array<{ userId: string; productType: string }> = [];
const fixtureUserId = 'abf00000-0000-4000-8000-000000000001';
let notifyOk = true;
let disputeSubscription: Record<string, unknown> | null = null;
let refundAmount = 0;
let captured: boolean | undefined = true;
let capturedAmount = 9800;
let refundRows: { id: string; amount: number; status: string; charge: string; currency: string }[] = [];
let refundStored = false;
let legacy = false;
let refundsUnavailable = false;
let refundWrites = 0;
const chargebackDeliveries = new Map<string, { token: string; sent: boolean }>();
let chargebackStoreFailure: 'claim' | 'mark' | null = null;
const couponChanges: string[][] = [];
let accessDeliveryOk = true;
const accessEventCalls: string[] = [];
let reservationDbUnavailable = false;
let conversionDbUnavailable = false;
let subscriptionFailure: 'before-write' | 'after-write' | null = null;
let confirmationPreparationFails = false;
const fulfillmentAttempts: string[] = [];
const sentryCalls: Array<{ flow: string; extra?: Record<string, unknown> }> = [];
const chatChoiceWrites: Record<string, unknown>[] = [];
const chatChoices = new Map<unknown, Record<string, unknown>>();
const emailConfirmationCalls: string[] = [];
const paidOrders = new Set<string>();
let deliveryContext: { ads: boolean } | null = null;
const contextReads: unknown[] = [];
const recordedOrders = new Map<string, Record<string, unknown>>();

const profile = {
  email: 'buyer@example.com',
  nome: null as string | null,
  role: 'user' as const,
};

mock.module('../../backend/payments/stripe', {
  namedExports: {
    constructWebhookEvent: () => constructedEvent,
    stripe: {
      charges: { retrieve: async (id: string) => id === 'ch_dev476' ? ({
        id, payment_intent: 'pi_dev476', status: 'succeeded', currency: 'brl',
        captured, amount: 9800, amount_captured: capturedAmount, amount_refunded: refundAmount, refunded: refundAmount === capturedAmount,
      }) : ({ metadata: { product_type: 'nome_bebe', user_id: fixtureUserId } }) },
      refunds: { retrieve: async (id: string) => ({ ...refundRows.find(r => r.id === id), payment_intent: 'pi_dev476' }), async *list() { if (refundsUnavailable) throw new Error('fixture Stripe read failed'); for (const row of refundRows) yield { ...row, payment_intent: 'pi_dev476' }; } },
      paymentIntents: {
        retrieve: async (id: string) => ({
          metadata: { product_type: 'nome_empresa', user_id: fixtureUserId },
          ...(id === 'pi_pix_paid' ? { payment_method: { type: 'pix' } } : {}),
        }),
      },
    },
    createCheckoutSession: async (params: Record<string, unknown>) => {
      createCheckoutCalls.push(params);
      return { url: checkoutSessionUrl, id: 'cs_new_recovery' };
    },
    PRODUCT_NAMES: {
      nome_social: 'Nome Social',
      nome_bebe: 'Nome Bebê',
      nome_empresa: 'Nome Empresa',
    },
  },
});

mock.module('../../backend/db/users', {
  namedExports: {
    getProfile: async () => profile,
  },
});

mock.module('../../backend/db/subscriptions', {
  namedExports: {
    hasActiveSubscription: async () => hasActiveSubscription,
    createSubscription: async ({ stripeSessionId }: { stripeSessionId: string }) => {
      fulfillmentAttempts.push(stripeSessionId);
      if (subscriptionFailure === 'before-write') throw new Error('fixture DB unavailable');
      const created = !paidOrders.has(stripeSessionId);
      paidOrders.add(stripeSessionId);
      if (subscriptionFailure === 'after-write') throw new Error('fixture result lost after write');
      return { subscription: {}, created };
    },
    getSubscriptionByPaymentIntent: async (id: string) => id === 'pi_dev476'
      ? (refundStored ? null : { id: 'sub_dev476', user_id: fixtureUserId, product_type: 'nome_social', payment_provider: 'stripe' })
      : disputeSubscription,
  },
});

mock.module('../../backend/db/cart-recovery-sends', {
  namedExports: {
    claimCartRecoverySend: async () => claimResult,
    releaseCartRecoverySend: async (userId: string, productType: string) => {
      releaseCalls.push({ userId, productType });
    },
  },
});

mock.module('../../backend/db/stripe-chargeback-deliveries', {
  namedExports: {
    claimChargebackDelivery: async (id: string, token: string) => {
      if (chargebackStoreFailure === 'claim') throw new Error('claim unavailable');
      const delivery = chargebackDeliveries.get(id);
      if (delivery) return delivery.sent ? 'sent' : 'busy';
      chargebackDeliveries.set(id, { token, sent: false });
      return 'claimed';
    },
    markChargebackDelivered: async (id: string, token: string) => {
      assert.equal(chargebackDeliveries.get(id)?.token, token);
      if (chargebackStoreFailure === 'mark') throw new Error('mark unavailable');
      chargebackDeliveries.set(id, { token, sent: true });
    },
    releaseChargebackDelivery: async (id: string, token: string) => {
      assert.equal(chargebackDeliveries.get(id)?.token, token);
      chargebackDeliveries.delete(id);
    },
  },
});

mock.module('../../backend/pricing/service', {
  namedExports: {
    getEffectivePriceCore: async () => ({
      final_cents: 9700,
      base_cents: 9700,
      min_cents: 0,
      discountSource: 'none',
    }),
  },
});

mock.module('../../backend/notifications/notify', {
  namedExports: {
    notify: async (event: string, payload: Record<string, unknown>) => {
      notifyCalls.push({ event, payload });
      return notifyOk;
    },
    publishAccessAttributes: async ({event}: {event: string}) => { accessEventCalls.push(event); return accessDeliveryOk; },
  },
});

mock.module('../../backend/analytics/posthog-server', {
  namedExports: {
    captureServerEvent: async (payload: typeof posthogCalls[number]) => { posthogCalls.push(payload); },
    deliverServerEvent: async () => true,
    posthogServerConfigured: () => true,
    posthogEventUuid: () => 'uuid-test',
    resolveCheckoutDistinctId,
  },
});

mock.module('../../backend/analytics/ga4-mp', {
  namedExports: {
    sendGa4Purchase: async (payload: Record<string, unknown>) => { gaPurchases.push(payload); },
  },
});

mock.module('../../backend/analytics/ga4', {
  namedExports: {
    trackPurchaseConfirmed: async () => {},
  },
});

mock.module('../../sentry/fluxo', {
  namedExports: {
    captureFluxoException: (flow: string, _error: unknown, extra?: Record<string, unknown>) => {
      sentryCalls.push({ flow, extra });
    },
  },
});

mock.module('../../backend/db/supabase', {
  namedExports: {
    supabase: {
      from: (table: string) => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: legacy ? null : {
          contract_id: 'sub_dev476', revision: 0, subscriptions: { user_id: fixtureUserId },
        } }) }) }),
        upsert: async (record: Record<string, unknown>, options?: { onConflict: string; ignoreDuplicates: boolean }) => {
        if (table === 'chat_checkout_choices') {
          assert.deepEqual(options, { onConflict: 'stripe_session_id', ignoreDuplicates: true });
          chatChoiceWrites.push(record);
          if (!chatChoices.has(record.stripe_session_id)) chatChoices.set(record.stripe_session_id, record);
        }
        return { error: null };
      } }),
      async rpc(name: string, args: Record<string, unknown>) {
        if (name === 'apply_refund_observation') {
          const full = args.observed === 'full';
          if (full === refundStored) return { data: 'unchanged' };
          refundStored = full;
          refundWrites++;
          return { data: 'changed' };
        }
        if (name === 'nm_paid_delivery_context') {
          contextReads.push(args.p_checkout_id);
          return { data: deliveryContext, error: null };
        }
        if (name === 'nm_enqueue_purchase') {
          if (conversionDbUnavailable) return { error: true };
          const id = String(args.p_order_id);
          if (!recordedOrders.has(id)) recordedOrders.set(id, args.p_payload as Record<string, unknown>);
        }
        return { data: [], error: null };
      },
    },
  },
});

mock.module('../../utils/public-url', {
  namedExports: {
    getPublicBaseUrl: () => 'https://www.nomemagnetico.com.br',
  },
});

mock.module('../../backend/payments/prices', {
  namedExports: {
    recordAccessCouponUse: async () => {},
  },
});

mock.module('../../backend/payments/coupon-reservations', {
  namedExports: {
    confirmCouponReservation: async (id: string, session: string) => {
      if (reservationDbUnavailable) throw new Error('DB unavailable');
      couponChanges.push(['confirm', id, session]);
    },
    releaseCouponReservation: async (id: string) => {
      if (reservationDbUnavailable) throw new Error('DB unavailable');
      couponChanges.push(['release', id]);
    },
  },
});

mock.module('../../backend/auth/confirmEmail', {
  namedExports: {
    confirmEmailAfterPayment: async (userId: string) => {
      emailConfirmationCalls.push(userId);
      if (confirmationPreparationFails) throw new Error('fixture downstream unavailable');
    },
  },
});

mock.module('../../backend/payments/admin-slack', {
  namedExports: {
    shouldNotifyAdminSlackForProvider: () => false,
  },
});

mock.module('../../backend/payments/checkout-access', {
  namedExports: {
    productAnalysisAppPath: () => '/app/nome-social',
  },
});

const { POST } = await import('./stripe-webhook');

async function dispatchWebhook(expiredMarketing = false) {
  const previous = process.env.STRIPE_EXPIRED_CART_RECOVERY_ENABLED;
  if (expiredMarketing) process.env.STRIPE_EXPIRED_CART_RECOVERY_ENABLED = '1';
  else delete process.env.STRIPE_EXPIRED_CART_RECOVERY_ENABLED;
  try {
    return await POST({
      request: new Request('http://localhost/api/stripe-webhook', {
        method: 'POST',
        headers: { 'stripe-signature': 't=1,v1=test' },
        body: '{}',
      }),
    } as Parameters<typeof POST>[0]);
  } finally {
    if (previous === undefined) delete process.env.STRIPE_EXPIRED_CART_RECOVERY_ENABLED;
    else process.env.STRIPE_EXPIRED_CART_RECOVERY_ENABLED = previous;
  }
}

describe('stripe-webhook · cart recovery (DEV-278)', () => {
  beforeEach(() => {
    clearCache();
    failedPaymentDeduplicator.reset();
    notifyCalls.length = 0;
    createCheckoutCalls.length = 0;
    posthogCalls.length = 0;
    gaPurchases.length = 0;
    releaseCalls.length = 0;
    notifyOk = true;
    disputeSubscription = null;
    chargebackDeliveries.clear();
    chargebackStoreFailure = null;
    couponChanges.length = 0;
    accessDeliveryOk = true;
    accessEventCalls.length = 0;
    reservationDbUnavailable = false;
    conversionDbUnavailable = false;
    subscriptionFailure = null;
    confirmationPreparationFails = false;
    fulfillmentAttempts.length = 0;
    sentryCalls.length = 0;
    chatChoiceWrites.length = 0;
    chatChoices.clear();
    emailConfirmationCalls.length = 0;
    paidOrders.clear();
    recordedOrders.clear();
    deliveryContext = null;
    contextReads.length = 0;
    checkoutSessionUrl = 'https://checkout.stripe.com/pay/cs_recovery_new';
    hasActiveSubscription = false;
    claimResult = 'claimed';
    profile.nome = null;
  });

  function disputeEvent(overrides: Partial<StripeEvent> = {}, dispute: Record<string, unknown> = {}): StripeEvent {
    return {
      id: 'evt_fixture270',
      type: 'charge.dispute.created',
      livemode: true,
      data: { object: {
        id: 'dp_fixture270', amount: 6590, currency: 'brl', livemode: true,
        reason: 'fraudulent', status: 'needs_response', charge: 'ch_fixture270',
        payment_intent: {
          id: 'pi_fixture270',
          metadata: { product_type: 'nome_social', user_id: fixtureUserId, email: 'fixture@example.test' },
        },
        ...dispute,
      } },
      ...overrides,
    };
  }

  it('DEV-270: envia um alerta sem contatos e deduplica redelivery concorrente e após reinício', async () => {
    constructedEvent = disputeEvent();
    const results = await Promise.all([dispatchWebhook(), dispatchWebhook()]);
    assert.equal(results[0].status, 200);
    assert.ok([200, 503].includes(results[1].status));
    clearCache();
    constructedEvent = disputeEvent({ id: 'evt_redelivery270' });
    assert.equal((await dispatchWebhook()).status, 200);
    assert.deepEqual(notifyCalls, [{
      event: 'payment.chargeback',
      payload: {
        payment_id: 'pi_fixture270', productType: 'nome_social', userId: fixtureUserId,
        amount: 6590, amount_formatted: 'R$ 65,90',
        reason: 'fraudulent', status: 'needs_response', payment_provider: 'stripe', livemode: true,
      },
    }]);
  });

  it('DEV-270: não envia alerta em sandbox nem em disputas encerradas', async () => {
    for (const event of [
      disputeEvent({ livemode: false }),
      disputeEvent({ type: 'charge.dispute.closed' }),
      disputeEvent({}, { status: 'won' }),
      disputeEvent({}, { livemode: false }),
    ]) {
      constructedEvent = event;
      assert.equal((await dispatchWebhook()).status, 200);
    }
    assert.deepEqual(notifyCalls, []);
  });

  it('DEV-270: identifica a compra pela assinatura e depois pelos metadados Stripe', async () => {
    disputeSubscription = { product_type: 'nome_social', user_id: fixtureUserId, payment_provider: 'stripe' };
    constructedEvent = disputeEvent({}, { payment_intent: 'pi_fixture270' });
    assert.equal((await dispatchWebhook()).status, 200);
    assert.equal(notifyCalls[0]?.payload.productType, 'nome_social');

    disputeSubscription = null;
    constructedEvent = disputeEvent({}, { id: 'dp_intent270', payment_intent: 'pi_intent270' });
    assert.equal((await dispatchWebhook()).status, 200);
    assert.equal(notifyCalls[1]?.payload.productType, 'nome_empresa');

    constructedEvent = disputeEvent({}, { id: 'dp_charge270', payment_intent: null });
    assert.equal((await dispatchWebhook()).status, 200);
    assert.equal(notifyCalls[2]?.payload.payment_id, 'ch_fixture270');
    assert.equal(notifyCalls[2]?.payload.productType, 'nome_bebe');
  });

  it('DEV-270: pede reentrega ao Stripe se o n8n recusar o evento', async () => {
    constructedEvent = disputeEvent();
    notifyOk = false;
    assert.equal((await dispatchWebhook()).status, 503);
    notifyOk = true;
    assert.equal((await dispatchWebhook()).status, 200);
    assert.equal((await dispatchWebhook()).status, 200);
    assert.equal(notifyCalls.length, 2);
  });

  it('DEV-270: pede reentrega ao Stripe quando outro processo tem a reserva', async () => {
    constructedEvent = disputeEvent();
    chargebackDeliveries.set('dp_fixture270', { token: 'other-process', sent: false });
    assert.equal((await dispatchWebhook()).status, 503);
    assert.deepEqual(notifyCalls, []);
  });

  it('DEV-270: não envia sem reserva e tenta de novo quando o registro volta', async () => {
    constructedEvent = disputeEvent();
    chargebackStoreFailure = 'claim';
    assert.equal((await dispatchWebhook()).status, 503);
    assert.deepEqual(notifyCalls, []);

    chargebackStoreFailure = null;
    assert.equal((await dispatchWebhook()).status, 200);
    assert.equal(notifyCalls.length, 1);
  });

  it('DEV-270: mantém a reserva quando o n8n aceita e a gravação falha', async () => {
    constructedEvent = disputeEvent();
    chargebackStoreFailure = 'mark';
    assert.equal((await dispatchWebhook()).status, 503);
    assert.equal(chargebackDeliveries.get('dp_fixture270')?.sent, false);

    chargebackStoreFailure = null;
    assert.equal((await dispatchWebhook()).status, 503);
    assert.equal(notifyCalls.length, 1);
  });

  it('DEV-276: purchase mantém a sessão do navegador e separa a sessão Stripe', async () => {
    const browserSessionId = '019af9f2-48f0-7a88-9a68-3c0202feb366';
    const metadata = {
      user_id: 'fixture-user', product_type: 'nome_social',
      ph_analytics_consent: '1', ph_distinct_id: 'visitor', ph_session_id: browserSessionId,
    };
    constructedEvent = {
      id: 'evt_posthog_purchase',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_test_posthog', customer_email: 'fixture@example.test', payment_status: 'paid', amount_total: 9700, currency: 'brl', metadata } },
    };
    assert.equal((await dispatchWebhook()).status, 200);
    assert.deepEqual(posthogCalls.map((call) => call.event), ['payment_confirmed', 'purchase']);
    const [legacy, purchase] = posthogCalls;
    assert.equal(purchase.distinctId, 'visitor');
    assert.equal(purchase.sessionId, browserSessionId);
    assert.equal(purchase.properties.session_id, 'cs_test_posthog');
    assert.equal(purchase.properties.stripe_session_id, 'cs_test_posthog');
    assert.equal(purchase.properties.email, undefined);
    assert.equal(legacy.properties.replaced_by, 'purchase');
    const confirmation = notifyCalls.find((call) => call.event === 'payment.confirmed');
    assert.ok(confirmation);
    assert.equal(Object.hasOwn(confirmation.payload, 'payment_method'), false);
  });

  it('fallback GA4 com flag ligada: cartão e Pix tardio sem snapshot, uma compra por sessão, nunca sem consentimento/ID', async () => {
    const previous = process.env.PAID_ATTRIBUTION_ENABLED;
    process.env.PAID_ATTRIBUTION_ENABLED = '1';
    const created = 1797073200;
    const send = async (id: string, type: string, paymentStatus: string, extras: Record<string, string>, at = created) => {
      constructedEvent = { id: 'evt_' + id + type, type, created: at,
        data: { object: { id, customer_email: 'fixture@example.test', payment_status: paymentStatus,
          amount_total: 9700, currency: 'brl', payment_method_types: ['card'],
          metadata: { user_id: 'fixture-user', product_type: 'nome_social', ...extras } } } };
      assert.equal((await dispatchWebhook()).status, 200);
    };
    const optedIn = { ga_client_id: '12.34', ga_analytics_consent: '1' };
    try {
      await send('cs_test_card_local', 'checkout.session.completed', 'paid', optedIn);
      await send('cs_test_card_local', 'checkout.session.completed', 'paid', optedIn);
      await send('cs_test_pix_local', 'checkout.session.completed', 'unpaid', optedIn);
      assert.equal(gaPurchases.length, 1);
      await send('cs_test_pix_local', 'checkout.session.async_payment_succeeded', 'paid', optedIn, created + 3600);
      await send('cs_test_pix_local', 'checkout.session.async_payment_succeeded', 'paid', optedIn, created + 3600);
      await send('cs_test_denied_local', 'checkout.session.completed', 'paid', { ga_client_id: '12.34' });
      process.env.PAID_ATTRIBUTION_ENABLED = '0';
      await send('cs_test_old_cookie', 'checkout.session.completed', 'paid', { ga_client_id: '12.34' });
      await send('cs_test_no_id_local', 'checkout.session.completed', 'paid', { ga_analytics_consent: '1' });
      assert.deepEqual(gaPurchases.map((p) => [p.transactionId, p.clientId, (p.paidAt as Date).getTime()]),
        [['cs_test_card_local', '12.34', created * 1000], ['cs_test_pix_local', '12.34', (created + 3600) * 1000]]);
      assert.deepEqual(posthogCalls, []);
    } finally {
      if (previous === undefined) delete process.env.PAID_ATTRIBUTION_ENABLED;
      else process.env.PAID_ATTRIBUTION_ENABLED = previous;
    }
  });

  it('DEV-353 registra cartão e Pix confirmado e recupera fila perdida na reentrega sem repetir acesso', async () => {
    const previous = process.env.PAID_ATTRIBUTION_ENABLED;
    process.env.PAID_ATTRIBUTION_ENABLED = '1';
    const card = {
      id: 'cs_test_fixture_card', customer_email: 'fixture@example.test', payment_status: 'paid', amount_total: 9700, currency: 'brl',
      payment_method_types: ['card'],
      metadata: { user_id: 'user-1', product_type: 'nome_social', paid_attribution_ref: 'fixture' },
    };
    const created = Math.floor(Date.now() / 1000);
    try {
      constructedEvent = { id: 'evt_card', type: 'checkout.session.completed', created, data: { object: card } };
      assert.equal((await dispatchWebhook()).status, 200);
      const pix = { ...card, id: 'cs_test_fixture_pix', payment_status: 'unpaid' };
      constructedEvent = { id: 'evt_pix_pending', type: 'checkout.session.completed', created, data: { object: pix } };
      assert.equal((await dispatchWebhook()).status, 200);
      assert.equal(recordedOrders.size, 1);
      assert.deepEqual(accessEventCalls, ['marketing.payment_confirmed']);
      assert.equal(recordedOrders.get(card.id)?.paymentMethod, 'card');
      assert.equal(recordedOrders.get(card.id)?.distinctId, undefined);

      constructedEvent = {
        id: 'evt_pix_paid', type: 'checkout.session.async_payment_succeeded', created: created + 3600,
        data: { object: { ...pix, payment_status: 'paid' } },
      };
      conversionDbUnavailable = true;
      assert.equal((await dispatchWebhook()).status, 503);
      assert.equal(paidOrders.size, 2);
      conversionDbUnavailable = false;
      assert.equal((await dispatchWebhook()).status, 200);
      assert.equal((await dispatchWebhook()).status, 200);
      assert.equal(recordedOrders.size, 2);
      assert.equal(recordedOrders.get(pix.id)?.paymentMethod, 'pix');
      assert.deepEqual(accessEventCalls, ['marketing.payment_confirmed', 'marketing.payment_confirmed']);
      assert.deepEqual(notifyCalls.filter((call) => call.event === 'payment.confirmed')
        .map((call) => call.payload.payment_method), ['card', 'pix']);
    } finally {
      if (previous === undefined) delete process.env.PAID_ATTRIBUTION_ENABLED;
      else process.env.PAID_ATTRIBUTION_ENABLED = previous;
    }
  });

  function fulfillmentEvent(type: string, metadata: Record<string, string> = {}, status = 'paid'): StripeEvent {
    return {
      id: 'evt_dev459', type, created: 1797073200,
      data: { object: {
        id: 'cs_test_dev459', customer_email: 'fixture@example.test',
        payment_status: status, amount_total: 9800, currency: 'brl',
        payment_method_types: type === 'checkout.session.completed' ? ['card'] : ['pix'],
        metadata: { user_id: fixtureUserId, product_type: 'nome_social', ...metadata },
      } },
    };
  }

  for (const state of ['revoked', 'disabled', 'active'] as const) {
    it(`DEV-383: Pix tardio com snapshot ${state} preserva acesso e não ignora revogação`, async (t) => {
      const previous = process.env.PAID_ATTRIBUTION_ENABLED;
      process.env.PAID_ATTRIBUTION_ENABLED = '1';
      t.after(() => {
        if (previous === undefined) delete process.env.PAID_ATTRIBUTION_ENABLED;
        else process.env.PAID_ATTRIBUTION_ENABLED = previous;
      });
      const metadata = {
        paid_attribution_ref: 'fixture', ph_analytics_consent: '1', ph_distinct_id: 'sdk-visitor',
        ga_analytics_consent: '1', ga_client_id: '12.34',
      };
      deliveryContext = { ads: true };
      constructedEvent = fulfillmentEvent('checkout.session.completed', metadata, 'unpaid');
      assert.equal((await dispatchWebhook()).status, 200);
      assert.equal(paidOrders.size, 0);
      assert.equal(contextReads.length, 0);
      if (state === 'revoked') deliveryContext = null;
      if (state === 'disabled') process.env.PAID_ATTRIBUTION_ENABLED = '0';
      constructedEvent = fulfillmentEvent('checkout.session.async_payment_succeeded', metadata);
      constructedEvent.created = 1797073200 + 3600;
      assert.equal((await dispatchWebhook()).status, 200);
      assert.equal((await dispatchWebhook()).status, 200);
      assert.deepEqual([...paidOrders], ['cs_test_dev459']);
      assert.equal(notifyCalls.filter((call) => call.event === 'payment.confirmed').length, 1);
      assert.deepEqual(gaPurchases, []);
      assert.deepEqual(posthogCalls.map((call) => call.event), state === 'active' ? ['payment_confirmed'] : []);
      assert.deepEqual(contextReads, state === 'disabled' ? [] : ['fixture']);
      assert.equal(recordedOrders.size, state === 'disabled' ? 0 : 1);
    });
  }

  for (const type of ['checkout.session.completed', 'checkout.session.async_payment_succeeded']) {
    for (const attribution of [false, true]) {
      it(`DEV-459: ${type} recupera acesso após falha no banco, atribuição ${attribution}`, async () => {
        constructedEvent = fulfillmentEvent(type, {
          ...(attribution ? { paid_attribution_ref: 'fixture' } : { purchase_kind: 'renewal' }),
          chosen_signature: 'Nome de Teste',
          analysis_id: 'abf00000-0000-4000-8000-000000000002',
          source: 'paywall_free',
        });
        subscriptionFailure = 'before-write';
        assert.equal((await dispatchWebhook()).status, 503);
        assert.deepEqual(sentryCalls, [{
          flow: 'stripe_webhook',
          extra: { tipo_evento: type, etapa: 'gravar_acesso', checkout_session_id: 'cs_test_dev459' },
        }]);
        const scrubbed = scrubSentryEvent({ extra: sentryCalls[0].extra } as Parameters<typeof scrubSentryEvent>[0]);
        assert.equal(scrubbed.extra?.checkout_session_id, 'cs_test_dev459');
        assert.equal(paidOrders.size, 0);
        assert.equal(notifyCalls.length, 0);
        assert.equal(chatChoiceWrites.length, 0);

        subscriptionFailure = null;
        const replays = await Promise.all([dispatchWebhook(), dispatchWebhook()]);
        assert.deepEqual(replays.map((response) => response.status), [200, 200]);
        assert.deepEqual([...paidOrders], ['cs_test_dev459']);
        assert.equal(notifyCalls.filter((call) => call.event === 'payment.confirmed').length, 1);
        assert.deepEqual(chatChoiceWrites.map((write) => write.stripe_session_id), ['cs_test_dev459', 'cs_test_dev459']);
        assert.deepEqual([...chatChoices.keys()], ['cs_test_dev459']);
        assert.deepEqual(emailConfirmationCalls, [fixtureUserId, fixtureUserId]);
        assert.equal(createCheckoutCalls.length, 0);
      });
    }
  }

  it('DEV-459: replay após resposta de gravação perdida repara chat e e-mail sem estender o acesso', async () => {
    constructedEvent = fulfillmentEvent('checkout.session.completed', {
      purchase_kind: 'renewal',
      chosen_signature: 'Nome de Teste',
      analysis_id: 'abf00000-0000-4000-8000-000000000002',
      source: 'paywall_free',
    });
    subscriptionFailure = 'after-write';
    assert.equal((await dispatchWebhook()).status, 503);
    assert.deepEqual([...paidOrders], ['cs_test_dev459']);
    assert.deepEqual(chatChoiceWrites, []);
    assert.deepEqual(emailConfirmationCalls, []);

    subscriptionFailure = null;
    assert.equal((await dispatchWebhook()).status, 200);
    assert.deepEqual([...paidOrders], ['cs_test_dev459']);
    assert.deepEqual(chatChoiceWrites.map((write) => write.stripe_session_id), ['cs_test_dev459']);
    assert.deepEqual(emailConfirmationCalls, [fixtureUserId]);
    assert.equal(notifyCalls.length, 0);
    assert.deepEqual(accessEventCalls, []);
    assert.equal(couponChanges.length, 0);
    assert.equal(posthogCalls.length, 0);
    assert.equal(createCheckoutCalls.length, 0);
  });

  it('DEV-388: falha de marketing após liberar acesso não duplica efeitos nem é reparada pelo replay', async () => {
    constructedEvent = fulfillmentEvent('checkout.session.completed');
    accessDeliveryOk = false;
    assert.equal((await dispatchWebhook()).status, 200);
    assert.deepEqual([...paidOrders], ['cs_test_dev459']);
    assert.deepEqual(accessEventCalls, ['marketing.payment_confirmed']);

    accessDeliveryOk = true;
    assert.equal((await dispatchWebhook()).status, 200);
    assert.deepEqual([...paidOrders], ['cs_test_dev459']);
    assert.deepEqual(accessEventCalls, ['marketing.payment_confirmed']);
    assert.equal(notifyCalls.filter(call => call.event === 'payment.confirmed').length, 1);
  });

  it('DEV-459: Pix pendente não tenta gravar acesso', async () => {
    constructedEvent = fulfillmentEvent('checkout.session.completed', {}, 'unpaid');
    subscriptionFailure = 'before-write';
    assert.equal((await dispatchWebhook()).status, 200);
    assert.deepEqual(fulfillmentAttempts, []);
    assert.equal(paidOrders.size, 0);
    assert.equal(notifyCalls.length, 0);
  });

  it('DEV-496: falha transacional após grant mantém acesso e replay não reenvia', async () => {
    constructedEvent = fulfillmentEvent('checkout.session.completed');
    notifyOk = false;
    assert.equal((await dispatchWebhook()).status, 200);
    assert.deepEqual([...paidOrders], ['cs_test_dev459']);
    assert.deepEqual(sentryCalls.map(call => call.flow), ['notify_transacional']);
    notifyOk = true;
    assert.equal((await dispatchWebhook()).status, 200);
    assert.deepEqual([...paidOrders], ['cs_test_dev459']);
    assert.deepEqual(notifyCalls.map(call => call.event), ['payment.confirmed']);
  });

  it('DEV-459: falha posterior ao acesso não vira falha de persistência', async () => {
    constructedEvent = fulfillmentEvent('checkout.session.completed');
    confirmationPreparationFails = true;
    assert.equal((await dispatchWebhook()).status, 200);
    assert.deepEqual([...paidOrders], ['cs_test_dev459']);
    assert.deepEqual(sentryCalls, [{
      flow: 'stripe_webhook',
      extra: { tipo_evento: 'checkout.session.completed' },
    }]);
  });

  it('DEV-356 Pix pago já no checkout.session.completed registra pix, não cartão', async () => {
    const previous = process.env.PAID_ATTRIBUTION_ENABLED;
    process.env.PAID_ATTRIBUTION_ENABLED = '1';
    try {
      const pixPaid = {
        id: 'cs_test_fixture_pix_inline', customer_email: 'fixture@example.test', payment_status: 'paid', amount_total: 9800, currency: 'brl',
        payment_intent: 'pi_pix_paid', payment_method_types: ['card', 'pix'],
        metadata: { user_id: 'user-1', product_type: 'nome_social', paid_attribution_ref: 'fixture' },
      };
      constructedEvent = {
        id: 'evt_pix_inline', type: 'checkout.session.completed', created: Math.floor(Date.now() / 1000),
        data: { object: pixPaid },
      };
      assert.equal((await dispatchWebhook()).status, 200);
      assert.equal(recordedOrders.get(pixPaid.id)?.paymentMethod, 'pix');
      assert.equal(notifyCalls.find((call) => call.event === 'payment.confirmed')?.payload.payment_method, 'pix');
    } finally {
      if (previous === undefined) delete process.env.PAID_ATTRIBUTION_ENABLED;
      else process.env.PAID_ATTRIBUTION_ENABLED = previous;
    }
  });

  it('DEV-268: Pix pendente mantém a reserva e Pix confirmado registra o uso', async () => {
    const session = {
      id: 'cs_coupon',
      payment_status: 'unpaid',
      metadata: { user_id: 'user-1', product_type: 'nome_social', coupon_reservation_id: 'reservation-1' },
    };
    constructedEvent = { id: 'evt_pending', type: 'checkout.session.completed', data: { object: session } };
    assert.equal((await dispatchWebhook()).status, 200);
    assert.deepEqual(couponChanges, []);

    constructedEvent = {
      id: 'evt_paid',
      type: 'checkout.session.async_payment_succeeded',
      data: { object: { ...session, payment_status: 'paid' } },
    };
    reservationDbUnavailable = true;
    assert.equal((await dispatchWebhook()).status, 503);
    reservationDbUnavailable = false;
    assert.equal((await dispatchWebhook()).status, 200);
    assert.deepEqual(couponChanges, [['confirm', 'reservation-1', 'cs_coupon']]);
  });

  for (const eventType of ['checkout.session.expired', 'checkout.session.async_payment_failed']) {
    it(`DEV-268: libera a reserva em ${eventType}`, async () => {
      constructedEvent = {
        id: 'evt_coupon_release',
        type: eventType,
        data: { object: { id: 'cs_coupon', status: 'expired', payment_status: 'unpaid', metadata: { recovery: '1', coupon_reservation_id: 'reservation-1' } } },
      };
      assert.equal((await dispatchWebhook()).status, 200);
      assert.deepEqual(couponChanges, [['release', 'reservation-1']]);
    });
  }

  it('DEV-393: expiração padrão entrega só a liberação e pode ser repetida sem marketing', async () => {
    constructedEvent = {
      id: 'evt_expired_reserved_coupon',
      type: 'checkout.session.expired',
      data: { object: {
        id: 'cs_test_reserved_coupon', status: 'expired', payment_status: 'unpaid',
        metadata: {
          user_id: 'user-1', product_type: 'nome_social', coupon_reservation_id: 'reservation-1',
          ph_analytics_consent: '1', ph_distinct_id: 'synthetic-distinct-id',
        },
      } },
    };
    reservationDbUnavailable = true;
    assert.equal((await dispatchWebhook()).status, 503);
    reservationDbUnavailable = false;
    assert.equal((await dispatchWebhook()).status, 200);
    assert.equal((await dispatchWebhook()).status, 200);
    assert.deepEqual(couponChanges, [['release', 'reservation-1'], ['release', 'reservation-1']]);
    assert.deepEqual(notifyCalls, []);
    assert.deepEqual(createCheckoutCalls, []);
    assert.deepEqual(posthogCalls, []);
    assert.equal(paidOrders.size, 0);
  });

  it('DEV-393: expiração comum não ativa marketing por padrão', async () => {
    constructedEvent = {
      id: 'evt_ordinary_expiry', type: 'checkout.session.expired',
      data: { object: { id: 'cs_test_ordinary', status: 'expired', payment_status: 'unpaid',
        metadata: { user_id: 'user-1', product_type: 'nome_social',
          ph_analytics_consent: '1', ph_distinct_id: 'synthetic-distinct-id' } } },
    };
    assert.equal((await dispatchWebhook()).status, 200);
    assert.deepEqual(couponChanges, []);
    assert.deepEqual(notifyCalls, []);
    assert.deepEqual(posthogCalls, []);
    assert.deepEqual(createCheckoutCalls, []);
    assert.equal(paidOrders.size, 0);
  });

  it('DEV-393: não libera reserva em expiração incoerente nem dispara recuperação', async () => {
    for (const [status, payment_status] of [['complete', 'unpaid'], ['expired', 'paid'], ['open', 'unpaid']]) {
      constructedEvent = {
        id: 'evt_inconsistent_expiry', type: 'checkout.session.expired',
        data: { object: { id: 'cs_test_coupon', status, payment_status,
          metadata: { user_id: 'user-1', coupon_reservation_id: 'reservation-1' } } },
      };
      assert.equal((await dispatchWebhook(true)).status, 200);
    }
    assert.deepEqual(couponChanges, []);
    assert.deepEqual(notifyCalls, []);
    assert.deepEqual(posthogCalls, []);
    assert.deepEqual(createCheckoutCalls, []);
    assert.equal(paidOrders.size, 0);
  });

  it('DEV-268: recuperação do carrinho usa o preço vigente sem repetir o cupom', async () => {
    constructedEvent = {
      id: 'evt_coupon_recovery',
      type: 'checkout.session.expired',
      data: { object: {
        id: 'cs_coupon', status: 'expired', payment_status: 'unpaid',
        amount_total: 7700,
        metadata: {
          user_id: 'user-1', product_type: 'nome_social', final_cents: '7700',
          discount_source: 'coupon', coupon_code: 'CUPOM-TESTE', coupon_reservation_id: 'reservation-1',
        },
      } },
    };
    assert.equal((await dispatchWebhook(true)).status, 200);
    assert.deepEqual(couponChanges, [['release', 'reservation-1']]);
    assert.equal(createCheckoutCalls[0]?.unitAmount, 9700);
    assert.equal(createCheckoutCalls[0]?.couponCode, undefined);
  });

  it('checkout.session.expired emite só cart.abandoned (sem payment.failed)', async () => {
    constructedEvent = {
      id: 'evt_expired_1',
      type: 'checkout.session.expired',
      data: {
        object: {
          id: 'cs_expired_1', status: 'expired', payment_status: 'unpaid',
          metadata: { user_id: 'user-1', product_type: 'nome_social', final_cents: '9700' },
          amount_total: 9700,
        },
      },
    };

    await dispatchWebhook(true);

    const events = notifyCalls.map((c) => c.event);
    assert.equal(events.includes('payment.failed'), false);
    assert.equal(events.includes('cart.abandoned'), true);
    assert.equal(createCheckoutCalls.length, 1);
    assert.equal(createCheckoutCalls[0]?.recovery, true);
  });

  it('checkout.session.expired com recovery=1 não emite cart.abandoned', async () => {
    constructedEvent = {
      id: 'evt_expired_recovery',
      type: 'checkout.session.expired',
      data: {
        object: {
          id: 'cs_expired_recovery', status: 'expired', payment_status: 'unpaid',
          metadata: { user_id: 'user-1', product_type: 'nome_social', recovery: '1' },
        },
      },
    };

    await dispatchWebhook(true);
    assert.equal(notifyCalls.length, 0);
  });

  it('async_payment_failed com recovery=1 não emite eventos transacionais', async () => {
    constructedEvent = {
      id: 'evt_async_recovery',
      type: 'checkout.session.async_payment_failed',
      data: {
        object: {
          id: 'cs_async_recovery',
          metadata: { user_id: 'user-1', product_type: 'nome_social', recovery: '1' },
        },
      },
    };

    await dispatchWebhook();
    assert.equal(notifyCalls.length, 0);
  });

  it('payment_intent.payment_failed com recovery=1 não emite eventos transacionais', async () => {
    constructedEvent = {
      id: 'evt_pi_recovery',
      type: 'payment_intent.payment_failed',
      data: {
        object: {
          id: 'pi_recovery_fail',
          metadata: { user_id: 'user-1', product_type: 'nome_social', recovery: '1' },
          amount: 9700,
        },
      },
    };

    await dispatchWebhook();
    assert.equal(notifyCalls.length, 0);
  });

  it('payment_intent.payment_failed usa firstName com fallback no payment.failed', async () => {
    constructedEvent = {
      id: 'evt_pi_declined',
      type: 'payment_intent.payment_failed',
      data: {
        object: {
          id: 'pi_declined_1',
          metadata: { user_id: 'user-1', product_type: 'nome_social', final_cents: '9700' },
          amount: 9700,
          last_payment_error: { payment_method: { type: 'card' }, message: 'declined' },
          payment_method_types: ['card', 'pix'],
        },
      },
    };

    await dispatchWebhook();
    const failed = notifyCalls.find((c) => c.event === 'payment.failed');
    assert.ok(failed);
    assert.equal(failed.payload.firstName, 'buyer');
  });

  it('libera claim quando createCheckoutSession não devolve URL', async () => {
    checkoutSessionUrl = null;
    constructedEvent = {
      id: 'evt_expired_no_url',
      type: 'checkout.session.expired',
      data: {
        object: {
          id: 'cs_expired_no_url', status: 'expired', payment_status: 'unpaid',
          metadata: { user_id: 'user-1', product_type: 'nome_social', final_cents: '9700' },
          amount_total: 9700,
        },
      },
    };

    await dispatchWebhook(true);
    assert.equal(notifyCalls.some((c) => c.event === 'cart.abandoned'), false);
    assert.deepEqual(releaseCalls, [{ userId: 'user-1', productType: 'nome_social' }]);
  });
});

describe('DEV-476 · integridade de acesso em reembolsos Stripe', () => {
  const partial = { id: 're_parcial', amount: 4800, status: 'succeeded', charge: 'ch_dev476', currency: 'brl' };
  const remaining = { id: 're_resto', amount: 5000, status: 'succeeded', charge: 'ch_dev476', currency: 'brl' };
  const event = (type: string, id = 'evt_dev476') => ({
    id, type, livemode: false, data: { object: type === 'charge.refunded'
      ? { object: 'charge', id: 'ch_dev476', payment_intent: 'pi_dev476', amount_refunded: 4800 }
      : { object: 'refund', id: 're_resto', charge: 'ch_dev476', payment_intent: 'pi_dev476' } },
  });
  beforeEach(() => {
    refundAmount = 0; captured = true; capturedAmount = 9800; refundRows = []; refundStored = false; legacy = false;
    refundsUnavailable = false; refundWrites = 0; notifyCalls.length = 0; accessEventCalls.length = 0; sentryCalls.length = 0;
  });
  it('um reembolso parcial não revoga acesso ou envia confirmação', async () => {
    refundAmount = 4800; refundRows = [partial]; constructedEvent = event('charge.refunded');
    for (let i = 0; i < 2; i++) assert.equal((await dispatchWebhook()).status, 200);
    assert.equal(refundStored, false);
    assert.equal(refundWrites, 0);
    assert.deepEqual(notifyCalls, []);
    assert.deepEqual(accessEventCalls, []);
  });
  it('exige captura confirmada e vínculo mesmo com total aparentemente integral', async () => {
    refundAmount = 9800;
    refundRows = [partial, remaining];
    constructedEvent = event('charge.refunded');
    for (captured of [false, undefined]) {
      assert.equal((await dispatchWebhook()).status, 503);
    }
    captured = true;
    constructedEvent = { ...event('refund.updated'), data: { object: { object: 'refund', charge: null } } };
    assert.equal((await dispatchWebhook()).status, 503);
    assert.equal(refundWrites, 0);
    assert.deepEqual(notifyCalls, []);
  });
  it('usa o total capturado, não o valor autorizado, sem confiar no snapshot', async () => {
    capturedAmount = 8000; refundAmount = 8000;
    refundRows = [{ ...partial, amount: 8000 }];
    constructedEvent = event('charge.refunded'); // snapshot antigo continua parcial
    assert.equal((await dispatchWebhook()).status, 200);
    assert.equal(refundStored, true);
    assert.equal(refundWrites, 1);
    assert.deepEqual(notifyCalls, []);
    assert.deepEqual(accessEventCalls, []);
  });
  it('um total aparente com parte pendente, requerendo ação, falha ou cancelada preserva acesso', async () => {
    refundAmount = 9800; constructedEvent = event('charge.refunded');
    for (const status of ['pending', 'requires_action', 'failed', 'canceled', 'unknown']) {
      refundRows = [partial, { ...remaining, status }];
      assert.equal((await dispatchWebhook()).status, ['pending', 'requires_action'].includes(status) ? 200 : 503);
    }
    assert.equal(refundWrites, 0);
    assert.deepEqual(notifyCalls, []);
  });
  it('recusa IDs repetidos e totais inconsistentes antes de alterar o integral', async () => {
    refundStored = true;
    constructedEvent = event('refund.failed');
    const failed = { ...partial, status: 'failed' };
    const pending = { ...partial, id: 're_novo', status: 'pending' };
    for (const [amount, rows] of [
      [9800, [failed, remaining, pending, failed]],
      [9800, [failed, remaining, { ...pending, id: failed.id }]],
      [6000, [pending, remaining, failed]],
      [9800, [failed, remaining, { ...pending, amount: 4801 }]],
    ] as const) {
      refundAmount = amount;
      refundRows = [...rows];
      assert.equal((await dispatchWebhook()).status, 503);
      assert.equal(refundStored, true);
    }
    assert.equal(refundWrites, 0);
    assert.deepEqual(notifyCalls, []);
  });

  it('acumula dois estornos concluídos e confirma uma vez com atualização e replay concorrentes', async () => {
    refundAmount = 9800; refundRows = [remaining, partial]; constructedEvent = event('refund.updated');
    const results = await Promise.all([dispatchWebhook(), dispatchWebhook()]);
    assert.ok(results.every(r => r.status === 200));
    constructedEvent = event('charge.refunded', 'evt_antigo_fora_de_ordem');
    assert.equal((await dispatchWebhook()).status, 200);
    assert.equal(refundWrites, 1);
    assert.deepEqual(notifyCalls, []);
  });
  it('mantém falha tardia pendente de revisão em linha sem proveniência, inclusive após replay', async () => {
    refundStored = true;
    legacy = true;
    refundRows = [{ ...remaining, status: 'failed' }];
    constructedEvent = event('refund.failed');
    for (let i = 0; i < 2; i++) {
      const response = await dispatchWebhook();
      assert.equal(response.status, 503);
      assert.equal(sentryCalls.at(-1)?.extra?.etapa, 'reconciliar_reembolso');
    }
    assert.equal(refundWrites, 0);
    assert.deepEqual(notifyCalls, []);
  });
  it('uma falha antiga não desfaz outro reembolso integral liquidado', async () => {
    refundStored = true;
    refundAmount = 9800;
    refundRows = [{ ...remaining, status: 'failed' }, { ...partial, amount: 9800 }];
    constructedEvent = event('refund.failed');
    assert.equal((await dispatchWebhook()).status, 200);
    assert.equal(refundWrites, 0);
    assert.deepEqual(notifyCalls, []);
  });
  it('pede nova entrega se o Stripe está indisponível, sem revogar antes da prova', async () => {
    refundAmount = 9800; refundsUnavailable = true; constructedEvent = event('refund.updated');
    assert.equal((await dispatchWebhook()).status, 503);
    assert.equal(refundWrites, 0);
    assert.deepEqual(sentryCalls.at(-1)?.extra, { tipo_evento: 'refund.updated', etapa: 'reconciliar_reembolso' });
    refundsUnavailable = false; refundRows = [remaining, partial];
    assert.equal((await dispatchWebhook()).status, 200);
    assert.equal(refundWrites, 1);
  });
});
