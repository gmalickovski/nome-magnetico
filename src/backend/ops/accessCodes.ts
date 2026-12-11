import { supabase } from '../db/supabase';
import { quoteFilter, searchToken } from './search';
import {
  assertRegistryReady,
  isMissingTable,
  isUniqueViolation,
  OpsRegistryError,
  registryState,
  type RegistryState,
} from './registry';

const COLUMNS =
  'id, code, kind, product_types, trial_days, discount_type, discount_value, expires_at, note, is_active, deactivated_at, created_at, max_uses, stripe_coupon_id, stripe_promo_code_id, excluded_user_ids, new_customers_only';

export type AccessCodeKind = 'trial' | 'gift' | 'coupon';

export interface OpsAccessCodeRow {
  id: string;
  code: string;
  kind: AccessCodeKind;
  product_types: string[];
  trial_days: number | null;
  discount_type: 'percent' | 'fixed' | null;
  discount_value: number | null;
  expires_at: string | null;
  note: string | null;
  is_active: boolean;
  deactivated_at: string | null;
  created_at: string;
  max_uses: number | null;
  stripe_coupon_id: string | null;
  stripe_promo_code_id: string | null;
  excluded_user_ids: string[];
  new_customers_only: boolean;
  state: RegistryState;
  /** Usos reais em `access_code_uses` (cupom, trial e presente). */
  redemptions: number | null;
}

type AccessCodeDbRow = Omit<OpsAccessCodeRow, 'state' | 'redemptions'>;

function toRow(row: AccessCodeDbRow, redemptions: number | null): OpsAccessCodeRow {
  return {
    ...row,
    product_types: row.product_types ?? [],
    max_uses: row.max_uses ?? null,
    stripe_coupon_id: row.stripe_coupon_id ?? null,
    stripe_promo_code_id: row.stripe_promo_code_id ?? null,
    state: registryState({ is_active: row.is_active, ends_at: row.expires_at }),
    redemptions,
  };
}

async function redemptionCount(row: AccessCodeDbRow): Promise<number | null> {
  const { count, error } = await supabase
    .from('access_code_uses')
    .select('id', { count: 'exact', head: true })
    .eq('code_id', row.id)
    .neq('source', 'reserved');
  if (!error) return count ?? 0;

  if (!isMissingTable(error) || row.kind === 'coupon') return null;
  const fallback = await supabase
    .from('trial_redemptions')
    .select('id', { count: 'exact', head: true })
    .eq('trial_code', row.code);
  if (fallback.error) return null;
  return fallback.count ?? 0;
}

export interface ListAccessCodesParams {
  q?: string;
  kind?: AccessCodeKind;
  state?: RegistryState | 'closed' | 'archived' | 'exhausted';
  page: number;
  perPage: number;
}

export interface ListAccessCodesResult {
  access_codes: OpsAccessCodeRow[];
  total: number;
  page: number;
  per_page: number;
}

export async function listAccessCodes(params: ListAccessCodesParams): Promise<ListAccessCodesResult> {
  const from = (params.page - 1) * params.perPage;
  const to = from + params.perPage - 1;

  let query = supabase
    .from('access_codes_status')
    .select(COLUMNS + ',state,redemptions,reason,coupon_type,created_by,starts_at,batch_id', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (params.kind) query = query.eq('kind', params.kind);
  if (!params.state) query = query.in('state', ['scheduled', 'active']);
  else if (params.state === 'closed') query = query.in('state', ['expired', 'exhausted']);
  else query = query.eq('state', params.state);

  const token = params.q ? searchToken(params.q) : '';
  if (token) {
    const pattern = quoteFilter(`%${token}%`);
    query = query.or(`code.ilike.${pattern},note.ilike.${pattern}`);
  }

  const { data, error, count } = await query;
  assertRegistryReady(error);
  if (error) throw error;

  return {
    access_codes: (data ?? []) as unknown as OpsAccessCodeRow[],
    total: count ?? 0,
    page: params.page,
    per_page: params.perPage,
  };
}

export interface CreateAccessCodeInput {
  code: string;
  couponType: string;
  reason: string;
  startsAt: string | null;
  boundEmail: string | null;
  kind: AccessCodeKind;
  productTypes: string[];
  trialDays: number | null;
  discountType: 'percent' | 'fixed' | null;
  discountValue: number | null;
  expiresAt: string | null;
  note: string | null;
  maxUses: number | null;
  excludedUserIds: string[];
  newCustomersOnly: boolean;
  actorId: string;
}

export async function createAccessCode(input: CreateAccessCodeInput): Promise<OpsAccessCodeRow> {
  const { data, error } = await supabase
    .from('access_codes')
    .insert({
      code: input.code,
      kind: input.kind,
      coupon_type: input.couponType,
      reason: input.reason,
      starts_at: input.startsAt,
      bound_email: input.boundEmail,
      product_types: input.productTypes,
      trial_days: input.trialDays,
      discount_type: input.discountType,
      discount_value: input.discountValue,
      expires_at: input.expiresAt,
      note: input.note,
      max_uses: input.maxUses,
      excluded_user_ids: input.excludedUserIds,
      new_customers_only: input.newCustomersOnly,
      created_by: input.actorId,
    })
    .select(COLUMNS)
    .single();

  assertRegistryReady(error);
  if (isUniqueViolation(error)) {
    throw new OpsRegistryError(409, 'Já existe um código com este valor.');
  }
  if (error) throw error;

  console.info('[ops/access-codes] create', { actorId: input.actorId, accessCodeId: data.id, kind: input.kind });
  const row = data as AccessCodeDbRow;
  return toRow(row, await redemptionCount(row));
}

export async function setAccessCodeActive(
  id: string,
  isActive: boolean,
  actorId: string,
): Promise<OpsAccessCodeRow> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('access_codes')
    .update({ is_active: isActive, deactivated_at: isActive ? null : now, updated_at: now })
    .eq('id', id)
    .select(COLUMNS)
    .maybeSingle();

  assertRegistryReady(error);
  if (error) throw error;
  if (!data) throw new OpsRegistryError(404, 'Código não encontrado');

  console.info('[ops/access-codes] set-active', { actorId, accessCodeId: id, isActive });
  const row = data as AccessCodeDbRow;
  return toRow(row, await redemptionCount(row));
}

