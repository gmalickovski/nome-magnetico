import assert from 'node:assert/strict';
import { it } from 'node:test';
import { computeEffectivePricePure } from '../pricing/effective-price';
import { evaluateCoupon } from './promo-math';

it('envia o preço efetivo e o identificador de reserva, com uma hora somente para os tipos únicos', async (t) => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_fixture';
  process.env.STRIPE_PRODUCT_NOME_SOCIAL = 'prod_fixture';
  const { stripe, createCheckoutSession } = await import('./stripe');
  const create = t.mock.method(stripe.checkout.sessions, 'create', async () => ({ id: 'cs_test_fixture' }));
  for (const type of ['campanha', 'presente', 'pessoal', 'lote']) {
    const validation = evaluateCoupon(
      {
        id: 'fixture',
        code: 'QA-TEST',
        kind: 'coupon',
        coupon_type: type,
        product_types: [],
        trial_days: null,
        discount_type: 'percent',
        discount_value: 20,
        expires_at: null,
        is_active: true,
      },
      { productType: 'nome_social', useCount: 0, usedByHolder: false },
    );
    const price = computeEffectivePricePure({
      productType: 'nome_social',
      now: new Date(),
      productRow: {
        product_type: 'nome_social',
        base_cents: 10000,
        min_cents: 100,
        is_active: true,
        label: 'Produto de teste',
      },
      promotion: null,
      couponValidation: validation,
    });
    const before = Math.floor(Date.now() / 1000);
    await createCheckoutSession({
      userId: 'fixture',
      userEmail: 'qa@example.test',
      productType: 'nome_social',
      unitAmount: price.final_cents,
      baseCents: price.base_cents,
      discountSource: price.discountSource,
      couponCode: validation.code,
      couponReservationId: 'reservation',
      singleUseCheckout: validation.singleUseCheckout,
      successUrl: 'http://localhost/sucesso',
      cancelUrl: 'http://localhost/cancelar',
    });
    const [payload] = create.mock.calls.at(-1)!.arguments as unknown as [
      {
        line_items: { price_data: { unit_amount: number } }[];
        metadata: Record<string, string>;
        expires_at?: number;
      },
    ];
    assert.equal(payload.line_items[0].price_data.unit_amount, 8000);
    assert.equal(payload.metadata.coupon_reservation_id, 'reservation');
    assert.equal('discounts' in payload, false);
    if (type === 'campanha') assert.equal(payload.expires_at, undefined);
    else
      assert.ok(
        payload.expires_at! >= before + 3600 && payload.expires_at! <= Math.floor(Date.now() / 1000) + 3600,
      );
  }
});
