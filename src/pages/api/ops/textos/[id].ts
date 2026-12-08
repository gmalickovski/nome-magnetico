import type { APIRoute } from 'astro';
import { z } from 'zod';
import { acaoTextoSchema, detalharTextoOps, editarTextoOps, TextosOpsError } from '@/backend/ops/textos';
import { opsGate, opsJson } from '@/backend/security/opsGate';
import { reportRouteError } from '@/sentry/fluxo';

const idSchema = z.string().uuid();
const responderErro = (error: unknown) => {
  if (error instanceof TextosOpsError) return opsJson({ error: error.message }, error.status);
  reportRouteError('ops', new Error('Falha na edição de textos'), { rota: 'ops/textos/id' });
  return opsJson({ error: 'Não foi possível concluir a operação.' }, 500);
};

export const GET: APIRoute = async ({ request, locals, params }) => {
  const gate = await opsGate(request, locals, 'textos');
  if (gate instanceof Response) return gate;
  const id = idSchema.safeParse(params.id);
  if (!id.success) return opsJson({ error: 'Texto inválido.' }, 400);
  try {
    return opsJson(await detalharTextoOps(id.data));
  } catch (error) {
    return responderErro(error);
  }
};

export const PATCH: APIRoute = async ({ request, locals, params }) => {
  const gate = await opsGate(request, locals, 'textos');
  if (gate instanceof Response) return gate;
  const id = idSchema.safeParse(params.id);
  const acao = acaoTextoSchema.safeParse(await request.json().catch(() => null));
  if (!id.success || !acao.success) return opsJson({ error: 'Dados da edição inválidos.' }, 400);
  try {
    return opsJson({ ficha: await editarTextoOps(id.data, acao.data, gate.profile.id) });
  } catch (error) {
    return responderErro(error);
  }
};
