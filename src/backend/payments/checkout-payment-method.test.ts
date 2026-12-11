import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolvePaidCheckoutMethod, resolvePaidCheckoutMethods } from './checkout-payment-method';

describe('resolvePaidCheckoutMethod · DEV-356', () => {
  it('Pix pago já no checkout.session.completed vem como pix pelo PaymentIntent', async () => {
    const calls: string[] = [];
    const method = await resolvePaidCheckoutMethod(
      { payment_intent: 'pi_test_pix', payment_method_types: ['card', 'pix'] },
      async (id) => {
        calls.push(id);
        return { payment_method: { type: 'pix' } };
      },
    );
    assert.equal(method, 'pix');
    assert.deepEqual(calls, ['pi_test_pix']);
  });

  it('cartão pago numa sessão que aceita Pix continua card', async () => {
    const method = await resolvePaidCheckoutMethod(
      { payment_intent: { id: 'pi_test_card' }, payment_method_types: ['card', 'pix'] },
      async () => ({ payment_method: { type: 'card' } }),
    );
    assert.equal(method, 'card');
  });

  it('sessão só de cartão não consulta o Stripe', async () => {
    const method = await resolvePaidCheckoutMethod(
      { payment_intent: 'pi_test_card', payment_method_types: ['card'] },
      async () => {
        throw new Error('não deveria consultar');
      },
    );
    assert.equal(method, 'card');
  });

  it('falha na consulta mantém card sem lançar', async () => {
    const method = await resolvePaidCheckoutMethod(
      { payment_intent: 'pi_test_x', payment_method_types: ['card', 'pix'] },
      async () => {
        throw new Error('stripe indisponível');
      },
    );
    assert.equal(method, 'card');
  });
});

describe('resolvePaidCheckoutMethods · DEV-452', () => {
  it('não transforma fallback de analytics em método confirmado', async () => {
    const retrieve = async () => { throw new Error('Stripe indisponível'); };
    for (const session of [
      {},
      { payment_method_types: ['card', 'pix'] },
      { payment_intent: 'pi_fixture', payment_method_types: ['card', 'pix'] },
      { payment_method_types: ['boleto'] },
    ]) {
      assert.deepEqual(await resolvePaidCheckoutMethods(session, retrieve), {
        analyticsMethod: 'card', confirmedMethod: null,
      });
    }
  });

  it('reutiliza o PaymentIntent uma única vez e confirma somente pix/cartão', async () => {
    for (const type of ['pix', 'card', 'boleto']) {
      const calls: string[] = [];
      const methods = await resolvePaidCheckoutMethods(
        { payment_intent: 'pi_fixture', payment_method_types: ['card', 'pix'] },
        async (id) => {
          calls.push(id);
          return { payment_method: { type } };
        },
      );
      assert.deepEqual(calls, ['pi_fixture']);
      assert.deepEqual(methods, {
        analyticsMethod: type === 'pix' ? 'pix' : 'card',
        confirmedMethod: type === 'pix' || type === 'card' ? type : null,
      });
    }
  });
});
