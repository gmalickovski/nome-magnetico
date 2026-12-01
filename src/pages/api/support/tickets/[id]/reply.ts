import type { APIRoute } from 'astro';
import { z } from 'zod';
import { supabase } from '../../../../../backend/db/supabase';
import {
  enforceApiRateLimits,
  getClientIp,
  hashClientIp,
} from '../../../../../backend/security/apiRateLimit';
import {
  CustomerTicketError,
  replyToCustomerSupportTicket,
} from '../../../../../backend/support/customer-tickets';

const paramsSchema = z.object({
  id: z.string().uuid(),
});

const replySchema = z.object({
  content: z
    .string()
    .trim()
    .min(2, 'Sua resposta deve ter ao menos 2 caracteres.')
    .max(5000, 'Sua resposta pode ter no máximo 5.000 caracteres.'),
  clientRequestId: z.string().uuid('Identificador da solicitação inválido.'),
});

function json(body: object, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export const POST: APIRoute = async ({ params, request, locals, clientAddress }) => {
  const user = locals.user;
  if (!user) {
    return json({ error: 'Não autenticado.' }, 401);
  }

  if (!isSameOrigin(request)) {
    return json({ error: 'Origem não autorizada.' }, 403);
  }

  const parsedParams = paramsSchema.safeParse({ id: params.id });
  if (!parsedParams.success) {
    return json({ error: 'Identificador de chamado inválido.' }, 400);
  }

  const rawBody = await request.json().catch(() => null);
  const parsedBody = replySchema.safeParse(rawBody);
  if (!parsedBody.success) {
    return json(
      { error: parsedBody.error.issues[0]?.message ?? 'Dados inválidos.' },
      400,
    );
  }

  const ipHash = hashClientIp(getClientIp(request, clientAddress));
  const rateResult = await enforceApiRateLimits(
    supabase,
    [
      { key: `support_reply:user:${user.id}`, limit: 20, windowSeconds: 900 },
      { key: `support_reply:ip:${ipHash}`, limit: 40, windowSeconds: 900 },
    ],
    'support_reply',
  );

  if (!rateResult.allowed) {
    return json({ error: rateResult.message }, rateResult.status);
  }

  try {
    const result = await replyToCustomerSupportTicket({
      userId: user.id,
      ticketId: parsedParams.data.id,
      content: parsedBody.data.content,
      clientRequestId: parsedBody.data.clientRequestId,
    });

    return json({ ok: true, ...result }, result.duplicate ? 200 : 201);
  } catch (err) {
    if (err instanceof CustomerTicketError) {
      return json({ error: err.message }, err.status);
    }
    console.error(
      JSON.stringify({
        scope: 'customer_ticket_reply',
        ok: false,
        ticketId: parsedParams.data.id,
      }),
    );
    return json(
      { error: 'Não foi possível enviar sua resposta agora. Tente novamente.' },
      500,
    );
  }
};
