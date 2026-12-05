import type { APIRoute } from 'astro';
import { z } from 'zod';
import { isValidInternalSecret } from '../../../../backend/security/internalSecret';
import {
  claimSupportEffect,
  completeSupportEffect,
  correlateEmailReply,
  createTicketFromEmail,
  getTicketProviderRefs,
  linkTicketProviders,
  reconcileSupportEffect,
  recordTeamReply,
  resolveSupportIntake,
  supportIntakeEventSchema,
} from '../../../../backend/support/ingest';
import { reportRouteError } from '../../../../sentry/fluxo';

const createFromEmailSchema = z.object({
  action: z.literal('create_from_email'),
  mailbox: z.string().email(),
  gmailMessageId: z.string().min(1),
  gmailThreadId: z.string().min(1),
  mimeMessageId: z.string().nullable().optional(),
  contactEmail: z.string().email(),
  contactName: z.string().nullable().optional(),
  subject: z.string().min(1),
  content: z.string().min(1),
  receivedAt: z.string().datetime().nullable().optional(),
});

const correlateEmailReplySchema = z.object({
  action: z.literal('correlate_email_reply'),
  mailbox: z.string().email(),
  gmailMessageId: z.string().min(1),
  gmailThreadId: z.string().nullable().optional(),
  mimeMessageId: z.string().nullable().optional(),
  inReplyTo: z.string().nullable().optional(),
  referencesHeader: z.string().nullable().optional(),
  senderEmail: z.string().email(),
  content: z.string().min(1),
  receivedAt: z.string().datetime().nullable().optional(),
});

const recordTeamReplySchema = z.object({
  action: z.literal('record_team_reply'),
  ticketId: z.string().uuid(),
  content: z.string().min(1),
  channel: z.enum(['email', 'panel']).optional(),
  deliveryStatus: z.enum(['pending', 'sent', 'uncertain', 'failed']).optional(),
  gmailMailbox: z.string().email().nullable().optional(),
  gmailMessageId: z.string().nullable().optional(),
  gmailThreadId: z.string().nullable().optional(),
  mimeMessageId: z.string().nullable().optional(),
  inReplyTo: z.string().nullable().optional(),
  referencesHeader: z.string().nullable().optional(),
  nextStatus: z.enum(['open', 'in_progress', 'resolved', 'closed']).nullable().optional(),
});

const claimEffectSchema = z.object({
  action: z.literal('claim_effect'),
  effectKey: z.string().min(1).max(200),
  ticketId: z.string().uuid(),
  effectType: z.string().min(1).max(80),
  destination: z.string().nullable().optional(),
});

const completeEffectSchema = z.object({
  action: z.literal('complete_effect'),
  effectKey: z.string().min(1).max(200),
  status: z.enum(['sent', 'uncertain', 'failed']),
  providerRef: z.string().nullable().optional(),
  destination: z.string().nullable().optional(),
  lastError: z.string().max(300).nullable().optional(),
});

const reconcileEffectSchema = z.object({
  action: z.literal('reconcile_effect'),
  effectKey: z.string().min(1).max(200),
  confirmedSent: z.boolean(),
  providerRef: z.string().nullable().optional(),
  destination: z.string().nullable().optional(),
  lastError: z.string().max(300).nullable().optional(),
});

const linkProvidersSchema = z.object({
  action: z.literal('link_providers'),
  ticketId: z.string().uuid(),
  notionPageId: z.string().nullable().optional(),
  slackThreadTs: z.string().nullable().optional(),
  slackChannelId: z.string().nullable().optional(),
  gmailMailbox: z.string().email().nullable().optional(),
  gmailThreadId: z.string().nullable().optional(),
  gmailMessageId: z.string().nullable().optional(),
  mimeMessageId: z.string().nullable().optional(),
});

const getTicketRefsSchema = z.object({
  action: z.literal('get_ticket_refs'),
  ticketId: z.string().uuid(),
});

const resolveIntakeSchema = z.object({
  action: z.literal('resolve_intake'),
  event: supportIntakeEventSchema,
});

const ingestSchema = z.discriminatedUnion('action', [
  resolveIntakeSchema,
  createFromEmailSchema,
  correlateEmailReplySchema,
  recordTeamReplySchema,
  claimEffectSchema,
  completeEffectSchema,
  reconcileEffectSchema,
  linkProvidersSchema,
  getTicketRefsSchema,
]);

function json(body: object, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export const POST: APIRoute = async ({ request }) => {
  if (!isValidInternalSecret(request.headers.get('x-internal-secret'))) {
    return json({ error: 'Não autorizado' }, 401);
  }

  const body = await request.json().catch(() => null);
  const parsed = ingestSchema.safeParse(body);
  if (!parsed.success) {
    return json({ error: 'Payload inválido', details: parsed.error.issues[0]?.message }, 400);
  }

  try {
    const data = parsed.data;
    switch (data.action) {
      case 'resolve_intake': {
        if (data.event.origem === 'gmail') {
          return json({ error: 'Resolução de entrada por Gmail indisponível nesta etapa.' }, 503);
        }
        const result = await resolveSupportIntake(data.event);
        return json(result, result.context.situacao_cadastro === 'desconhecido' && result.context.acao_chamado !== 'revisao'
          ? 503
          : 200);
      }
      case 'create_from_email': {
        const result = await createTicketFromEmail(data);
        return json({ ok: true, ...result });
      }
      case 'correlate_email_reply': {
        const result = await correlateEmailReply(data);
        return json({ ok: true, ...result });
      }
      case 'record_team_reply': {
        const result = await recordTeamReply(data);
        return json({ ok: true, ...result });
      }
      case 'claim_effect': {
        const result = await claimSupportEffect(data);
        return json({ ok: true, ...result });
      }
      case 'complete_effect': {
        await completeSupportEffect(data);
        return json({ ok: true });
      }
      case 'reconcile_effect': {
        const result = await reconcileSupportEffect(data);
        return json({ ok: true, ...result });
      }
      case 'link_providers': {
        await linkTicketProviders(data);
        return json({ ok: true });
      }
      case 'get_ticket_refs': {
        const refs = await getTicketProviderRefs(data.ticketId);
        if (!refs) return json({ error: 'Chamado não encontrado' }, 404);
        return json({ ok: true, ...refs });
      }
    }
  } catch (err) {
    const code = err instanceof Error ? err.message : 'unknown';
    console.error(JSON.stringify({ scope: 'support_ingest_api', ok: false, errorCode: code }));
    if (code === 'support_ticket_not_found') {
      return json({ error: 'Chamado não encontrado' }, 404);
    }
    reportRouteError('ops', err, { rota: '/api/internal/support/ingest', status: 500 });
    return json({ error: 'Falha ao processar operação de suporte' }, 500);
  }
};
