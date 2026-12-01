import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as defaultSupabase } from '../db/supabase';
import { readServerEnv } from '../env/runtime';

export type SupportOutboxEventType =
  | 'support.ticket_created'
  | 'support.customer_replied'
  | 'support.ticket_reopened';

export type SupportOutboxStatus =
  | 'pending'
  | 'sent'
  | 'uncertain'
  | 'failed'
  | 'dead_letter';

export interface SupportOutboxEnvelope {
  eventVersion: 1;
  eventId: string;
  eventType: SupportOutboxEventType;
  ticketId: string;
  messageId: string | null;
  occurredAt: string;
  data: Record<string, unknown>;
}

export interface SupportOutboxRow {
  id: string;
  event_id: string;
  event_version: number;
  event_type: SupportOutboxEventType;
  ticket_id: string;
  message_id: string | null;
  payload: SupportOutboxEnvelope;
  status: SupportOutboxStatus;
  attempts: number;
  max_attempts: number;
  next_retry_at: string;
  last_error: string | null;
  sent_at: string | null;
}

export interface EnqueueSupportEventInput {
  eventId: string;
  eventType: SupportOutboxEventType;
  ticketId: string;
  messageId?: string | null;
  data: Record<string, unknown>;
}

export interface DispatchSupportEventResult {
  eventId: string;
  status: SupportOutboxStatus | 'skipped_not_configured';
  httpStatus?: number;
}

const BACKOFF_SECONDS = [30, 120, 600, 1800, 7200];
const WEBHOOK_TIMEOUT_MS = 10_000;

export function nextRetryIso(attemptNumber: number, nowMs = Date.now()): string {
  const idx = Math.max(0, Math.min(attemptNumber - 1, BACKOFF_SECONDS.length - 1));
  return new Date(nowMs + BACKOFF_SECONDS[idx] * 1000).toISOString();
}

function logOutbox(fields: Record<string, unknown>): void {
  console.info(JSON.stringify({ scope: 'support_outbox', ...fields }));
}

function getSupportWebhookConfig(): { url: string | undefined; secret: string | undefined } {
  return {
    url: readServerEnv('N8N_WEBHOOK_SUPPORT'),
    secret:
      readServerEnv('N8N_SUPPORT_WEBHOOK_SECRET') ||
      readServerEnv('N8N_EVENTS_WEBHOOK_SECRET'),
  };
}

export async function enqueueSupportEvent(
  input: EnqueueSupportEventInput,
  db: SupabaseClient = defaultSupabase,
): Promise<SupportOutboxRow> {
  const occurredAt = new Date().toISOString();
  const envelope: SupportOutboxEnvelope = {
    eventVersion: 1,
    eventId: input.eventId,
    eventType: input.eventType,
    ticketId: input.ticketId,
    messageId: input.messageId ?? null,
    occurredAt,
    data: input.data,
  };

  const { data: existing } = await db
    .from('support_outbox_events')
    .select('*')
    .eq('event_id', input.eventId)
    .maybeSingle();

  if (existing) {
    return existing as SupportOutboxRow;
  }

  const { data: inserted, error } = await db
    .from('support_outbox_events')
    .insert({
      event_id: input.eventId,
      event_version: 1,
      event_type: input.eventType,
      ticket_id: input.ticketId,
      message_id: input.messageId ?? null,
      payload: envelope,
      status: 'pending',
      attempts: 0,
      max_attempts: 5,
      next_retry_at: occurredAt,
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      const { data: conflictRow } = await db
        .from('support_outbox_events')
        .select('*')
        .eq('event_id', input.eventId)
        .single();
      if (conflictRow) return conflictRow as SupportOutboxRow;
    }
    throw new Error(`support_outbox_enqueue_failed:${error.code ?? 'unknown'}`);
  }

  return inserted as SupportOutboxRow;
}

