import type Stripe from 'stripe';
import { stripeObjectId } from './refund-settlement';

async function observeRefund(provider: Pick<Stripe, 'charges' | 'refunds'>, chargeId: string, intent: string) {
  const charge = await provider.charges.retrieve(chargeId);
  const captured = charge.amount_captured;
  if (charge.id !== chargeId || stripeObjectId(charge.payment_intent) !== intent ||
      charge.captured !== true || charge.status !== 'succeeded' || !charge.currency || !Number.isSafeInteger(captured) || captured <= 0 ||
      !Number.isSafeInteger(charge.amount_refunded) || charge.amount_refunded < 0 ||
      charge.amount_refunded > captured) throw new Error('invalid_charge');
  const seen = new Set<string>();
  const succeeded: string[] = [];
  const failed: string[] = [];
  let total = 0;
  let pendingAmount = 0;
  for await (const refund of provider.refunds.list({ charge: chargeId, limit: 100 })) {
    if (!refund.id || seen.has(refund.id) || stripeObjectId(refund.charge) !== chargeId ||
        stripeObjectId(refund.payment_intent) !== intent || refund.currency !== charge.currency ||
        !Number.isSafeInteger(refund.amount) || refund.amount <= 0) throw new Error('invalid_refund');
    seen.add(refund.id);
    switch (refund.status) {
      case 'succeeded':
        succeeded.push(refund.id);
        total += refund.amount;
        break;
      case 'failed':
      case 'canceled':
        failed.push(refund.id);
        break;
      case 'pending':
      case 'requires_action':
        pendingAmount += refund.amount;
        break;
      default:
        throw new Error('unknown_refund_status');
    }
  }
  // A pending replacement may already count toward the charge aggregate.
  // Only succeeded refunds prove coverage. Never infer a failure from a gap.
  const reserved = total + pendingAmount;
  if (!Number.isSafeInteger(reserved) || reserved > captured ||
      (charge.amount_refunded !== total && charge.amount_refunded !== reserved) ||
      charge.refunded !== (charge.amount_refunded === captured)) {
    throw new Error('inconsistent_refund_observation');
  }
  // The RPC requires overlap with the previous full episode before unblocking.
  const state = total === captured ? 'full' : failed.length ? 'failed' :
    pendingAmount ? 'pending' : total ? 'partial' : 'none';
  return { state, succeeded, failed };
}

export async function reconcileRefund(provider: Pick<Stripe, 'charges' | 'refunds'>, chargeId: string, intent: string) {
  const { supabase } = await import('../db/supabase');
  const { data: contract, error } = await supabase.from('refund_state')
    .select('contract_id,revision').eq('intent', intent).maybeSingle();
  if (error) throw error;
  if (!contract) throw new Error('refund_provenance_missing');
  const observation = await observeRefund(provider, chargeId, intent);
  const { data: result, error: writeError } = await supabase.rpc('apply_refund_observation', {
    target: contract.contract_id, intent, charge_id: chargeId, expected_revision: contract.revision,
    observed: observation.state, succeeded_ids: observation.succeeded, failed_ids: observation.failed,
  });
  if (writeError) throw writeError;
  if (result !== 'changed' && result !== 'unchanged') throw new Error('refund_reconciliation_incomplete');
}
