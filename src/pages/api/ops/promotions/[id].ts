import { reportRouteError } from '../../../../sentry/fluxo';
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { retirePromotion, setPromotionActive } from '@/backend/ops/promotions';
import { OpsRegistryError } from '@/backend/ops/registry';
import { toggleSchema } from '@/backend/ops/registrySchemas';
import { opsGate, opsJson } from '@/backend/security/opsGate';

const idSchema = z.string().uuid();

export const PATCH: APIRoute = async ({ request, params, locals }) => {
  const gate = await opsGate(request, locals, 'promotions');
  if (gate instanceof Response) return gate;

  const id = idSchema.safeParse(params.id);
  if (!id.success) return opsJson({ error: 'Promoção inválida' }, 400);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return opsJson({ error: 'Corpo inválido' }, 400);
  }

  const parsed = toggleSchema.safeParse(body);
  if (!parsed.success) return opsJson({ error: 'Parâmetros inválidos' }, 400);

  try {
    const promotion = await setPromotionActive(id.data, parsed.data.is_active, gate.profile.id);
    return opsJson({ promotion });
  } catch (error) {
    if (error instanceof OpsRegistryError) return opsJson({ error: error.message }, error.status);
    console.error('[ops/promotions] falha ao atualizar', error instanceof Error ? error.message : 'erro');
    reportRouteError('ops', error, { rota: 'ops/promotions/id' });
    return opsJson({ error: 'Erro ao atualizar promoção' }, 500);
  }
};

export const DELETE: APIRoute = async ({request,params,locals,url}) => {
  const gate=await opsGate(request,locals,'promotions');
  if (gate instanceof Response) return gate;
  const id=idSchema.safeParse(params.id);
  if (!id.success) return opsJson({error:'Promoção inválida'},400);
  try {
    const action=await retirePromotion(id.data,gate.profile.id,url.searchParams.get('mode')==='delete');
    return opsJson({action});
  } catch(error) {
    if (error instanceof OpsRegistryError) return opsJson({error:error.message},error.status);
    reportRouteError('ops',error,{rota:'ops/promotions/id'});
    return opsJson({error:'Falha ao arquivar promoção'},500);
  }
};
