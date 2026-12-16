import { createHmac } from 'node:crypto';
import { PRODUCT_TYPES, SELLABLE_PRODUCT_TYPES, type ProductType } from '../../shared/product-labels';
import { readServerEnv } from '../env/runtime';
import { safeCompareSecrets } from '../security/internalSecret';
import { parseRenewalEtapa, type RenewalEtapa } from './renewal';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const tokenPattern = /^([0-9a-f-]{36})\.([0-9a-f]{64})$/;

export interface RenewalAnchor {
  id: string;
  product_type: string;
  ends_at: string;
  refunded_at: string | null;
}

function signature(anchor: RenewalAnchor, etapa: RenewalEtapa, secret: string): string | null {
  const end = Date.parse(anchor.ends_at);
  if (!uuid.test(anchor.id) || !Number.isFinite(end) ||
      !(PRODUCT_TYPES as readonly string[]).includes(anchor.product_type)) return null;
  return createHmac('sha256', secret)
    .update(JSON.stringify(['nm:renewal-email:v1', anchor.id, anchor.product_type, end, etapa]))
    .digest('hex');
}

function signingSecret(): string | undefined {
  return readServerEnv('INTERNAL_HMAC_SECRET') ?? readServerEnv('INTERNAL_API_SECRET');
}

export function createRenewalIntent(
  anchor: RenewalAnchor, etapa: RenewalEtapa, secret = signingSecret(),
): string | null {
  if (!secret || anchor.refunded_at) return null;
  const signed = signature(anchor, etapa, secret);
  return signed ? `${anchor.id}.${signed}` : null;
}

export async function legacyRenewalOptions(
  query: URLSearchParams,
  getAnchors: () => Promise<RenewalAnchor[]>,
  secret = signingSecret(),
): Promise<Array<{ product: string; href: string }>> {
  const etapa = parseRenewalEtapa(query.get('etapa'));
  // Um contexto adulterado ou de outra conta nunca cai no modo legado.
  if (!secret || query.has('r') || query.getAll('etapa').length !== 1 || !etapa) return [];
  const paths = [];
  for (const anchor of await getAnchors()) {
    if (!(SELLABLE_PRODUCT_TYPES as readonly string[]).includes(anchor.product_type)) continue;
    const token = createRenewalIntent(anchor, etapa, secret);
    if (!token) continue;
    const params = new URLSearchParams(query);
    params.set('etapa', etapa);
    params.set('r', token);
    paths.push({ product: anchor.product_type, href: `/app/renovar?${params}` });
  }
  return paths;
}

export async function resolveRenewalIntent(input: {
  query: URLSearchParams;
  getOwnedAnchor: (id: string) => Promise<RenewalAnchor | null>;
  hasReplacement: (anchor: RenewalAnchor) => Promise<boolean>;
}, secret = signingSecret()): Promise<
  | { kind: 'neutral' }
  | { kind: 'renewed' }
  | { kind: 'eligible'; productType: ProductType; etapa: RenewalEtapa; token: string }
> {
  const { query } = input;
  const etapa = parseRenewalEtapa(query.get('etapa'));
  const token = query.get('r');
  const match = token?.length === 101 ? tokenPattern.exec(token) : null;
  if (!secret || !etapa || !match || !uuid.test(match[1]) ||
      query.getAll('r').length !== 1 || query.getAll('etapa').length !== 1) return { kind: 'neutral' };

  const anchor = await input.getOwnedAnchor(match[1]);
  if (!anchor || anchor.id !== match[1] || anchor.refunded_at) return { kind: 'neutral' };
  const expected = signature(anchor, etapa, secret);
  if (!expected || !safeCompareSecrets(expected, match[2])) return { kind: 'neutral' };
  if (await input.hasReplacement(anchor)) return { kind: 'renewed' };
  return { kind: 'eligible', productType: anchor.product_type as ProductType, etapa, token: match[0] };
}
