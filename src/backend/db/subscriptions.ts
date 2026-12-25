import { supabase } from './supabase';
import type { ProductType } from '../payments/stripe';
import { SELLABLE_PRODUCT_TYPES } from '../../shared/product-labels';
import type { RenewalAnchor } from '../payments/renewal-intent';
import { computeRenewalWindow, type PurchaseKind } from '../payments/renewal';

export interface Subscription {
  id: string;
  user_id: string;
  product_type: ProductType;
  stripe_session_id: string | null;
  stripe_payment_intent_id: string | null;
  payment_provider: 'stripe' | 'asaas' | 'test';
  asaas_payment_id: string | null;
  amount_paid: number | null;
  currency: string;
  starts_at: string;
  ends_at: string;
  created_at: string;
  purchase_kind: 'new' | 'renewal';
  renewed_from: string | null;
  refunded_at?: string | null;
  refund_blocked?: boolean | null;
  refund_stripe_refund_id?: string | null;
  refund_reason?: string | null;
}

/**
 * Verifica se o usuário tem subscription ativa para um produto.
 * Retorna true para admins e usuários teste com período válido.
 */
export async function hasActiveSubscription(
  userId: string,
  productType: ProductType = 'nome_social',
  options?: { throwOnReadError?: boolean },
): Promise<boolean> {
  // 1. Verificar role, is_test e test_ends_at
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, is_test, test_ends_at')
    .eq('id', userId)
    .single();

  if (profile?.role === 'admin') return true;

  // 2. Verificar assinatura normal/trial para o produto pedido
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('subscriptions')
    .select('id, ends_at')
    .eq('user_id', userId)
    .eq('product_type', productType)
    .not('refund_blocked', 'is', true)
    .gt('ends_at', now)
    .is('refunded_at', null)
    .limit(1);

  if (!error && (data?.length ?? 0) > 0) return true;
  if (options?.throwOnReadError && (error || profileError)) {
    throw new Error('subscription_read_unavailable');
  }

  // 3. Compatibilidade com usuários teste legados/globais.
  // Se existem assinaturas trial ativas, elas definem o escopo por produto.
  // Sem assinatura trial ativa, profiles.is_test continua significando acesso geral.
  const isActiveTest =
    profile?.is_test === true &&
    (profile.test_ends_at === null || new Date(profile.test_ends_at) > new Date());

  if (!isActiveTest) return false;

  const { data: activeTrialSubs, error: trialError } = await supabase
    .from('subscriptions')
    .select('id')
    .eq('user_id', userId)
    .not('refund_blocked', 'is', true)
    .gt('ends_at', now)
    .like('stripe_session_id', 'trial_%')
    .limit(1);

  if (options?.throwOnReadError && trialError) throw new Error('subscription_read_unavailable');
  return (activeTrialSubs?.length ?? 0) === 0;
}

/**
 * Linha de assinatura ativa para um product_type (ignora admin/is_test no profile).
 * Usado para travar recompra no checkout — perfil de teste sozinho não conta como produto comprado.
 */
export async function hasActiveProductSubscription(
  userId: string,
  productType: ProductType = 'nome_social',
): Promise<boolean> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('subscriptions')
    .select('id')
    .eq('user_id', userId)
    .eq('product_type', productType)
    .not('refund_blocked', 'is', true)
    .gt('ends_at', now)
    .is('refunded_at', null)
    .limit(1);

  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

/**
 * Retorna a subscription ativa mais recente do usuário.
 */
export async function getActiveSubscription(
  userId: string,
  productType: ProductType = 'nome_social'
): Promise<Subscription | null> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .eq('product_type', productType)
    .not('refund_blocked', 'is', true)
    .gt('ends_at', new Date().toISOString())
    .is('refunded_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error) return null;
  return data as Subscription;
}

