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
  endsAt: string | Date;
  paymentProvider?: string | null;
}

/** Evita eventos atrasados de compra já estornada e estorno que regride outro acesso comercial vigente. */
export function shouldPublishAccessLead(event: 'marketing.payment_confirmed' | 'marketing.access_refunded', anchorId: string, subscriptions: LeadPurchaseState[], now: Date): boolean {
  const anchor = subscriptions.find(row => row.id === anchorId);
  if (!anchor || (anchor.paymentProvider !== 'stripe' && anchor.paymentProvider !== 'asaas')) return false;
  if (event === 'marketing.payment_confirmed') return !anchor.refundedAt;
  if (!anchor.refundedAt) return false;
  return !subscriptions.some(row => row.id !== anchorId && !row.refundedAt &&
    (row.paymentProvider === 'stripe' || row.paymentProvider === 'asaas') && (row.endsAt instanceof Date ? row.endsAt.getTime() : Date.parse(row.endsAt)) > now.getTime());
}