export async function setCouponEligibility(
  id: string,
  eligibility: Pick<OpsAccessCodeRow, 'excluded_user_ids' | 'new_customers_only'>,
  actorId: string,
): Promise<OpsAccessCodeRow> {
  const { data, error } = await supabase
    .from('access_codes')
    .update({ ...eligibility, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('kind', 'coupon')
    .select(COLUMNS)
    .maybeSingle();

  assertRegistryReady(error);
  if (error) throw error;
  if (!data) throw new OpsRegistryError(404, 'Cupom não encontrado');

  console.info('[ops/access-codes] set-eligibility', { actorId, accessCodeId: id });
  const row = data as AccessCodeDbRow;
  return toRow(row, await redemptionCount(row));
}

export async function createCouponBatch(input: CreateAccessCodeInput, quantity: number): Promise<string[]> {
  const {data, error} = await supabase.rpc('create_coupon_batch', {
    p_prefix: input.code, p_quantity: quantity, p_actor: input.actorId,
    p_products: input.productTypes, p_discount_type: input.discountType, p_discount_value: input.discountValue,
    p_expires_at: input.expiresAt, p_reason: input.reason, p_note: input.note,
    p_starts_at: input.startsAt, p_excluded: input.excludedUserIds, p_new_only: input.newCustomersOnly,
  });
  if (error) throw error;
  const rows = data as {code:string;batch_id:string}[];
  console.info('[ops/access-codes] create-batch', {actorId:input.actorId, batchId:rows[0].batch_id});
  return rows.map(row => row.code);
}

export async function retireAccessCode(id: string, actorId: string, requestDelete: boolean) {
  if (requestDelete) {
    // Os legados podem ter resgates na tabela anterior. Preserve-os.
    const removed = await supabase.from('access_codes').delete().eq('id', id)
      .not('coupon_type','is',null).select('id').maybeSingle();
    if (removed.data) {
      console.info('[ops/access-codes] delete', {actorId, accessCodeId:id});
      return 'deleted';
    }
    if (removed.error && removed.error.code !== '23503') throw removed.error;
  }
  const {data,error} = await supabase.from('access_codes').update({
    archived_at:new Date().toISOString(), is_active:false,
  }).eq('id',id).select('id').maybeSingle();
  if (error) throw error;
  if (!data) throw new OpsRegistryError(404,'Código não encontrado');
  console.info('[ops/access-codes] archive', {actorId, accessCodeId:id});
  return 'archived';
}

export async function updateCodeRules(id:string, input:{reason:string;note:string|null;expires_at:string;max_uses:number|null;product_types:string[]},actorId:string) {
  const {data,error}=await supabase.from('access_codes').update({
    ...input, updated_at:new Date().toISOString(),
  }).eq('id',id).is('archived_at',null).select(COLUMNS).maybeSingle();
  if (error) throw error;
  if (!data) throw new OpsRegistryError(404,'Código não encontrado');
  console.info('[ops/access-codes] edit',{actorId,accessCodeId:id});
  return data;
}

export async function getCouponUsage(id:string) {
  const uses: {date:string;account:string;paid:number|null}[] = [];
  let totalCents = 0;
  const limit=100;
  for (let offset=0;;offset+=limit) {
    const {data,error}=await supabase.from('access_code_uses')
      .select('id,used_at,user_email,stripe_session_id').eq('code_id',id).neq('source','reserved')
      .order('used_at',{ascending:false}).order('id').range(offset,offset+limit-1);
    if (error) throw error;
    const rows=data ?? [];
    const ids=rows.flatMap(row=>row.stripe_session_id ? [row.stripe_session_id as string] : []);
    const paid=new Map<string,number>();
    if (ids.length) {
      const receipts=await supabase.from('subscriptions').select('stripe_session_id,amount_paid')
        .in('stripe_session_id',ids).is('refunded_at',null);
      if (receipts.error) throw receipts.error;
      for (const sub of receipts.data ?? []) {
        if (typeof sub.amount_paid==='number') paid.set(sub.stripe_session_id,sub.amount_paid);
      }
    }
    for (const row of rows) {
      const amount=paid.get(row.stripe_session_id) ?? null;
      totalCents+=amount ?? 0;
      uses.push({date:row.used_at,account:row.user_email ? row.user_email.slice(0,1)+'•••' : '•••',paid:amount});
    }
    if (rows.length<limit) break;
  }
  return {uses,totalCents};
}
