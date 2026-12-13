import { supabase } from '../db/supabase';
import {
  assertPromotionRespectsFloors,
  fetchProductPriceMap,
} from '../pricing/product-prices-db';
import type { ProductType } from '../payments/stripe';
import {
  assertRegistryReady,
  OpsRegistryError,
  registryState,
  type RegistryState,
} from './registry';
import { invalidatePromotionsCache } from '../cache/memo';

const COLUMNS =
  'id, name, product_types, discount_type, discount_value, starts_at, ends_at, is_active, deactivated_at, created_at, archived_at, banner_text, stripe_coupon_id, stripe_promo_code';

export interface OpsPromotionRow {
  id: string;
  name: string;
  product_types: string[];
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  deactivated_at: string | null;
  archived_at: string | null;
  created_at: string;
  banner_text: string | null;
  stripe_coupon_id: string | null;
  stripe_promo_code: string | null;
  state: RegistryState | 'archived';
}

type PromotionDbRow = Omit<OpsPromotionRow, 'state'>;

function toRow(row: PromotionDbRow): OpsPromotionRow {
  return {
    ...row,
    product_types: row.product_types ?? [],
    banner_text: row.banner_text ?? null,
    stripe_coupon_id: row.stripe_coupon_id ?? null,
    stripe_promo_code: row.stripe_promo_code ?? null,
    state: row.archived_at ? 'archived' : registryState(row),
  };
}

export interface ListPromotionsParams {
  state?: RegistryState | 'archived';
  page: number;
  perPage: number;
}

export interface ListPromotionsResult {
  promotions: OpsPromotionRow[];
  total: number;
  page: number;
  per_page: number;
}

export async function listPromotions(params: ListPromotionsParams): Promise<ListPromotionsResult> {
  const now = new Date().toISOString();
  const from = (params.page - 1) * params.perPage;
  const to = from + params.perPage - 1;

  let query = supabase
    .from('promotions')
    .select(COLUMNS, { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (params.state === 'archived') query=query.not('archived_at','is',null);
  else query=query.is('archived_at',null);
  if (params.state === 'inactive') {
    query = query.eq('is_active', false);
  } else if (params.state === 'scheduled') {
    query = query.eq('is_active', true).gt('starts_at', now);
  } else if (params.state === 'expired') {
    query = query.eq('is_active', true).lte('ends_at', now);
  } else if (params.state === 'active') {
    query = query.eq('is_active', true).lte('starts_at', now).gt('ends_at', now);
  }

  const { data, error, count } = await query;
  assertRegistryReady(error);
  if (error) throw error;

  return {
    promotions: ((data ?? []) as PromotionDbRow[]).map(toRow),
    total: count ?? 0,
    page: params.page,
    per_page: params.perPage,
  };
}

export interface CreatePromotionInput {
  name: string;
  productTypes: string[];
  discountType: 'percent' | 'fixed';
  discountValue: number;
  startsAt: string | null;
  endsAt: string;
  bannerText: string | null;
  actorId: string;
}

export async function createPromotion(input: CreatePromotionInput, editId?: string): Promise<OpsPromotionRow> {
  const priceMap = await fetchProductPriceMap();
  const targets =
    input.productTypes.length > 0
      ? (input.productTypes as ProductType[])
      : (['nome_social', 'nome_bebe', 'nome_empresa'] as ProductType[]);
  assertPromotionRespectsFloors(targets, priceMap, input.discountType, input.discountValue);

  const values = {
      name: input.name,
      product_types: input.productTypes,
      discount_type: input.discountType,
      discount_value: input.discountValue,
      ...(input.startsAt ? { starts_at: input.startsAt } : {}),
      ends_at: input.endsAt,
      banner_text: input.bannerText,
  };
  const mutation = editId
    ? supabase.from('promotions').update({...values, updated_at:new Date().toISOString()}).eq('id',editId).is('archived_at',null)
    : supabase.from('promotions').insert({...values, created_by:input.actorId});
  const {data,error} = await mutation.select(COLUMNS)
    .single();

  assertRegistryReady(error);
  if (error) throw error;

  invalidatePromotionsCache();
  console.info(editId ? '[ops/promotions] edit' : '[ops/promotions] create', { actorId: input.actorId, promotionId: data.id });
  return toRow(data as PromotionDbRow);
}

export async function setPromotionActive(
  id: string,
  isActive: boolean,
  actorId: string,
): Promise<OpsPromotionRow> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('promotions')
    .update({ is_active: isActive, deactivated_at: isActive ? null : now, updated_at: now })
    .eq('id', id).is('archived_at',null)
    .select(COLUMNS)
    .maybeSingle();

  assertRegistryReady(error);
  if (error) throw error;
  if (!data) throw new OpsRegistryError(404, 'Promoção não encontrada');

  invalidatePromotionsCache();
  console.info('[ops/promotions] set-active', { actorId, promotionId: id, isActive });
  return toRow(data as PromotionDbRow);
}

export async function retirePromotion(id:string,actorId:string,requestDelete:boolean) {
  if (requestDelete) {
    // Apenas uma promoção ainda agendada e nunca alterada tem prova de que não circulou.
    const existing=await supabase.from('promotions').select('created_at,updated_at,starts_at,legacy_hq_id')
      .eq('id',id).maybeSingle();
    if (existing.error) throw existing.error;
    const row=existing.data;
    if (row && !row.legacy_hq_id && row.created_at===row.updated_at && Date.parse(row.starts_at)>Date.now()) {
      const removed=await supabase.from('promotions').delete().eq('id',id)
        .eq('updated_at',row.updated_at).eq('starts_at',row.starts_at)
        .gt('starts_at',new Date().toISOString()).select('id').maybeSingle();
      if (removed.error) throw removed.error;
      if (removed.data) {
        invalidatePromotionsCache();
        console.info('[ops/promotions] delete',{actorId,promotionId:id});
        return 'deleted';
      }
    }
  }
  // Pagamentos anteriores não têm promotion_id persistido na assinatura.
  const {data,error}=await supabase.from('promotions').update({
    is_active:false, archived_at:new Date().toISOString(),
  }).eq('id',id).select('id').maybeSingle();
  if (error) throw error;
  if (!data) throw new OpsRegistryError(404,'Promoção não encontrada');
  invalidatePromotionsCache();
  console.info('[ops/promotions] archive',{actorId,promotionId:id});
  return 'archived';
}