/** Consulta a linha indicada pelo link sem dar acesso a assinaturas de outra conta. */
export async function getOwnedRenewalAnchor(userId: string, id: string): Promise<RenewalAnchor | null> {
  const { data, error } = await supabase.from('subscriptions')
    .select('id, product_type, ends_at, refunded_at')
    .eq('user_id', userId)
    .eq('id', id)
    .not('refund_blocked', 'is', true)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/** Opções explícitas para links antigos: só o catálogo atual e acessos da conta logada. */
export async function getLegacyRenewalAnchors(userId: string): Promise<RenewalAnchor[]> {
  const rows = await Promise.all(SELLABLE_PRODUCT_TYPES.map(async (productType) => {
    const { data, error } = await supabase.from('subscriptions')
      .select('id, product_type, ends_at, refunded_at')
      .eq('user_id', userId)
      .eq('product_type', productType)
      .not('refund_blocked', 'is', true)
      .is('refunded_at', null)
      .order('ends_at', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data as RenewalAnchor | null;
  }));
  return rows.filter((row): row is RenewalAnchor => row !== null);
}

export async function hasRenewalReplacement(userId: string, anchor: RenewalAnchor): Promise<boolean> {
  const { data, error } = await supabase.from('subscriptions')
    .select('id')
    .eq('user_id', userId)
    .eq('product_type', anchor.product_type)
    .is('refunded_at', null)
    .not('refund_blocked', 'is', true)
    .neq('id', anchor.id)
    .or(`ends_at.gt.${new Date(anchor.ends_at).toISOString()},renewed_from.eq.${anchor.id}`)
    .limit(1);

  if (error) throw error;
  return !!data?.length;
}

type SessionConflict = { code?: string; message?: string } | null | undefined;

function isStripeSessionConflict(error: SessionConflict): boolean {
  if (!error) return false;
  if (error.code === '23505') return true;
  return Boolean(error.message?.includes('stripe_session_id'));
}

async function findSubscriptionBySession(stripeSessionId: string): Promise<Subscription | null> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('stripe_session_id', stripeSessionId)
    .limit(1);

  if (error) throw error;
  return (data?.[0] as Subscription | undefined) ?? null;
}

export interface CreateSubscriptionResult {
  subscription: Subscription;
  /** false quando o stripe_session_id já tinha linha — o webhook não repete efeitos. */
  created: boolean;
}

/**
 * Cria uma subscription após pagamento confirmado.
 * Idempotente por stripe_session_id (único). Compra com acesso vigente do
 * mesmo product_type começa no ends_at atual; renewal sem vigência ainda
 * aponta renewed_from para a assinatura mais recente.
 */
export async function createSubscription(params: {
  userId: string;
  productType: ProductType;
  stripeSessionId: string;
  stripePaymentIntentId?: string;
  paymentProvider?: 'stripe' | 'asaas' | 'test';
  asaasPaymentId?: string;
  amountPaid?: number;
  currency?: string;
  purchaseKind?: PurchaseKind;
}): Promise<CreateSubscriptionResult> {
  const existing = await findSubscriptionBySession(params.stripeSessionId);
  if (existing) return { subscription: existing, created: false };

  const now = new Date();
  const { data: anchors, error: anchorError } = await supabase
    .from('subscriptions')
    .select('id, ends_at, refunded_at, created_at')
    .eq('user_id', params.userId)
    .eq('product_type', params.productType)
    .not('refund_blocked', 'is', true);

  if (anchorError) throw anchorError;

  const rows = (anchors ?? []) as Array<{
    id: string;
    ends_at: string;
    refunded_at: string | null;
    created_at: string;
  }>;
  const window = computeRenewalWindow({
    now,
    purchaseKind: params.purchaseKind === 'renewal' ? 'renewal' : 'new',
    subscriptions: rows.map((row) => ({
      id: row.id,
      endsAt: row.ends_at,
      createdAt: row.created_at,
      refundedAt: row.refunded_at,
    })),
  });

  const { data, error } = await supabase
    .from('subscriptions')
    .insert({
      user_id: params.userId,
      product_type: params.productType,
      stripe_session_id: params.stripeSessionId,
      stripe_payment_intent_id: params.stripePaymentIntentId ?? null,
      payment_provider: params.paymentProvider ?? 'stripe',
      asaas_payment_id: params.asaasPaymentId ?? null,
      amount_paid: params.amountPaid ?? null,
      currency: params.currency ?? 'brl',
      starts_at: window.startsAt.toISOString(),
      ends_at: window.endsAt.toISOString(),
      purchase_kind: window.purchaseKind,
      renewed_from: window.renewedFrom,
    })
    .select()
    .single();

  if (error) {
    if (isStripeSessionConflict(error)) {
      const raced = await findSubscriptionBySession(params.stripeSessionId);
      if (raced) return { subscription: raced, created: false };
    }
    throw error;
  }

  return { subscription: data as Subscription, created: true };
}

/**
 * Verifica se o usuário já teve alguma subscription (incluindo expiradas).
 */
export async function hasAnySubscription(
  userId: string,
  productType?: ProductType
): Promise<boolean> {
  let query = supabase
    
    .from('subscriptions')
    .select('id')
    .eq('user_id', userId);
  if (productType) query = query.eq('product_type', productType);
  const { data } = await query.limit(1);
  return (data?.length ?? 0) > 0;
}

export interface RevenueStats {
  grossBRL: number;
  stripeFeeBRL: number;
  iaCostBRL: number;
  netBRL: number;
  avgMonthlyNetBRL: number;
  totalTransactions: number;
}

const STRIPE_PCT = 0.0399;
const STRIPE_FIXED_BRL = 0.39;
const USD_TO_BRL = 5.70;

/**
 * Calcula estatísticas de receita do negócio baseado em todo o histórico.
 */
export async function getRevenueStats(allTimeIaCostUsd: number): Promise<RevenueStats> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('amount_paid, created_at')
    .not('amount_paid', 'is', null);

  if (error || !data || data.length === 0) {
    return { grossBRL: 0, stripeFeeBRL: 0, iaCostBRL: 0, netBRL: 0, avgMonthlyNetBRL: 0, totalTransactions: 0 };
  }

  const totalCents = data.reduce((sum, s) => sum + (s.amount_paid ?? 0), 0);
  const totalTransactions = data.length;
  const firstPurchase = new Date(Math.min(...data.map(s => new Date(s.created_at).getTime())));

  const grossBRL = totalCents / 100;
  const stripeFeeBRL = grossBRL * STRIPE_PCT + totalTransactions * STRIPE_FIXED_BRL;
  const iaCostBRL = allTimeIaCostUsd * USD_TO_BRL;
  const netBRL = grossBRL - stripeFeeBRL - iaCostBRL;

  const monthsSinceFirst = Math.max(
    1,
    (Date.now() - firstPurchase.getTime()) / (1000 * 60 * 60 * 24 * 30)
  );
  const avgMonthlyNetBRL = netBRL / monthsSinceFirst;

  return { grossBRL, stripeFeeBRL, iaCostBRL, netBRL, avgMonthlyNetBRL, totalTransactions };
}

