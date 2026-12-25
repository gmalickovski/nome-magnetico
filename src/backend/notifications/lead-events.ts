/** DEV-388: estágio de contato não é consentimento para campanha. */
export type LeadEvent =
  | { event: 'marketing.account_created'; data: { email: string; nome: string; sobrenome?: string; opt_in: false; origem: 'cadastro' } }
  | { event: 'marketing.payment_confirmed'; data: { email: string; nome?: string; origem: 'pagamento' } }
  | { event: 'marketing.access_refunded'; data: { email: string } };

function normalizedEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : null;
}

function splitName(value: string): { nome: string; sobrenome?: string } {
  const [nome = '', ...rest] = value.trim().split(/\s+/);
  return { nome, ...(rest.length ? { sobrenome: rest.join(' ') } : {}) };
}

/** Não existe aceite de marketing na tela de cadastro atual. Não inferir de análise anterior. */
export function accountCreatedLead(email: string, fullName: string): LeadEvent | null {
  const key = normalizedEmail(email);
  if (!key) return null;
  return { event: 'marketing.account_created', data: { email: key, ...splitName(fullName), opt_in: false, origem: 'cadastro' } };
}

/** Nem checkout nem estorno coletam novo consentimento. Estorno leva somente o e-mail. */
export function accessLead(event: 'marketing.payment_confirmed' | 'marketing.access_refunded', email: string, fullName: string): LeadEvent | null {
  const key = normalizedEmail(email);
  if (!key) return null;
  if (event === 'marketing.access_refunded') return { event, data: { email: key } };
  const { nome } = splitName(fullName);
  return { event, data: { email: key, ...(nome ? { nome } : {}), origem: 'pagamento' } };
}

export interface LeadPurchaseState {
  id: string;
  refundedAt?: string | Date | null;
  refundBlocked?: boolean;
  startsAt?: string | Date;
  endsAt: string | Date | null;
  paymentProvider?: string | null;
}

/** Evita eventos atrasados de compra já estornada e estorno que regride outro acesso comercial vigente. */
export function shouldPublishAccessLead(event: 'marketing.payment_confirmed' | 'marketing.access_refunded', anchorId: string, subscriptions: LeadPurchaseState[], now: Date): boolean {
  const anchor = subscriptions.find(row => row.id === anchorId);
  if (!anchor || (anchor.paymentProvider !== 'stripe' && anchor.paymentProvider !== 'asaas')) return false;
  const revoked = (row: LeadPurchaseState) => Boolean(row.refundedAt || row.refundBlocked);
  if (event === 'marketing.payment_confirmed') return !revoked(anchor);
  if (!revoked(anchor)) return false;
  // Uma segunda vigência (inclusive de outro produto) impede o rebaixamento.
  return !subscriptions.some(row => row.id !== anchorId && !revoked(row) &&
    (!row.startsAt || new Date(row.startsAt).getTime() <= now.getTime()) &&
    (row.endsAt == null || new Date(row.endsAt).getTime() > now.getTime()));
}
