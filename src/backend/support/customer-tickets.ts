import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as defaultSupabase } from '../db/supabase';
import type {
  SupportCustomerTicketDetail,
  SupportMessageChannel,
  SupportMessageSenderType,
  SupportPublicMessage,
} from '../../shared/support-tickets';

const MESSAGE_PAGE_SIZE = 30;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_TIMESTAMPTZ_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

export class CustomerTicketError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'CustomerTicketError';
    this.status = status;
  }
}

function normalizeCursorTimestamp(raw: string): string {
  return raw.trim().replace(/\+00:00$/, 'Z');
}

export function encodeMessageCursor(createdAt: string, id: string): string {
  return `${normalizeCursorTimestamp(createdAt)}|${id}`;
}

/**
 * Valida e preserva integralmente a precisão sub-milissegundo (microssegundos)
 * do timestamp ISO-8601 no cursor de paginação keyset, sem truncar via Date.toISOString().
 */
export function parseMessageCursor(cursor?: string | null): { createdAt: string; id: string } | null {
  if (!cursor) return null;
  const idx = cursor.indexOf('|');
  if (idx <= 0) return null;
  const rawCreatedAt = cursor.slice(0, idx).trim();
  const id = cursor.slice(idx + 1).trim();
  if (!UUID_REGEX.test(id)) return null;
  if (!ISO_TIMESTAMPTZ_REGEX.test(rawCreatedAt)) return null;
  const parsedDate = Date.parse(rawCreatedAt);
  if (Number.isNaN(parsedDate)) return null;
  return { createdAt: normalizeCursorTimestamp(rawCreatedAt), id };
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
    .eq('visibility', 'public')
    .eq('delivery_status', 'sent');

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
    replyEnabled: false,
  };
}
