import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as defaultSupabase } from '../db/supabase';

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function extractReferenceMessageIds(headerValue?: string | null): string[] {
  if (!headerValue) return [];
  const matches = headerValue.match(/<[^<>\s]+>/g);
  if (matches && matches.length > 0) {
    return [...new Set(matches.map((item) => item.trim()))];
  }
  return [
    ...new Set(
      headerValue
        .split(/\s+/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

export interface CreateFromEmailInput {
  mailbox: string;
  gmailMessageId: string;
  gmailThreadId: string;
  mimeMessageId?: string | null;
  contactEmail: string;
  contactName?: string | null;
  subject: string;
  content: string;
  receivedAt?: string | null;
}

export type CreateFromEmailResult = {
  action: 'created' | 'duplicate';
  ticketId: string;
  ticketNumber: string | null;
  messageId: string | null;
};

export async function createTicketFromEmail(
  input: CreateFromEmailInput,
  db: SupabaseClient = defaultSupabase,
): Promise<CreateFromEmailResult> {
  const mailbox = normalizeEmail(input.mailbox);
  const contactEmail = normalizeEmail(input.contactEmail);
  const occurredAt = input.receivedAt || new Date().toISOString();

  const maybeRpc = (db as unknown as {
    rpc?: (
      fn: string,
      params: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
  }).rpc;

  if (typeof maybeRpc === 'function') {
    const { data: rpcData, error: rpcError } = await maybeRpc.call(
      db,
      'create_support_ticket_from_email_atomic',
      {
        p_mailbox: mailbox,
        p_gmail_message_id: input.gmailMessageId,
        p_gmail_thread_id: input.gmailThreadId,
        p_mime_message_id: input.mimeMessageId ?? null,
        p_contact_email: contactEmail,
        p_contact_name: input.contactName?.trim() || null,
        p_subject: input.subject.trim(),
        p_content: input.content,
        p_received_at: occurredAt,
      },
    );

    if (rpcError) {
      throw new Error(
        `support_ingest_atomic_failed:${rpcError.code ?? rpcError.message ?? 'unknown'}`,
      );
    }

    const row = (Array.isArray(rpcData) ? rpcData[0] : rpcData) as
      | {
          action?: string;
          ticket_id?: string;
          ticket_number?: string | null;
          message_id?: string | null;
        }
      | undefined;

    if (!row?.ticket_id) {
      throw new Error('support_ingest_atomic_empty');
    }

    return {
      action: row.action === 'duplicate' ? 'duplicate' : 'created',
      ticketId: String(row.ticket_id),
      ticketNumber: row.ticket_number ?? null,
      messageId: row.message_id ? String(row.message_id) : null,
    };
  }

  const { data: existingMessage } = await db
    .from('support_messages')
    .select('id, ticket_id')
    .eq('gmail_message_id', input.gmailMessageId)
    .maybeSingle();

  if (existingMessage?.ticket_id) {
    const { data: ticket } = await db
      .from('support_tickets')
      .select('id, ticket_number')
      .eq('id', existingMessage.ticket_id)
      .maybeSingle();

    return {
      action: 'duplicate',
      ticketId: existingMessage.ticket_id,
      ticketNumber: ticket?.ticket_number ?? null,
      messageId: existingMessage.id,
    };
  }

  const { data: existingTicket } = await db
    .from('support_tickets')
    .select('id, ticket_number')
    .eq('gmail_mailbox', mailbox)
    .eq('gmail_message_id', input.gmailMessageId)
    .maybeSingle();

  if (existingTicket?.id) {
    return {
      action: 'duplicate',
      ticketId: existingTicket.id,
      ticketNumber: existingTicket.ticket_number ?? null,
      messageId: null,
    };
  }

  const { data: insertedTicket, error: ticketError } = await db
    .from('support_tickets')
    .insert({
      subject: input.subject.trim(),
      contact_email: contactEmail,
      contact_name: input.contactName?.trim() || null,
      user_id: null,
      source: 'email',
      status: 'open',
      gmail_mailbox: mailbox,
      gmail_message_id: input.gmailMessageId,
      gmail_thread_id: input.gmailThreadId,
      mime_message_id: input.mimeMessageId ?? null,
      last_message_at: occurredAt,
    })
    .select('id, ticket_number')
    .single();

  if (ticketError) {
    if (ticketError.code === '23505') {
      const { data: conflictTicket } = await db
        .from('support_tickets')
        .select('id, ticket_number')
        .eq('gmail_mailbox', mailbox)
        .eq('gmail_message_id', input.gmailMessageId)
        .maybeSingle();

      if (conflictTicket?.id) {
        return {
          action: 'duplicate',
          ticketId: conflictTicket.id,
          ticketNumber: conflictTicket.ticket_number ?? null,
          messageId: null,
        };
      }
    }
    throw new Error(`support_ingest_ticket_failed:${ticketError.code ?? 'unknown'}`);
  }

  const { data: insertedMessage, error: messageError } = await db
    .from('support_messages')
    .insert({
      ticket_id: insertedTicket.id,
      author_id: null,
      is_admin: false,
      visibility: 'public',
      channel: 'email',
      sender_type: 'customer',
      delivery_status: 'sent',
      gmail_message_id: input.gmailMessageId,
      gmail_thread_id: input.gmailThreadId,
      mime_message_id: input.mimeMessageId ?? null,
      content: input.content,
      created_at: occurredAt,
    })
    .select('id')
    .single();

  if (messageError) {
    await db.from('support_tickets').delete().eq('id', insertedTicket.id);
    throw new Error(`support_ingest_message_failed:${messageError.code ?? 'unknown'}`);
  }

  return {
    action: 'created',
    ticketId: insertedTicket.id,
    ticketNumber: insertedTicket.ticket_number ?? null,
    messageId: insertedMessage?.id ?? null,
  };
}

export interface CorrelateEmailReplyInput {
  mailbox: string;
  gmailMessageId: string;
  gmailThreadId?: string | null;
  mimeMessageId?: string | null;
  inReplyTo?: string | null;
  referencesHeader?: string | null;
  senderEmail: string;
  content: string;
  receivedAt?: string | null;
}

export type CorrelateEmailReplyResult =
  | {
      action: 'appended' | 'reopened';
      ticketId: string;
      ticketNumber: string | null;
      messageId: string;
      reopened: boolean;
      previousStatus: string;
      notionPageId: string | null;
      slackThreadTs: string | null;
      slackChannelId: string | null;
    }
  | {
      action: 'duplicate';
      ticketId: string;
      messageId: string;
    }
  | {
      action: 'unmatched';
    }
  | {
      action: 'review_ambiguous';
      reason: 'multiple_tickets_matched' | 'unexpected_sender';
      ticketId?: string;
    };

interface TicketCandidate {
  id: string;
  ticket_number: string | null;
  status: string;
  contact_email: string | null;
  reopen_count: number | null;
  notion_page_id: string | null;
  slack_thread_ts: string | null;
  slack_channel_id: string | null;
  gmail_thread_id: string | null;
  gmail_mailbox: string | null;
}

export async function correlateEmailReply(
  input: CorrelateEmailReplyInput,
  db: SupabaseClient = defaultSupabase,
): Promise<CorrelateEmailReplyResult> {
  const mailbox = normalizeEmail(input.mailbox);
  const senderEmail = normalizeEmail(input.senderEmail);
  const occurredAt = input.receivedAt || new Date().toISOString();

  const { data: existingMessage } = await db
    .from('support_messages')
    .select('id, ticket_id')
    .eq('gmail_message_id', input.gmailMessageId)
    .maybeSingle();

  if (existingMessage?.ticket_id) {
    return {
      action: 'duplicate',
      ticketId: existingMessage.ticket_id,
      messageId: existingMessage.id,
    };
  }

  const candidateIds = new Set<string>();
  const candidatesById = new Map<string, TicketCandidate>();

  const ticketSelect =
    'id, ticket_number, status, contact_email, reopen_count, notion_page_id, slack_thread_ts, slack_channel_id, gmail_thread_id, gmail_mailbox';

  if (input.gmailThreadId) {
    const { data: threadMatches, error } = await db
      .from('support_tickets')
      .select(ticketSelect)
      .eq('gmail_mailbox', mailbox)
      .eq('gmail_thread_id', input.gmailThreadId);

    if (error) {
      throw new Error(`support_correlate_thread_failed:${error.code ?? 'unknown'}`);
    }
    for (const row of (threadMatches ?? []) as TicketCandidate[]) {
      candidateIds.add(row.id);
      candidatesById.set(row.id, row);
    }
  }

  const refIds = [
    ...extractReferenceMessageIds(input.inReplyTo),
    ...extractReferenceMessageIds(input.referencesHeader),
  ];

  if (refIds.length > 0) {
    const { data: msgRefMatches } = await db
      .from('support_messages')
      .select('ticket_id')
      .in('mime_message_id', refIds);

    for (const row of msgRefMatches ?? []) {
      if (row.ticket_id) candidateIds.add(row.ticket_id);
    }

    const { data: ticketRefMatches } = await db
      .from('support_tickets')
      .select(ticketSelect)
      .in('mime_message_id', refIds);

    for (const row of (ticketRefMatches ?? []) as TicketCandidate[]) {
      candidateIds.add(row.id);
      candidatesById.set(row.id, row);
    }
  }

  if (candidateIds.size === 0) {
    return { action: 'unmatched' };
  }

  if (candidateIds.size > 1) {
    return { action: 'review_ambiguous', reason: 'multiple_tickets_matched' };
  }

  const targetId = [...candidateIds][0];
  let ticket = candidatesById.get(targetId);

  if (!ticket) {
    const { data: loadedTicket, error } = await db
      .from('support_tickets')
      .select(ticketSelect)
      .eq('id', targetId)
      .maybeSingle();

    if (error || !loadedTicket) {
      return { action: 'unmatched' };
    }
    ticket = loadedTicket as TicketCandidate;
  }

  const expectedEmail = ticket.contact_email ? normalizeEmail(ticket.contact_email) : '';
  if (!expectedEmail || senderEmail !== expectedEmail) {
    return {
      action: 'review_ambiguous',
      reason: 'unexpected_sender',
      ticketId: ticket.id,
    };
  }

  const maybeRpc = (db as unknown as {
    rpc?: (
      fn: string,
      params: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
  }).rpc;

  if (typeof maybeRpc === 'function') {
    const { data: rpcData, error: rpcError } = await maybeRpc.call(
      db,
      'correlate_support_email_reply_atomic',
      {
        p_ticket_id: ticket.id,
        p_mailbox: mailbox,
        p_gmail_message_id: input.gmailMessageId,
        p_gmail_thread_id: input.gmailThreadId ?? null,
        p_mime_message_id: input.mimeMessageId ?? null,
        p_in_reply_to: input.inReplyTo ?? null,
        p_references_header: input.referencesHeader ?? null,
        p_content: input.content,
        p_received_at: occurredAt,
      },
    );

    if (rpcError) {
      throw new Error(`support_correlate_atomic_failed:${rpcError.code ?? rpcError.message ?? 'unknown'}`);
    }

    const row = Array.isArray(rpcData) ? rpcData[0] : rpcData;
    if (!row) {
      throw new Error('support_correlate_atomic_empty');
    }

    if (row.action === 'duplicate') {
      return {
        action: 'duplicate',
        ticketId: String(row.ticket_id),
        messageId: String(row.message_id),
      };
    }

    return {
      action: row.reopened ? 'reopened' : 'appended',
      ticketId: String(row.ticket_id),
      ticketNumber: row.ticket_number ?? null,
      messageId: String(row.message_id),
      reopened: Boolean(row.reopened),
      previousStatus: String(row.previous_status),
      notionPageId: row.notion_page_id ?? null,
      slackThreadTs: row.slack_thread_ts ?? null,
      slackChannelId: row.slack_channel_id ?? null,
    };
  }

  const { data: insertedMessage, error: messageError } = await db
    .from('support_messages')
    .insert({
      ticket_id: ticket.id,
      author_id: null,
      is_admin: false,
      visibility: 'public',
      channel: 'email',
      sender_type: 'customer',
      delivery_status: 'sent',
      gmail_message_id: input.gmailMessageId,
      gmail_thread_id: input.gmailThreadId ?? ticket.gmail_thread_id ?? null,
      mime_message_id: input.mimeMessageId ?? null,
      in_reply_to: input.inReplyTo ?? null,
      references_header: input.referencesHeader ?? null,
      content: input.content,
      created_at: occurredAt,
    })
    .select('id')
    .single();

  if (messageError) {
    if (messageError.code === '23505') {
      const { data: dupMsg } = await db
        .from('support_messages')
        .select('id')
        .eq('gmail_message_id', input.gmailMessageId)
        .maybeSingle();

      if (dupMsg?.id) {
        return {
          action: 'duplicate',
          ticketId: ticket.id,
          messageId: dupMsg.id,
        };
      }
    }
    throw new Error(`support_correlate_insert_failed:${messageError.code ?? 'unknown'}`);
  }

  const previousStatus = ticket.status;
  const shouldReopen = previousStatus === 'resolved' || previousStatus === 'closed';
  const nowIso = new Date().toISOString();

  const ticketPatch: Record<string, unknown> = {
    last_message_at: occurredAt,
    updated_at: nowIso,
  };

  if (!ticket.gmail_mailbox) ticketPatch.gmail_mailbox = mailbox;
  if (!ticket.gmail_thread_id && input.gmailThreadId) {
    ticketPatch.gmail_thread_id = input.gmailThreadId;
  }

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
    throw new Error(`support_correlate_update_failed:${updateError.code ?? 'unknown'}`);
  }

  return {
    action: shouldReopen ? 'reopened' : 'appended',
    ticketId: ticket.id,
    ticketNumber: ticket.ticket_number ?? null,
    messageId: insertedMessage.id,
    reopened: shouldReopen,
    previousStatus,
    notionPageId: ticket.notion_page_id ?? null,
    slackThreadTs: ticket.slack_thread_ts ?? null,
    slackChannelId: ticket.slack_channel_id ?? null,
  };
}

export interface RecordTeamReplyInput {
  ticketId: string;
  content: string;
  channel?: 'email' | 'panel';
  deliveryStatus?: 'pending' | 'sent' | 'uncertain' | 'failed';
  gmailMailbox?: string | null;
  gmailMessageId?: string | null;
  gmailThreadId?: string | null;
  mimeMessageId?: string | null;
  inReplyTo?: string | null;
  referencesHeader?: string | null;
  nextStatus?: 'open' | 'in_progress' | 'resolved' | 'closed' | null;
}

export async function recordTeamReply(
  input: RecordTeamReplyInput,
  db: SupabaseClient = defaultSupabase,
): Promise<{ action: 'recorded' | 'duplicate'; ticketId: string; messageId: string }> {
  if (input.gmailMessageId) {
    const { data: existingMessage } = await db
      .from('support_messages')
      .select('id, ticket_id')
      .eq('gmail_message_id', input.gmailMessageId)
      .maybeSingle();

    if (existingMessage?.id) {
      return {
        action: 'duplicate',
        ticketId: existingMessage.ticket_id,
        messageId: existingMessage.id,
      };
    }
  }

  const { data: ticket, error: ticketReadError } = await db
    .from('support_tickets')
    .select('id, gmail_mailbox, gmail_thread_id, mime_message_id')
    .eq('id', input.ticketId)
    .maybeSingle();

  if (ticketReadError || !ticket) {
    throw new Error('support_ticket_not_found');
  }

  const nowIso = new Date().toISOString();
  const { data: message, error: msgError } = await db
    .from('support_messages')
    .insert({
      ticket_id: input.ticketId,
      author_id: null,
      is_admin: true,
      visibility: 'public',
      channel: input.channel ?? 'email',
      sender_type: 'team',
      delivery_status: input.deliveryStatus ?? 'sent',
      gmail_message_id: input.gmailMessageId ?? null,
      gmail_thread_id: input.gmailThreadId ?? ticket.gmail_thread_id ?? null,
      mime_message_id: input.mimeMessageId ?? null,
      in_reply_to: input.inReplyTo ?? null,
      references_header: input.referencesHeader ?? null,
      content: input.content,
    })
    .select('id')
    .single();

  if (msgError) {
    throw new Error(`support_team_reply_failed:${msgError.code ?? 'unknown'}`);
  }

  const ticketPatch: Record<string, unknown> = {
    last_message_at: nowIso,
    updated_at: nowIso,
  };
  if (!ticket.gmail_mailbox && input.gmailMailbox) {
    ticketPatch.gmail_mailbox = normalizeEmail(input.gmailMailbox);
  }
  if (!ticket.gmail_thread_id && input.gmailThreadId) {
    ticketPatch.gmail_thread_id = input.gmailThreadId;
  }
  if (!ticket.mime_message_id && input.mimeMessageId) {
    ticketPatch.mime_message_id = input.mimeMessageId;
  }
  if (input.nextStatus) {
    ticketPatch.status = input.nextStatus;
    if (input.nextStatus === 'resolved' || input.nextStatus === 'closed') {
      ticketPatch.resolved_at = nowIso;
    }
  }

  await db.from('support_tickets').update(ticketPatch).eq('id', input.ticketId);

  return {
    action: 'recorded',
    ticketId: input.ticketId,
    messageId: message.id,
  };
}

export interface ClaimEffectInput {
  effectKey: string;
  ticketId: string;
  effectType: string;
  destination?: string | null;
}

export type ClaimEffectResult =
  | { claimed: true; effectKey: string; attempts: number }
  | {
      claimed: false;
      effectKey: string;
      reason: 'already_sent' | 'in_flight' | 'needs_reconciliation';
      providerRef: string | null;
    };

export async function claimSupportEffect(
  input: ClaimEffectInput,
  db: SupabaseClient = defaultSupabase,
): Promise<ClaimEffectResult> {
  const nowIso = new Date().toISOString();

  const { data: inserted, error: insertError } = await db
    .from('support_effect_ledger')
    .insert({
      effect_key: input.effectKey,
      ticket_id: input.ticketId,
      effect_type: input.effectType,
      status: 'pending',
      destination: input.destination ?? null,
      attempts: 1,
      updated_at: nowIso,
    })
    .select('effect_key, attempts')
    .single();

  if (!insertError && inserted) {
    return {
      claimed: true,
      effectKey: inserted.effect_key,
      attempts: inserted.attempts,
    };
  }

  if (insertError && insertError.code !== '23505') {
    throw new Error(`support_effect_claim_failed:${insertError.code ?? 'unknown'}`);
  }

  const { data: existing, error: readError } = await db
    .from('support_effect_ledger')
    .select('effect_key, status, provider_ref, attempts')
    .eq('effect_key', input.effectKey)
    .maybeSingle();

  if (readError || !existing) {
    throw new Error('support_effect_read_failed');
  }

  if (existing.status === 'sent') {
    return {
      claimed: false,
      effectKey: existing.effect_key,
      reason: 'already_sent',
      providerRef: existing.provider_ref ?? null,
    };
  }

  if (existing.status === 'uncertain') {
    return {
      claimed: false,
      effectKey: existing.effect_key,
      reason: 'needs_reconciliation',
      providerRef: existing.provider_ref ?? null,
    };
  }

  if (existing.status === 'failed') {
    const nextAttempts = (existing.attempts ?? 1) + 1;
    const { data: reclaimed } = await db
      .from('support_effect_ledger')
      .update({
        status: 'pending',
        attempts: nextAttempts,
        last_error: null,
        updated_at: nowIso,
      })
      .eq('effect_key', input.effectKey)
      .eq('status', 'failed')
      .select('effect_key, attempts')
      .maybeSingle();

    if (reclaimed) {
      return {
        claimed: true,
        effectKey: reclaimed.effect_key,
        attempts: reclaimed.attempts,
      };
    }
  }

  return {
    claimed: false,
    effectKey: existing.effect_key,
    reason: 'in_flight',
    providerRef: existing.provider_ref ?? null,
  };
}

export interface CompleteEffectInput {
  effectKey: string;
  status: 'sent' | 'uncertain' | 'failed';
  providerRef?: string | null;
  destination?: string | null;
  lastError?: string | null;
}

export async function completeSupportEffect(
  input: CompleteEffectInput,
  db: SupabaseClient = defaultSupabase,
): Promise<void> {
  const patch: Record<string, unknown> = {
    status: input.status,
    updated_at: new Date().toISOString(),
  };
  if (input.providerRef !== undefined) patch.provider_ref = input.providerRef;
  if (input.destination !== undefined) patch.destination = input.destination;
  if (input.lastError !== undefined) patch.last_error = input.lastError;

  const { error } = await db
    .from('support_effect_ledger')
    .update(patch)
    .eq('effect_key', input.effectKey);

  if (error) {
    throw new Error(`support_effect_complete_failed:${error.code ?? 'unknown'}`);
  }
}

export interface LinkTicketProvidersInput {
  ticketId: string;
  notionPageId?: string | null;
  slackThreadTs?: string | null;
  slackChannelId?: string | null;
  gmailMailbox?: string | null;
  gmailThreadId?: string | null;
  gmailMessageId?: string | null;
  mimeMessageId?: string | null;
}

export async function linkTicketProviders(
  input: LinkTicketProvidersInput,
  db: SupabaseClient = defaultSupabase,
): Promise<void> {
  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.notionPageId !== undefined) patch.notion_page_id = input.notionPageId;
  if (input.slackThreadTs !== undefined) patch.slack_thread_ts = input.slackThreadTs;
  if (input.slackChannelId !== undefined) patch.slack_channel_id = input.slackChannelId;
  if (input.gmailMailbox !== undefined) {
    patch.gmail_mailbox = input.gmailMailbox ? normalizeEmail(input.gmailMailbox) : null;
  }
  if (input.gmailThreadId !== undefined) patch.gmail_thread_id = input.gmailThreadId;
  if (input.gmailMessageId !== undefined) patch.gmail_message_id = input.gmailMessageId;
  if (input.mimeMessageId !== undefined) patch.mime_message_id = input.mimeMessageId;

  const { error } = await db
    .from('support_tickets')
    .update(patch)
    .eq('id', input.ticketId);

  if (error) {
    throw new Error(`support_link_providers_failed:${error.code ?? 'unknown'}`);
  }
}

export async function getTicketProviderRefs(
  ticketId: string,
  db: SupabaseClient = defaultSupabase,
): Promise<{
  ticketId: string;
  ticketNumber: string | null;
  status: string;
  contactEmail: string | null;
  contactName: string | null;
  notionPageId: string | null;
  slackThreadTs: string | null;
  slackChannelId: string | null;
  gmailMailbox: string | null;
  gmailThreadId: string | null;
  gmailMessageId: string | null;
  mimeMessageId: string | null;
} | null> {
  const { data, error } = await db
    .from('support_tickets')
    .select(
      'id, ticket_number, status, contact_email, contact_name, notion_page_id, slack_thread_ts, slack_channel_id, gmail_mailbox, gmail_thread_id, gmail_message_id, mime_message_id',
    )
    .eq('id', ticketId)
    .maybeSingle();

  if (error) {
    throw new Error(`support_get_refs_failed:${error.code ?? 'unknown'}`);
  }
  if (!data) return null;

  return {
    ticketId: String(data.id),
    ticketNumber: data.ticket_number ?? null,
    status: String(data.status),
    contactEmail: data.contact_email ?? null,
    contactName: data.contact_name ?? null,
    notionPageId: data.notion_page_id ?? null,
    slackThreadTs: data.slack_thread_ts ?? null,
    slackChannelId: data.slack_channel_id ?? null,
    gmailMailbox: data.gmail_mailbox ?? null,
    gmailThreadId: data.gmail_thread_id ?? null,
    gmailMessageId: data.gmail_message_id ?? null,
    mimeMessageId: data.mime_message_id ?? null,
  };
}

export async function reconcileSupportEffect(
  input: {
    effectKey: string;
    confirmedSent: boolean;
    providerRef?: string | null;
    destination?: string | null;
    lastError?: string | null;
  },
  db: SupabaseClient = defaultSupabase,
): Promise<{ status: 'sent' | 'failed'; providerRef: string | null }> {
  const nextStatus = input.confirmedSent ? 'sent' : 'failed';
  const patch: Record<string, unknown> = {
    status: nextStatus,
    updated_at: new Date().toISOString(),
  };
  if (input.providerRef !== undefined) patch.provider_ref = input.providerRef;
  if (input.destination !== undefined) patch.destination = input.destination;
  patch.last_error = input.confirmedSent ? null : (input.lastError ?? 'reconciled_not_sent');

  const { data, error } = await db
    .from('support_effect_ledger')
    .update(patch)
    .eq('effect_key', input.effectKey)
    .eq('status', 'uncertain')
    .select('status, provider_ref')
    .maybeSingle();

  if (error) {
    throw new Error(`support_effect_reconcile_failed:${error.code ?? 'unknown'}`);
  }

  return {
    status: (data?.status as 'sent' | 'failed') ?? nextStatus,
    providerRef: (data?.provider_ref as string | null) ?? input.providerRef ?? null,
  };
}
