import type { APIRoute } from 'astro';
import { z } from 'zod';
import { discountSchema, discountInRange, productTypesSchema } from '@/backend/ops/registrySchemas';
import { opsGate, opsJson } from '@/backend/security/opsGate';
import { fetchProductPriceMap } from '@/backend/pricing/product-prices-db';
import { getEffectivePriceCore } from '@/backend/pricing/service';

const schema = discountSchema
  .extend({ product_types: productTypesSchema, kind: z.enum(['coupon', 'promotion']) })
  .strict()
  .refine((row) => discountInRange(row.discount_type, row.discount_value));

export const POST: APIRoute = async ({ request, locals }) => {
  const gate = await opsGate(request, locals, 'promotions');
  if (gate instanceof Response) return gate;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return opsJson({ error: 'Confira o desconto e os produtos.' }, 400);
  const { kind, discount_type, discount_value, product_types } = parsed.data;
  const priceMap = await fetchProductPriceMap();
  if (!priceMap.size) return opsJson({ error: 'Catálogo indisponível.' }, 503);
  const preview = await Promise.all(
    [...priceMap.values()]
      .filter((row) => row.is_active && (!product_types.length || product_types.includes(row.product_type)))
      .map(async (row) => {
        const effective = await getEffectivePriceCore({
          productType: row.product_type,
          priceMap,
          requireCatalog: true,
          ...(kind === 'coupon'
            ? {
                couponValidation: {
                  valid: true,
                  discountPercent: discount_type === 'percent' ? discount_value : null,
                  discountAmountBrl: discount_type === 'fixed' ? discount_value / 100 : null,
                },
              }
            : {
                promotion: {
                  id: 'preview',
                  name: 'Prévia',
                  bannerText: null,
                  productType: row.product_type,
                  discountType: discount_type,
                  discountValue: discount_type === 'fixed' ? discount_value / 100 : discount_value,
                  endDate: '',
                  stripeCouponId: null,
                  stripePromoCode: null,
                },
              }),
        });
        return { label: row.label, base: row.base_cents, min: row.min_cents, final: effective.final_cents };
      }),
  );
  return opsJson({ preview });
};
