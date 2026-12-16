import { reportRouteError } from '../../../sentry/fluxo';
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { createAccessCode, createCouponBatch, listAccessCodes } from '@/backend/ops/accessCodes';
import { OpsRegistryError } from '@/backend/ops/registry';
import {
  couponEligibilitySchema,
  discountInRange,
  pageSchema,
  productTypesSchema,
  readQuery,
  stateSchema,
} from '@/backend/ops/registrySchemas';
import { opsGate, opsJson } from '@/backend/security/opsGate';

const KINDS = ['trial', 'gift', 'coupon'] as const;

const querySchema = z.object({
  q: z.string().trim().max(60).optional(),
  kind: z.enum(KINDS).optional(),
  state: z.union([stateSchema,z.enum(['closed','exhausted','archived'])]).optional(),
  ...pageSchema,
});

const createSchema = z
  .object({
    code: z
      .string()
      .trim()
      .transform((value) => value.toUpperCase())
      .pipe(z.string().regex(/^[A-Z0-9-]{4,32}$/, 'Código com 4 a 32 letras, números ou hífen')),
    kind: z.enum(KINDS),
    coupon_type: z.enum(['campanha','presente','pessoal','lote','trial']),
    quantity: z.number().int().min(1).max(1000).optional(),
    reason: z.enum(['campanha','desculpas','parceiro','retencao','teste']),
    starts_at: z.string().datetime({ offset: true }).optional(),
    bound_email: z.string().trim().email().max(254).toLowerCase().optional(),
    product_types: productTypesSchema,
    trial_days: z.number().int().min(1).max(365).nullable().optional(),
    discount_type: z.enum(['percent', 'fixed']).nullable().optional(),
    discount_value: z.number().int().positive().nullable().optional(),
    expires_at: z.string().datetime({ offset: true }),
    max_uses: z.number().int().min(1).max(100000).nullable().optional(),
    ...couponEligibilitySchema.partial().shape,
    note: z
      .string()
      .trim()
      .max(200)
      .nullable()
      .optional()
      .transform((value) => value || null),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (body.coupon_type === 'lote' && (!body.quantity || !/^[A-HJ-NP-Z2-9-]{4,18}$/.test(body.code))) {
      ctx.addIssue({ code: 'custom', message: 'Informe a quantidade e um prefixo de 4 a 18 caracteres sem 0, O, 1 ou I.' });
    }
    if ((body.coupon_type === 'trial') !== (body.kind !== 'coupon')
        || ((body.coupon_type === 'pessoal') !== Boolean(body.bound_email))
        || (body.coupon_type === 'campanha' && !body.starts_at)
        || (body.starts_at && Date.parse(body.starts_at) >= Date.parse(body.expires_at))) {
      ctx.addIssue({ code: 'custom', message: 'Confira o tipo, o destinatário e o período do código.' });
    }
    if (body.kind === 'coupon') {
      if (!body.discount_type || !body.discount_value) {
        ctx.addIssue({ code: 'custom', path: ['discount_value'], message: 'Informe o desconto do cupom' });
      } else if (!discountInRange(body.discount_type, body.discount_value)) {
        ctx.addIssue({ code: 'custom', path: ['discount_value'], message: 'Desconto fora do limite' });
      }
      if (body.trial_days) {
        ctx.addIssue({ code: 'custom', path: ['trial_days'], message: 'Cupom não tem dias de acesso' });
      }
    } else {
      if (!body.trial_days) {
        ctx.addIssue({ code: 'custom', path: ['trial_days'], message: 'Informe os dias de acesso' });
      }
      if (body.discount_type || body.discount_value) {
        ctx.addIssue({ code: 'custom', path: ['discount_value'], message: 'Acesso liberado não tem desconto' });
      }
      if (body.new_customers_only || body.excluded_user_ids?.length) {
        ctx.addIssue({ code: 'custom', path: ['kind'], message: 'Restrições de elegibilidade se aplicam apenas a cupons' });
      }
    }
    if (body.expires_at && new Date(body.expires_at).getTime() <= Date.now()) {
      ctx.addIssue({ code: 'custom', path: ['expires_at'], message: 'A validade deve estar no futuro' });
    }
  });

function failure(error: unknown, action: string): Response {
  if (error instanceof OpsRegistryError) return opsJson({ error: error.message }, error.status);
  console.error(`[ops/access-codes] falha ao ${action}`, error instanceof Error ? error.message : 'erro');
  reportRouteError('ops', error, { rota: 'ops/access-codes' });
  return opsJson({ error: `Erro ao ${action} código` }, 500);
}

export const GET: APIRoute = async ({ request, url, locals }) => {
  const gate = await opsGate(request, locals, 'access-codes');
  if (gate instanceof Response) return gate;

  const parsed = querySchema.safeParse(readQuery(url, ['q', 'kind', 'state', 'page', 'per_page']));
  if (!parsed.success) return opsJson({ error: 'Parâmetros inválidos' }, 400);

  try {
    return opsJson(
      await listAccessCodes({
        q: parsed.data.q || undefined,
        kind: parsed.data.kind,
        state: parsed.data.state,
        page: parsed.data.page,
        perPage: parsed.data.per_page,
      }),
    );
  } catch (error) {
    return failure(error, 'listar');
  }
};

export const POST: APIRoute = async ({ request, locals }) => {
  const gate = await opsGate(request, locals, 'access-codes');
  if (gate instanceof Response) return gate;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return opsJson({ error: 'Corpo inválido' }, 400);
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return opsJson({ error: parsed.error.issues[0]?.message ?? 'Parâmetros inválidos' }, 400);
  }

  const data = parsed.data;
  try {
    const input = {
      code: data.code,
      kind: data.kind,
      couponType: data.coupon_type,
      reason: data.reason,
      startsAt: data.starts_at ?? null,
      boundEmail: data.bound_email ?? null,
      productTypes: data.product_types,
      trialDays: data.kind === 'coupon' ? null : (data.trial_days ?? null),
      discountType: data.kind === 'coupon' ? (data.discount_type ?? null) : null,
      discountValue: data.kind === 'coupon' ? (data.discount_value ?? null) : null,
      expiresAt: data.expires_at ?? null,
      note: data.note ?? null,
      maxUses: ['presente','pessoal','lote'].includes(data.coupon_type) ? 1 : data.max_uses ?? null,
      excludedUserIds: data.excluded_user_ids ?? [],
      newCustomersOnly: data.new_customers_only ?? false,
      actorId: gate.profile.id,
    };
    if (data.coupon_type === 'lote' && data.quantity) {
      const codes = await createCouponBatch(input, data.quantity);
      return opsJson({ codes }, 201);
    }
    const accessCode = await createAccessCode(input);
    return opsJson({ access_code: accessCode }, 201);
  } catch (error) {
    return failure(error, 'criar');
  }
};
