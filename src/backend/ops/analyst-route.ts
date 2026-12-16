import type { APIRoute } from 'astro';
import { opsGate, opsJson } from '@/backend/security/opsGate';
import { reportRouteError } from '@/sentry/fluxo';

/** Explicit ops routes only; do not proxy arbitrary public API paths. */
export function analystRoute(handler: APIRoute): APIRoute {
  return async (context) => {
    const gate = await opsGate(context.request, context.locals, 'analise');
    if (gate instanceof Response) return gate;
    try {
      const response = await handler(context);
      const headers = new Headers(response.headers);
      headers.set('Cache-Control', 'private, no-store');
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    } catch (error) {
      reportRouteError('ops', error, { rota: 'ops/analise' });
      return opsJson({ error: 'Não foi possível concluir a operação da análise' }, 500);
    }
  };
}
