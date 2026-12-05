import type { APIRoute } from 'astro';
import { z } from 'zod';
import {
  CustomerTicketError,
  readCustomerSupportTicket,
} from '../../../../backend/support/customer-tickets';
import { reportRouteError } from '../../../../sentry/fluxo';

const paramsSchema = z.object({
  id: z.string().uuid(),
});

function json(body: object, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export const GET: APIRoute = async ({ params, locals, url }) => {
  const user = locals.user;
  if (!user) {
    return json({ error: 'Não autenticado.' }, 401);
  }

  const parsedParams = paramsSchema.safeParse({ id: params.id });
  if (!parsedParams.success) {
    return json({ error: 'Identificador de chamado inválido.' }, 400);
  }

  const cursor = url.searchParams.get('cursor');

  try {
    const ticket = await readCustomerSupportTicket(user.id, parsedParams.data.id, cursor);
    if (!ticket) {
      return json({ error: 'Chamado não encontrado.' }, 404);
    }
    return json({ ticket });
  } catch (err) {
    if (err instanceof CustomerTicketError) {
      return json({ error: err.message }, err.status);
    }
    console.error(
      JSON.stringify({
        scope: 'customer_ticket_get',
        ok: false,
        ticketId: parsedParams.data.id,
      }),
    );
    reportRouteError('suporte_contato', err, { rota: '/api/support/tickets/[id]', status: 500 });
    return json({ error: 'Não foi possível carregar o chamado.' }, 500);
  }
};
