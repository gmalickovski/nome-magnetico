import type Stripe from 'stripe';

type RefundStripe = Pick<Stripe, 'charges' | 'refunds'>;
export type SettledRefund = { refundId: string; amount: number };

export function stripeObjectId(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'id' in value && typeof value.id === 'string') return value.id;
  return undefined;
}

/**
 * Stripe sends charge.refunded for partial refunds too. Check current provider state
 * instead of relying on the webhook snapshot or the order in which events arrived.
 */
export async function readSettledFullRefund(
  provider: RefundStripe,
  input: { chargeId: string; paymentIntentId: string },
): Promise<SettledRefund | null> {
  const charge = await provider.charges.retrieve(input.chargeId);
  const amount = charge.amount_captured;
  if (charge.id !== input.chargeId || stripeObjectId(charge.payment_intent) !== input.paymentIntentId ||
      charge.status !== 'succeeded' || !charge.refunded ||
      !Number.isSafeInteger(amount) || amount <= 0 || charge.amount_refunded !== amount) return null;

  let total = 0;
  let refundId: string | undefined;
  const succeededIds = new Set<string>();
  // A partial refund page is not evidence of a full refund. The SDK follows pagination.
  for await (const refund of provider.refunds.list({ charge: charge.id, limit: 100 })) {
    if (refund.status !== 'succeeded') continue;
    if (!refund.id || succeededIds.has(refund.id) ||
        stripeObjectId(refund.charge) !== charge.id || refund.currency !== charge.currency ||
        !Number.isSafeInteger(refund.amount) || refund.amount <= 0) return null;
    succeededIds.add(refund.id);
    refundId ??= refund.id;
    total += refund.amount;
    if (total > amount) return null;
  }

  return refundId && total === amount ? { refundId, amount } : null;
}