/**
 * Retorna um Map de userId → produtos ativos para uma lista de usuários.
 */
export async function getActiveProductsPerUser(
  userIds: string[]
): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  if (userIds.length === 0) return result;

  const { data, error } = await supabase
    .from('subscriptions')
    .select('user_id, product_type')
    .in('user_id', userIds)
    .not('refund_blocked', 'is', true)
    .is('refunded_at', null)
    .gt('ends_at', new Date().toISOString());

  if (error || !data) return result;

  for (const row of data) {
    const list = result.get(row.user_id) ?? [];
    if (!list.includes(row.product_type)) list.push(row.product_type);
    result.set(row.user_id, list);
  }
  return result;
}

/**
 * Retorna subscriptions elegíveis para reembolso:
 * compradas há menos de 7 dias e ainda não reembolsadas.
 */
export async function getRefundableSubscriptions(userId: string): Promise<Subscription[]> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .gte('starts_at', sevenDaysAgo)
    .not('refund_blocked', 'is', true)
    .is('refunded_at', null)
    .order('created_at', { ascending: false });

  if (error) return [];
  return (data ?? []) as Subscription[];
}

/**
 * Registra o reembolso de uma subscription e revoga o acesso imediatamente
 * (seta ends_at = now() e preenche campos de rastreio).
 */
export async function refundSubscription(
  subscriptionId: string,
  stripeRefundId: string | null,
  reason?: string
): Promise<boolean> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('subscriptions')
    .update({
      refunded_at: now,
      ends_at: now,
      refund_stripe_refund_id: stripeRefundId,
      refund_reason: reason ?? null,
    })
    .eq('id', subscriptionId)
    .is('refunded_at', null)
    .select('id')
    .maybeSingle();

  if (error) throw error;
  // Only the caller that won the transition may publish its side effects.
  return data !== null;
}

/**
 * Busca subscription por stripe_payment_intent_id (usado pelo webhook charge.refunded).
 */
export async function getSubscriptionByPaymentIntent(
  paymentIntentId: string
): Promise<Subscription | null> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('stripe_payment_intent_id', paymentIntentId)
    .is('refunded_at', null)
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return (data as Subscription | null) ?? null;
}

/**
 * Lista todas as subscriptions de um usuário.
 */
export async function getUserSubscriptions(userId: string): Promise<Subscription[]> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as Subscription[];
}
