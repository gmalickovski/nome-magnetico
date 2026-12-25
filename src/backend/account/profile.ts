import { owns, type Scope } from './access';
import { parseIsoBirthDate } from '../public-free-analysis/birth-date';

type Birth = Readonly<{ birth_name: string; birth_date: string }>;
export type Profile = {
  ownerId: string;
  saved: Partial<Birth> | null;
  confirmed: boolean;
  inUse?: string;
};

type Action =
  | { kind: 'open' | 'cancel' | 'candidate' | 'baby' }
  | { kind: 'confirm'; reviewed: Birth }
  | { kind: 'in-use'; name: string };

function valid(pair: Partial<Birth> | null): pair is Birth {
  const length = pair?.birth_name?.trim().length ?? 0;
  return length >= 2 && length <= 150 && parseIsoBirthDate(pair?.birth_date).ok;
}

function same(a: Birth, b: Birth) {
  return a.birth_name === b.birth_name && a.birth_date === b.birth_date;
}

// In-memory projection only. Lead must already be verified and scoped by the adapter.
// No event here can correct an existing pair or write back to the source.
export async function reviewProfile(
  scope: Scope,
  read: (ownerId: string) => Promise<{ profile: Profile; lead: Birth | null }>,
  action: Action,
) {
  if (!owns(scope)) return null;
  const { profile, lead } = await read(scope.ownerId);
  if (profile.ownerId !== scope.ownerId) return null;
  const { saved } = profile;
  const conflict = saved !== null && (!valid(saved) || (lead !== null && !same(saved, lead)));
  const proposal = saved ?? lead;
  const next = { ...profile };
  if (action.kind === 'confirm' && !conflict && !profile.confirmed &&
      valid(proposal) && same(proposal, action.reviewed)) {
    next.saved = { ...proposal };
    next.confirmed = true;
  }
  if (action.kind === 'in-use' && action.name.trim()) next.inUse = action.name.trim();

  const base = next.confirmed && valid(next.saved) ? next.saved : null;
  return {
    profile: next,
    conflict,
    review: action.kind === 'cancel' ? null : proposal,
    mapa: base,
    ciclo: base && { base, lens: next.inUse || base.birth_name },
  };
}
