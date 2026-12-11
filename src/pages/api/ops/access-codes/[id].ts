import { reportRouteError } from '../../../../sentry/fluxo';
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getCouponUsage, updateCodeRules, retireAccessCode, setAccessCodeActive, setCouponEligibility } from '@/backend/ops/accessCodes';
import { OpsRegistryError } from '@/backend/ops/registry';
import { couponEligibilitySchema, productTypesSchema, toggleSchema } from '@/backend/ops/registrySchemas';
import { opsGate, opsJson } from '@/backend/security/opsGate';

const idSchema = z.string().uuid();
const eligibilitySchema = couponEligibilitySchema.strict();
const rulesSchema = z.object({
  reason:z.enum(['campanha','desculpas','parceiro','retencao','teste']),
  note:z.string().trim().max(200).nullable(),
  expires_at:z.string().datetime({offset:true}).refine(value=>Date.parse(value)>Date.now(),'A validade deve estar no futuro'),
  max_uses:z.number().int().min(1).max(100000).nullable(),
  product_types:productTypesSchema,
}).strict();
const patchSchema = z.union([toggleSchema, eligibilitySchema, rulesSchema]);

export const PATCH: APIRoute = async ({ request, params, locals }) => {
  const gate = await opsGate(request, locals, 'access-codes');
  if (gate instanceof Response) return gate;

  const id = idSchema.safeParse(params.id);
  if (!id.success) return opsJson({ error: 'Código inválido' }, 400);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return opsJson({ error: 'Corpo inválido' }, 400);
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    const eligibility = eligibilitySchema.safeParse(body);
    const uuidError = eligibility.error?.issues.find((issue) =>
      issue.path[0] === 'excluded_user_ids' && issue.path.length > 1,
    );
    return opsJson({ error: uuidError?.message ?? 'Parâmetros inválidos' }, 400);
  }

  try {
    const update = parsed.data;
    if ('reason' in update) {
      return opsJson({access_code:await updateCodeRules(id.data,update,gate.profile.id)});
    }
    const accessCode = 'is_active' in update
      ? await setAccessCodeActive(id.data, update.is_active, gate.profile.id)
      : await setCouponEligibility(id.data, update, gate.profile.id);
    return opsJson({ access_code: accessCode });
  } catch (error) {
    if (error instanceof OpsRegistryError) return opsJson({ error: error.message }, error.status);
    console.error('[ops/access-codes] falha ao atualizar', error instanceof Error ? error.message : 'erro');
    reportRouteError('ops', error, { rota: 'ops/access-codes/id' });
    return opsJson({ error: 'Erro ao atualizar código' }, 500);
  }
};

export const DELETE: APIRoute = async ({request,params,locals,url}) => {
  const gate = await opsGate(request,locals,'access-codes');
  if (gate instanceof Response) return gate;
  const id = idSchema.safeParse(params.id);
  if (!id.success) return opsJson({error:'Código inválido'},400);
  try {
    return opsJson({action:await retireAccessCode(id.data,gate.profile.id,url.searchParams.get('mode')==='delete')});
  } catch(error) {
    if (error instanceof OpsRegistryError) return opsJson({error:error.message},error.status);
    reportRouteError('ops',error,{rota:'ops/access-codes/id'});
    return opsJson({error:'Falha ao encerrar o código'},500);
  }
};

export const GET: APIRoute = async ({request,params,locals}) => {
  const gate=await opsGate(request,locals,'access-codes');
  if (gate instanceof Response) return gate;
  const id=idSchema.safeParse(params.id);
  if (!id.success) return opsJson({error:'Código inválido'},400);
  try { return opsJson(await getCouponUsage(id.data)); }
  catch(error) {
    reportRouteError('ops',error,{rota:'ops/access-codes/id'});
    return opsJson({error:'Erro ao consultar os usos do código'},500);
  }
};
