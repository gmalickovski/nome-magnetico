// DEV-465/466. One in-memory fixture per verified account and subscription.
// No Stripe client, route, analytics sink or sender. Never pass browser data here.
import { owns, resolveEntry, type Entry, type Scope, type Source } from './access';

type Binding = {
  ownerId: string;
  customerId: string;
  subscriptionId: string;
  productId: string;
  priceId: string;
};
type Audience = {
  purchased: boolean;
  freeAnalysis: boolean;
  enableLeads?: boolean;
  emailConsent?: boolean;
};
type Action = 'seen' | 'declined' | 'accepted';
const types = [
  'checkout.session.completed', 'customer.subscription.created', 'customer.subscription.updated',
  'customer.subscription.deleted', 'invoice.paid', 'invoice.payment_failed',
] as const;

// Normalized server reconciliation, never a raw Stripe payload. Revision belongs to
// the authoritative subscription snapshot, not delivery order or event.created.
export type Notice = Binding & {
  id: string;
  type: typeof types[number];
  mode: 'subscription';
  livemode: false;
  currency: 'brl';
  amount: 2490;
  interval: 'month';
  intervalCount: 1;
  revision: number;
  status: 'active' | 'past_due' | 'canceled';
  invoice: 'paid' | 'failed' | 'pending';
  startsAt: number;
  endsAt: number;
  cancelAtEnd: boolean;
  // Previously paid through this instant. No default grace duration.
  previousPaidUntil?: number;
  graceUntil?: number;
};

const keys = ['ownerId', 'customerId', 'subscriptionId', 'productId', 'priceId'] as const;
const present = (id: string) => typeof id === 'string' && !!id.trim() && id === id.trim();
const instant = (n: number) => Number.isSafeInteger(n) && n > 0;

function matches(plan: Binding, e: Notice) {
  return keys.every(k => e[k] === plan[k]) && present(e.id) && types.includes(e.type)
    && e.mode === 'subscription' && e.livemode === false && e.currency === 'brl'
    && e.amount === 2490 && e.interval === 'month' && e.intervalCount === 1
    && instant(e.revision) && instant(e.startsAt) && instant(e.endsAt) && e.startsAt < e.endsAt
    && ['active', 'past_due', 'canceled'].includes(e.status)
    && ['paid', 'failed', 'pending'].includes(e.invoice) && typeof e.cancelAtEnd === 'boolean'
    && (e.type !== 'customer.subscription.deleted' || e.status === 'canceled')
    && (e.type !== 'invoice.paid' || e.invoice === 'paid')
    && (e.type !== 'invoice.payment_failed' || e.invoice === 'failed');
}

function entitlement(e: Notice | undefined, now: number) {
  if (!e || e.status === 'canceled' || now < e.startsAt || now >= e.endsAt) return null;
  if (e.status === 'active' && e.invoice === 'paid') {
    return { state: e.cancelAtEnd ? 'ending' : 'active', until: e.endsAt };
  }
  if (e.status === 'past_due' && e.invoice === 'failed' && e.previousPaidUntil === e.startsAt
    && e.graceUntil !== undefined && instant(e.graceUntil) && now < e.graceUntil && e.graceUntil <= e.endsAt) {
    return { state: 'grace', until: e.graceUntil };
  }
  return null;
}

export function createPilot(plan: Binding | null, read: Source, audience: Audience) {
  const configured = plan && keys.every(k => present(plan[k]))
    && plan.productId === 'prod_fixture_ciclo' && plan.priceId === 'price_fixture_ciclo_month'
    ? { ...plan } : null;
  const actions = new Set<Action>();
  const handled = new Set<string>();
  let current: Notice | undefined;
  const authorized = (scope: Scope) => !!configured && owns(scope) && scope.ownerId === configured.ownerId;

  async function invite(scope: Scope, now: number) {
    const none = { dashboard: false, email: false };
    if (!authorized(scope) || !instant(now) || actions.has('declined') || actions.has('accepted')) return none;
    const hub = await resolveEntry(scope, read, { kind: 'hub' }, now, { enabled: true });
    if (!('personal' in hub) || !hub.personal || hub.personal.includes('ciclo')) return none;
    const buyer = audience.purchased === true;
    const lead = audience.purchased === false && audience.enableLeads === true && audience.freeAnalysis === true;
    return {
      dashboard: lead || (buyer && hub.personal.includes('harmonizacao')),
      email: (buyer || lead) && audience.emailConsent === true,
    };
  }

  function receive(e: Notice) {
    if (!configured || !actions.has('accepted') || !matches(configured, e)) return 'retry';
    if (handled.has(e.id)) return 'duplicate';
    handled.add(e.id);
    if (e.type === 'checkout.session.completed') return 'ack';
    if (current && current.revision >= e.revision) return 'stale';
    current = { ...e };
    return 'applied';
  }

  return {
    invite, receive,
    events: () => [...actions],
    async respond(scope: Scope, now: number, action: Action) {
      if (!['seen', 'accepted', 'declined'].includes(action) || !(await invite(scope, now)).dashboard
        || actions.has(action) || actions.has('accepted') || actions.has('declined')) return false;
      actions.add(action);
      return true;
    },
    checkout(scope: Scope) {
      if (!configured || !authorized(scope) || !actions.has('accepted') || current) return null;
      return { customer: configured.customerId, mode: 'subscription', payment_method_types: ['card'],
        line_items: [{ price: configured.priceId, quantity: 1 }] };
    },
    // Simulate the server-selected cancellation target, even on payment failure.
    // A request does not change the invoice or authorize a local revocation.
    cancellation(scope: Scope) {
      if (!configured || !authorized(scope) || !current || current.status === 'canceled'
        || current.cancelAtEnd) return null;
      return { customer: configured.customerId, flow_data: {
        type: 'subscription_cancel', subscription_cancel: { subscription: configured.subscriptionId },
      } };
    },
    state(scope: Scope, now: number) {
      if (!authorized(scope) || !instant(now)) return 'denied';
      return entitlement(current, now)?.state ?? (current?.status === 'past_due' ? 'past_due' : 'inactive');
    },
    async entry(scope: Scope, entry: Entry, now: number) {
      if (!authorized(scope) || !instant(now)) return { destination: 'denied' } as const;
      const source: Source = async owner => {
        const data = await read(owner);
        const right = entitlement(current, now);
        if (!current || !right) return data;
        return { ...data, grants: [...data.grants, {
          product: 'ciclo', status: 'active', startsAt: current.startsAt, paidUntil: right.until,
        }] };
      };
      return resolveEntry(scope, source, entry, now, { enabled: true });
    },
  };
}
