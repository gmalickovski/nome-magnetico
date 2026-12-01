import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as defaultSupabase } from '../db/supabase';
import { readServerEnv } from '../env/runtime';
import { enqueueAndDispatchSupportEvent } from './outbox';
import type {
  SupportCustomerTicketDetail,
  SupportMessageChannel,
  SupportMessageSenderType,
  SupportPublicMessage,
} from '../../shared/support-tickets';

const MESSAGE_PAGE_SIZE = 30;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class CustomerTicketError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'CustomerTicketError';
    this.status = status;
  }
}

export function isPanelReplyEnabled(): boolean {
  return readServerEnv('SUPPORT_PANEL_REPLY_DISABLED') !== 'true';
}

export function encodeMessageCursor(createdAt: string, id: string): string {
  return `${createdAt}|${id}`;
}

export function parseMessageCursor(cursor?: string | null): { createdAt: string; id: string } | null {
  if (!cursor) return null;
  const idx = cursor.indexOf('|');
  if (idx <= 0) return null;
  const createdAt = cursor.slice(0, idx).trim();
  const id = cursor.slice(idx + 1).trim();
  if (!UUID_REGEX.test(id)) return null;
  const parsedDate = Date.parse(createdAt);
  if (Number.isNaN(parsedDate)) return null;
  return { createdAt: new Date(parsedDate).toISOString(), id };
}

function normalizeChannel(value: unknown): SupportMessageChannel {
  if (value === 'form' || value === 'email' || value === 'panel' || value === 'system') {
    return value;
  }
  return 'form';
}

function normalizeSenderType(value: unknown, isAdmin: unknown): SupportMessageSenderType {
  if (value === 'customer' || value === 'team' || value === 'system') {
    return value;
  }
  return isAdmin ? 'team' : 'customer';
}

interface RawMessageRow {
  id: string;
  is_admin?: boolean;
  sender_type?: string | null;
  channel?: string | null;
  visibility?: string | null;
  content: string;
  created_at: string;
}

function toPublicMessage(row: RawMessageRow): SupportPublicMessage | null {
  if (row.visibility && row.visibility !== 'public') {
    return null;
  }
  return {
    id: row.id,
    sender_type: normalizeSenderType(row.sender_type, row.is_admin),
    channel: normalizeChannel(row.channel),
    content: row.content,
    created_at: row.created_at,
  };
}

export async function readCustomerSupportTicket(
  userId: string,
  ticketId: string,
  cursorRaw?: string | null,
  db: SupabaseClient = defaultSupabase,
): Promise<SupportCustomerTicketDetail | null> {
  if (!UUID_REGEX.test(ticketId)) {
    return null;
  }

  let parsedCursor: { createdAt: string; id: string } | null = null;
  if (cursorRaw) {
    parsedCursor = parseMessageCursor(cursorRaw);
    if (!parsedCursor) {
      throw new CustomerTicketError(400, 'Cursor de paginação inválido.');
    }
  }

  const { data: ticket, error: ticketError } = await db
    .from('support_tickets')
    .select('id, ticket_number, subject, status, created_at, updated_at, last_message_at')
    .eq('id', ticketId)
    .eq('user_id', userId)
    .maybeSingle();

  if (ticketError) {
    throw new CustomerTicketError(500, 'Não foi possível carregar o chamado.');
  }
  if (!ticket) {
    return null;
  }

  let msgQuery = db
    .from('support_messages')
    .select('id, is_admin, sender_type, channel, visibility, content, created_at')
    .eq('ticket_id', ticket.id)
    .eq('visibility', 'public');

  if (parsedCursor) {
    msgQuery = msgQuery.or(
      `created_at.lt.${parsedCursor.createdAt},and(created_at.eq.${parsedCursor.createdAt},id.lt.${parsedCursor.id})`,
    );
  }

  const { data: rawMessages, error: msgError } = await msgQuery
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(MESSAGE_PAGE_SIZE + 1);

  if (msgError) {
    throw new CustomerTicketError(500, 'Não foi possível carregar as mensagens do chamado.');
  }

  const rows = (rawMessages ?? []) as RawMessageRow[];
  const hasOlderMessages = rows.length > MESSAGE_PAGE_SIZE;
  const pageSlice = rows
    .slice(0, MESSAGE_PAGE_SIZE)
    .map(toPublicMessage)
    .filter((item): item is SupportPublicMessage => item !== null)
    .reverse();

  const oldest = pageSlice[0];
  const nextCursor =
    hasOlderMessages && oldest ? encodeMessageCursor(oldest.created_at, oldest.id) : null;

  return {
    id: ticket.id,
    ticket_number: ticket.ticket_number ?? null,
    subject: ticket.subject,
    status: ticket.status,
    created_at: ticket.created_at,
    updated_at: ticket.updated_at ?? ticket.created_at,
    last_message_at: ticket.last_message_at ?? ticket.updated_at ?? ticket.created_at,
    messages: pageSlice,
    hasOlderMessages,
    nextCursor,
    replyEnabled: isPanelReplyEnabled(),
  };
}

export interface ReplyToCustomerTicketInput {
  userId: string;
  ticketId: string;
  content: string;
  clientRequestId: string;
}

export interface ReplyToCustomerTicketResult {
  duplicate: boolean;
  reopened: boolean;
  ticketStatus: string;
  message: SupportPublicMessage;
}

