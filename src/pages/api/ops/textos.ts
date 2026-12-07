import type { APIRoute } from 'astro';
import { consultaTextosSchema, listarTextosOps, TextosOpsError } from '@/backend/ops/textos';
import { opsGate, opsJson } from '@/backend/security/opsGate';
import { reportRouteError } from '@/sentry/fluxo';

export const GET: APIRoute = async ({ request, locals, url }) => {
  const gate = await opsGate(request, locals, 'textos');
  if (gate instanceof Response) return gate;
  const filtro = consultaTextosSchema.safeParse(Object.fromEntries(url.searchParams));
  if (!filtro.success) return opsJson({ error: 'Parâmetros inválidos.' }, 400);
  try {
    return opsJson(await listarTextosOps(filtro.data));
  } catch (error) {
    if (error instanceof TextosOpsError) return opsJson({ error: error.message }, error.status);
    reportRouteError('ops', new Error('Falha ao listar textos'), { rota: 'ops/textos' });
    return opsJson({ error: 'Não foi possível listar os textos.' }, 500);
  }
};