export async function dispatchSupportEvent(
  eventRow: SupportOutboxRow,
  db: SupabaseClient = defaultSupabase,
  fetchImpl: typeof fetch = fetch,
): Promise<DispatchSupportEventResult> {
  if (eventRow.status === 'sent') {
    return { eventId: eventRow.event_id, status: 'sent' };
  }
  if (eventRow.status === 'uncertain' || eventRow.status === 'dead_letter') {
    return { eventId: eventRow.event_id, status: eventRow.status };
  }

  const { url, secret } = getSupportWebhookConfig();
  if (!url) {
    logOutbox({
      eventId: eventRow.event_id,
      eventType: eventRow.event_type,
      ticketId: eventRow.ticket_id,
      status: 'skipped_not_configured',
    });
    return { eventId: eventRow.event_id, status: 'skipped_not_configured' };
  }

  const nextAttempts = (eventRow.attempts ?? 0) + 1;
  const nowIso = new Date().toISOString();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (secret) {
    headers['X-Internal-Secret'] = secret;
  }

  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(eventRow.payload),
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });

    if (response.ok) {
      await db
        .from('support_outbox_events')
        .update({
          status: 'sent',
          attempts: nextAttempts,
          sent_at: nowIso,
          last_error: null,
          updated_at: nowIso,
        })
        .eq('id', eventRow.id);

      logOutbox({
        eventId: eventRow.event_id,
        eventType: eventRow.event_type,
        ticketId: eventRow.ticket_id,
        status: 'sent',
        attempts: nextAttempts,
        httpStatus: response.status,
      });

      return { eventId: eventRow.event_id, status: 'sent', httpStatus: response.status };
    }

    const terminal = nextAttempts >= (eventRow.max_attempts ?? 5);
    const nextStatus: SupportOutboxStatus = terminal ? 'dead_letter' : 'failed';

    await db
      .from('support_outbox_events')
      .update({
        status: nextStatus,
        attempts: nextAttempts,
        next_retry_at: terminal ? nowIso : nextRetryIso(nextAttempts),
        last_error: `http_${response.status}`,
        updated_at: nowIso,
      })
      .eq('id', eventRow.id);

    logOutbox({
      eventId: eventRow.event_id,
      eventType: eventRow.event_type,
      ticketId: eventRow.ticket_id,
      status: nextStatus,
      attempts: nextAttempts,
      httpStatus: response.status,
    });

    return { eventId: eventRow.event_id, status: nextStatus, httpStatus: response.status };
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError');
    const terminal = nextAttempts >= (eventRow.max_attempts ?? 5);
    const nextStatus: SupportOutboxStatus = isTimeout
      ? 'uncertain'
      : terminal
        ? 'dead_letter'
        : 'failed';
    const errorCode = isTimeout ? 'webhook_timeout_uncertain' : 'webhook_network_error';

    await db
      .from('support_outbox_events')
      .update({
        status: nextStatus,
        attempts: nextAttempts,
        next_retry_at:
          isTimeout || terminal ? nowIso : nextRetryIso(nextAttempts),
        last_error: errorCode,
        updated_at: nowIso,
      })
      .eq('id', eventRow.id);

    logOutbox({
      eventId: eventRow.event_id,
      eventType: eventRow.event_type,
      ticketId: eventRow.ticket_id,
      status: nextStatus,
      attempts: nextAttempts,
      errorCode,
    });

    return { eventId: eventRow.event_id, status: nextStatus };
  }
}

export async function enqueueAndDispatchSupportEvent(
  input: EnqueueSupportEventInput,
  db: SupabaseClient = defaultSupabase,
  fetchImpl: typeof fetch = fetch,
): Promise<{ row: SupportOutboxRow; delivery: DispatchSupportEventResult }> {
  const row = await enqueueSupportEvent(input, db);
  const delivery = await dispatchSupportEvent(row, db, fetchImpl);
  return { row, delivery };
}

export interface ReconcileOutboxResult {
  reconciledCount: number;
  reconciledEventIds: string[];
}

/**
 * Reconcilia chamados de formulário e respostas pelo painel que por falha parcial
 * ainda não possuem linha correspondente na tabela `support_outbox_events`.
 */