export async function replyToCustomerSupportTicket(
  input: ReplyToCustomerTicketInput,
  db: SupabaseClient = defaultSupabase,
): Promise<ReplyToCustomerTicketResult> {
  if (!isPanelReplyEnabled()) {
    throw new CustomerTicketError(
      503,
      'Respostas pelo painel estão temporariamente pausadas. Você pode responder pelo e-mail suporte@nomemagnetico.com.br.',
    );
  }

  if (!UUID_REGEX.test(input.ticketId)) {
    throw new CustomerTicketError(404, 'Chamado não encontrado.');
  }

  const { data: ticket, error: ticketError } = await db
    .from('support_tickets')
    .select(
      'id, user_id, ticket_number, subject, status, reopen_count, notion_page_id, slack_thread_ts, slack_channel_id, gmail_thread_id',
    )
    .eq('id', input.ticketId)
    .eq('user_id', input.userId)
    .maybeSingle();

  if (ticketError) {
    throw new CustomerTicketError(500, 'Não foi possível validar o chamado.');
  }
  if (!ticket) {
    throw new CustomerTicketError(404, 'Chamado não encontrado.');
  }

  const { data: existingMessage } = await db
    .from('support_messages')
    .select('id, is_admin, sender_type, channel, visibility, content, created_at')
    .eq('ticket_id', ticket.id)
    .eq('client_request_id', input.clientRequestId)
    .maybeSingle();

  if (existingMessage) {
    const publicMsg = toPublicMessage(existingMessage as RawMessageRow);
    if (publicMsg) {
      return {
        duplicate: true,
        reopened: false,
        ticketStatus: ticket.status,
        message: publicMsg,
      };
    }
  }

  const nowIso = new Date().toISOString();
  const trimmedContent = input.content.trim();

  const { data: inserted, error: insertError } = await db
    .from('support_messages')
    .insert({
      ticket_id: ticket.id,
      author_id: input.userId,
      is_admin: false,
      visibility: 'public',
      channel: 'panel',
      sender_type: 'customer',
      delivery_status: 'sent',
      client_request_id: input.clientRequestId,
      content: trimmedContent,
    })
    .select('id, is_admin, sender_type, channel, visibility, content, created_at')
    .single();

  if (insertError) {
    if (insertError.code === '23505') {
      const { data: dupRow } = await db
        .from('support_messages')
        .select('id, is_admin, sender_type, channel, visibility, content, created_at')
        .eq('ticket_id', ticket.id)
        .eq('client_request_id', input.clientRequestId)
        .maybeSingle();

      const dupMsg = dupRow ? toPublicMessage(dupRow as RawMessageRow) : null;
      if (dupMsg) {
        return {
          duplicate: true,
          reopened: false,
          ticketStatus: ticket.status,
          message: dupMsg,
        };
      }
    }
    throw new CustomerTicketError(500, 'Não foi possível registrar sua resposta. Tente novamente.');
  }

  const publicMsg = toPublicMessage(inserted as RawMessageRow);
  if (!publicMsg) {
    throw new CustomerTicketError(500, 'Não foi possível registrar sua resposta.');
  }

  const shouldReopen = ticket.status === 'resolved' || ticket.status === 'closed';
  const nextStatus = shouldReopen ? 'open' : ticket.status;
  const ticketPatch: Record<string, unknown> = {
    last_message_at: nowIso,
    updated_at: nowIso,
  };

  if (shouldReopen) {
    ticketPatch.status = 'open';
    ticketPatch.reopened_at = nowIso;
    ticketPatch.reopen_count = (ticket.reopen_count ?? 0) + 1;
    ticketPatch.resolved_at = null;
  }

  const { error: updateError } = await db
    .from('support_tickets')
    .update(ticketPatch)
    .eq('id', ticket.id);

  if (updateError) {
    console.error(
      JSON.stringify({
        scope: 'customer_support_reply',
        ok: false,
        ticketId: ticket.id,
        errorCode: updateError.code ?? 'ticket_update_failed',
      }),
    );
  }

  try {
    await enqueueAndDispatchSupportEvent(
      {
        eventId: `customer_reply:${ticket.id}:${publicMsg.id}`,
        eventType: shouldReopen ? 'support.ticket_reopened' : 'support.customer_replied',
        ticketId: ticket.id,
        messageId: publicMsg.id,
        data: {
          ticketNumber: ticket.ticket_number ?? null,
          subject: ticket.subject,
          channel: 'panel',
          reopened: shouldReopen,
          previousStatus: ticket.status,
          notionPageId: ticket.notion_page_id ?? null,
          slackThreadTs: ticket.slack_thread_ts ?? null,
          slackChannelId: ticket.slack_channel_id ?? null,
          gmailThreadId: ticket.gmail_thread_id ?? null,
          sendOpenConfirmation: false,
          content: trimmedContent,
        },
      },
      db,
    );
  } catch (outboxErr) {
    console.error(
      JSON.stringify({
        scope: 'customer_support_reply_outbox',
        ok: false,
        ticketId: ticket.id,
        messageId: publicMsg.id,
        error: outboxErr instanceof Error ? outboxErr.message : 'unknown',
      }),
    );
  }

  return {
    duplicate: false,
    reopened: shouldReopen,
    ticketStatus: nextStatus,
    message: publicMsg,
  };
}
