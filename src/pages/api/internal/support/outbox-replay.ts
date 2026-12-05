import type { APIRoute } from 'astro';
import { z } from 'zod';
import { isValidInternalSecret } from '../../../../backend/security/internalSecret';
import { replayPendingSupportEvents } from '../../../../backend/support/outbox';
import { reportRouteError } from '../../../../sentry/fluxo';

const replaySchema = z
  .object({
    limit: z.number().int().min(1).max(100).optional(),
    eventId: z.string().min(1).max(200).optional(),
    includeUncertain: z.boolean().optional(),
  })
  .optional();

function json(body: object, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export const POST: APIRoute = async ({ request }) => {
  if (!isValidInternalSecret(request.headers.get('x-internal-secret'))) {
    return json({ error: 'Não autorizado' }, 401);
  }

  const rawBody = await request.json().catch(() => ({}));
  const parsed = replaySchema.safeParse(rawBody);
  if (!parsed.success) {
    return json({ error: 'Parâmetros inválidos' }, 400);
  }

  try {
    const summary = await replayPendingSupportEvents(parsed.data ?? {});
    return json({ ok: true, ...summary });
  } catch (err) {
    const code = err instanceof Error ? err.message : 'unknown';
    console.error(JSON.stringify({ scope: 'support_outbox_replay_api', ok: false, errorCode: code }));
    reportRouteError('ops', err, { rota: '/api/internal/support/outbox-replay', status: 500 });
    return json({ error: 'Falha ao reprocessar outbox de suporte' }, 500);
  }
};
