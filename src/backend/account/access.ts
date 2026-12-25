import { ACCESS_PERIOD_MS } from '../payments/renewal';

export type Scope = { sessionUserId: string | null; ownerId: string };

export function owns({ sessionUserId, ownerId }: Scope): boolean {
  return !!sessionUserId?.trim() && sessionUserId === ownerId;
}

const order = ['ciclo', 'harmonizacao', 'mapa'] as const;
type Personal = typeof order[number];
type Product = Personal | 'pro';

// Effective rights from a trusted server adapter. Never infer refunds from payment events here.
export type Grant = { startsAt: number; status: 'active' | 'paused' | 'cancelled' | 'refunded' } & (
  | { product: 'harmonizacao' }
  | { product: 'mapa'; edition: string }
  | { product: 'ciclo' | 'pro'; paidUntil: number }
);

export type Source = (ownerId: string) => Promise<{
  ownerId: string;
  grants: readonly Grant[];
  // Per-analysis decisions delegated to legacy policy, independent of new analysis access.
  legacy: readonly { id: string; history: boolean; pdf: boolean }[];
}>;

type DocumentLink = { product: 'mapa'; edition: string; view: 'chapter' | 'pdf' }
  | { product: 'harmonizacao'; id: string; view: 'history' | 'pdf' };

export type Entry = { passiveCheckout?: boolean } & (
  | { kind: 'login' }
  | { kind: 'hub' | 'personal' | 'prepurchase' | 'checkout-return' }
  | { kind: 'link'; target: Product | 'essencia' | DocumentLink }
);

function current(grant: Grant, now: number) {
  if (grant.status !== 'active' || !Number.isFinite(grant.startsAt) || grant.startsAt > now) return false;
  switch (grant.product) {
    case 'mapa': return !!grant.edition.trim();
    case 'harmonizacao': return now < grant.startsAt + ACCESS_PERIOD_MS;
    case 'ciclo':
    case 'pro': return Number.isFinite(grant.paidUntil) && now < grant.paidUntil;
    default: return false;
  }
}

// Symbolic destinations only. The caller must validate the intent and reauthorize every resource.
export async function resolveEntry(
  scope: Scope, read: Source, entry: Entry, now: number,
  options: { enabled?: boolean; simulatePro?: boolean } = {},
) {
  if (!owns(scope)) return { destination: 'denied' } as const;
  if (options.enabled !== true) return { destination: 'legacy' } as const;
  if (!Number.isFinite(now)) return { destination: 'denied' } as const;

  const data = await read(scope.ownerId);
  if (data.ownerId !== scope.ownerId) return { destination: 'denied' } as const;
  const active = data.grants.filter(grant => current(grant, now));
  const personal = order.filter(product => active.some(g => g.product === product));
  const pro = options.simulatePro === true && active.some(g => g.product === 'pro');
  const switchable = pro && personal.length > 0;
  const home = personal.length === 1 ? personal[0] : 'hub';
  const overview = { personal, pro, switchable, featureEssencia: personal.length === 0 };

  function destination() {
    switch (entry.kind) {
      case 'login': return switchable ? 'choose' : pro ? 'pro' : home;
      case 'personal': return home;
      case 'hub': return 'hub';
      case 'prepurchase':
      case 'checkout-return': return entry.kind;
      case 'link': {
        const target = entry.target;
        if (target === 'essencia') return target;
        if (target === 'pro') return pro ? target : 'denied';
        if (typeof target === 'string') return personal.includes(target) ? target : 'discovery';
        if (target.product === 'mapa' && (target.view === 'chapter' || target.view === 'pdf')) {
          return active.some(g => g.product === 'mapa' && g.edition === target.edition)
            ? target : 'denied';
        }
        if (target.product === 'harmonizacao' && (target.view === 'history' || target.view === 'pdf')) {
          return data.legacy.some(item => item.id === target.id && item[target.view] === true)
            ? target : 'denied';
        }
        return 'denied';
      }
      default: return 'denied';
    }
  }
  return { ...overview, destination: destination() };
}
