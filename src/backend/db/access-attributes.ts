import type { AccessAttributesSubscription } from '../notifications/access-attributes-payload';
import { supabase } from './supabase';

/**
 * Estado de acesso para sincronizar estágio de contato (Brevo via n8n).
 * Lê o perfil e todas as subscriptions do usuário. Não reaproveita aceite histórico.
 * Histórico para estágio, nunca autorização. O integral precisa ver a própria linha bloqueada.
 */
export interface AccessAttributesSnapshot {
  email: string;
  nomeCompleto: string;
  userId: string;
  productType: string;
  subscriptions: (AccessAttributesSubscription & { paymentProvider: string | null; refundBlocked: boolean })[];
}

interface ProfileQueryRow {
  email: string | null;
  nome: string | null;
}

interface SubscriptionQueryRow {
  id: string;
  product_type: string | null;
  starts_at: string;
  ends_at: string;
  refunded_at: string | null;
  purchase_kind: string | null;
  renewed_from: string | null;
  payment_provider: string | null;
  refund_blocked: boolean | null;
}

function mapSubscription(row: SubscriptionQueryRow): AccessAttributesSubscription & { paymentProvider: string | null; refundBlocked: boolean } {
  return {
    id: row.id,
    productType: (row.product_type ?? '').trim(),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    refundedAt: row.refunded_at,
    purchaseKind: row.purchase_kind,
    renewedFrom: row.renewed_from,
    paymentProvider: row.payment_provider,
    refundBlocked: row.refund_blocked === true,
  };
}

export async function getAccessAttributesSnapshot(
  userId: string,
  productType: string,
): Promise<AccessAttributesSnapshot | null> {
  const id = userId.trim();
  if (!id) return null;

  const [profileResult, subscriptionResult] = await Promise.all([
    supabase.from('profiles').select('email, nome').eq('id', id).maybeSingle(),
    supabase
      .from('subscriptions')
      .select('id, product_type, starts_at, ends_at, refunded_at, refund_blocked, purchase_kind, renewed_from, payment_provider')
      .eq('user_id', id),
  ]);

  if (profileResult.error) throw profileResult.error;
  if (subscriptionResult.error) throw subscriptionResult.error;

  const profile = profileResult.data as ProfileQueryRow | null;
  const email = profile?.email?.trim() ?? '';
  if (!email) return null;

  const rows = (subscriptionResult.data ?? []) as SubscriptionQueryRow[];

  return {
    email,
    nomeCompleto: profile?.nome?.trim() ?? '',
    userId: id,
    productType: productType.trim(),
    subscriptions: rows.filter((row) => row.id).map(mapSubscription),
  };
}