export async function reconcileMissingOutboxEvents(
  db: SupabaseClient = defaultSupabase,
  limit = 50,
): Promise<ReconcileOutboxResult> {
  const reconciledEventIds: string[] = [];

  const { data: formTickets } = await db
    .from('support_tickets')
    .select('id, ticket_number, subject, source, contact_email, contact_name, user_id, created_at')
    .eq('source', 'form')
    .order('created_at', { ascending: false })
    .limit(limit);

  for (const ticket of (formTickets ?? []) as Array<Record<string, unknown>>) {
    const ticketId = String(ticket.id);
    const eventId = `ticket_created:${ticketId}`;

    const { data: existingOutbox } = await db
      .from('support_outbox_events')
      .select('id')
      .eq('event_id', eventId)
      .maybeSingle();

    if (existingOutbox) continue;

    const { data: firstMsg } = await db
      .from('support_messages')
      .select('id, content')
      .eq('ticket_id', ticketId)
      .eq('sender_type', 'customer')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!firstMsg) continue;

    await enqueueSupportEvent(
      {
        eventId,
        eventType: 'support.ticket_created',
        ticketId,
        messageId: String(firstMsg.id),
        data: {
          ticketNumber: ticket.ticket_number ? String(ticket.ticket_number) : '',
          subject: String(ticket.subject ?? ''),
          source: 'form',
          contactEmail: ticket.contact_email ? String(ticket.contact_email) : '',
          contactName: ticket.contact_name ? String(ticket.contact_name) : null,
          isAuthenticated: Boolean(ticket.user_id),
          userId: ticket.user_id ? String(ticket.user_id) : null,
          content: String(firstMsg.content ?? ''),
          reconciled: true,
        },
      },
      db,
    );
    reconciledEventIds.push(eventId);
  }

  const { data: panelMessages } = await db
    .from('support_messages')
    .select('id, ticket_id, content, created_at')
    .eq('channel', 'panel')
    .eq('sender_type', 'customer')
    .order('created_at', { ascending: false })
    .limit(limit);

  for (const msg of (panelMessages ?? []) as Array<Record<string, unknown>>) {
    const ticketId = String(msg.ticket_id);
    const messageId = String(msg.id);
    const eventId = `customer_reply:${ticketId}:${messageId}`;

    const { data: existingOutbox } = await db
      .from('support_outbox_events')
      .select('id')
      .eq('event_id', eventId)
      .maybeSingle();

    if (existingOutbox) continue;

    const { data: ticket } = await db
      .from('support_tickets')
      .select(
        'id, ticket_number, subject, status, reopened_at, notion_page_id, slack_thread_ts, slack_channel_id, gmail_thread_id',
      )
      .eq('id', ticketId)
      .maybeSingle();

    if (!ticket) continue;

    const reopened = Boolean(
      ticket.reopened_at && String(ticket.reopened_at) >= String(msg.created_at ?? ''),
    );

    await enqueueSupportEvent(
      {
        eventId,
        eventType: reopened ? 'support.ticket_reopened' : 'support.customer_replied',
        ticketId,
        messageId,
        data: {
          ticketNumber: ticket.ticket_number ? String(ticket.ticket_number) : '',
          subject: String(ticket.subject ?? ''),
          channel: 'panel',
          reopened,
          notionPageId: ticket.notion_page_id ?? null,
          slackThreadTs: ticket.slack_thread_ts ?? null,
          slackChannelId: ticket.slack_channel_id ?? null,
          gmailThreadId: ticket.gmail_thread_id ?? null,
          sendOpenConfirmation: false,
          content: String(msg.content ?? ''),
          reconciled: true,
        },
      },
      db,
    );
    reconciledEventIds.push(eventId);
  }

  return {
    reconciledCount: reconciledEventIds.length,
    reconciledEventIds,
  };
}

export interface ReplayOutboxOptions {
  limit?: number;
  eventId?: string;
  includeUncertain?: boolean;
  skipReconcile?: boolean;
}

export interface ReplayOutboxSummary {
  reconciled: number;
  processed: number;
  sent: number;
  failed: number;
  uncertain: number;
  deadLetter: number;
  skipped: number;
}

export async function replayPendingSupportEvents(
  options: ReplayOutboxOptions = {},
  db: SupabaseClient = defaultSupabase,
  fetchImpl: typeof fetch = fetch,
): Promise<ReplayOutboxSummary> {
  const summary: ReplayOutboxSummary = {
    reconciled: 0,
    processed: 0,
    sent: 0,
    failed: 0,
    uncertain: 0,
    deadLetter: 0,
    skipped: 0,
  };

  if (!options.eventId && !options.skipReconcile) {
    const rec = await reconcileMissingOutboxEvents(db, options.limit ?? 50);
    summary.reconciled = rec.reconciledCount;
  }

  let rows: SupportOutboxRow[] = [];

  if (options.eventId) {
    const { data, error } = await db
      .from('support_outbox_events')
      .select('*')
      .eq('event_id', options.eventId)
      .maybeSingle();

    if (error) {
      throw new Error(`support_outbox_query_failed:${error.code ?? 'unknown'}`);
    }
    if (data) {
      const row = data as SupportOutboxRow;
      if (row.status === 'uncertain' && options.includeUncertain) {
        row.status = 'failed';
      }
      rows = [row];
    }
  } else {
    const nowIso = new Date().toISOString();
    const limit = Math.min(Math.max(options.limit ?? 25, 1), 100);
    const { data, error } = await db
      .from('support_outbox_events')
      .select('*')
      .in('status', ['pending', 'failed'])
      .lte('next_retry_at', nowIso)
      .order('created_at', { ascending: true })
      .limit(limit);

    if (error) {
      throw new Error(`support_outbox_query_failed:${error.code ?? 'unknown'}`);
    }
    rows = (data ?? []) as SupportOutboxRow[];
  }

  for (const row of rows) {
    summary.processed += 1;
    const result = await dispatchSupportEvent(row, db, fetchImpl);
    if (result.status === 'sent') summary.sent += 1;
    else if (result.status === 'failed') summary.failed += 1;
    else if (result.status === 'uncertain') summary.uncertain += 1;
    else if (result.status === 'dead_letter') summary.deadLetter += 1;
    else summary.skipped += 1;
  }

  return summary;
}
