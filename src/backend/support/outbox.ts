import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as defaultSupabase } from '../db/supabase';
import { readServerEnv } from '../env/runtime';

export type SupportOutboxEventType =
  | 'support.ticket_created'
  | 'support.customer_replied'
  | 'support.ticket_reopened';

export type SupportOutboxStatus =
  | 'pending'
  | 'processing'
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
  locked_at?: string | null;
  locked_by?: string | null;
  lease_expires_at?: string | null;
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

/** Origem do evento no contrato do n8n (DEV-365/366). */
export type SupportWebhookOrigem = 'form_public' | 'form_auth' | 'panel_reply';

/**
 * Campos do contrato do webhook único do n8n (`mlk-sup-formulario-openbot`).
 * O normalizador descarta eventos sem `email_cliente`, `assunto` ou `mensagem`,
 * e o webhook responde 200 na hora: por isso o contrato é validado aqui, antes do envio.
 * Nunca inclui token, cookie ou dados de pagamento.
 */
export interface SupportWebhookContract {
  versao: 1;
  event_id: string;
  origem: SupportWebhookOrigem;
  ticket_id: string;
  ticket_number: string | null;
  auth_verified: boolean;
  user_id: string | null;
  email_cliente: string;
  assunto: string;
  mensagem: string;
  caixa_suporte: string;
  ocorrido_em: string;
  modo_teste?: true;
}

const DEFAULT_SUPPORT_MAILBOX = 'suporte@nomemagnetico.com.br';
const CONTRACT_EMAIL_PATTERN = /^[^\s<>,;@]+@[^\s<>,;@]+\.[^\s<>,;@]+$/;

const BACKOFF_SECONDS = [30, 120, 600, 1800, 7200];
const WEBHOOK_TIMEOUT_MS = 10_000;
const DEFAULT_LEASE_SECONDS = 120;

export interface DispatchSupportEventOptions {
  alreadyClaimed?: boolean;
  workerId?: string;
  leaseSeconds?: number;
  includeUncertain?: boolean;
}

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

function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function contractEmail(value: unknown): string {
  const email = cleanText(value, 320).toLowerCase();
  return CONTRACT_EMAIL_PATTERN.test(email) ? email : '';
}

/** Ambiente de TESTE: marca os eventos para o OpenBot não gravar no Notion. */
function supportTestMode(): boolean {
  return readServerEnv('SUPPORT_N8N_TEST_MODE')?.trim().toLowerCase() === 'true';
}

/**
 * Monta os campos do contrato a partir do evento gravado e do chamado no banco.
 * O e-mail sai sempre do servidor (`support_tickets.contact_email` ou `profiles.email`
 * do dono), nunca do corpo enviado pelo navegador.
 */
export async function resolveSupportWebhookContract(
  row: SupportOutboxRow,
  db: SupabaseClient = defaultSupabase,
): Promise<SupportWebhookContract | null> {
  const envelope = row.payload;
  const data = (envelope?.data ?? {}) as Record<string, unknown>;

  const { data: ticket } = await db
    .from('support_tickets')
    .select('id, ticket_number, subject, contact_email, user_id')
    .eq('id', row.ticket_id)
    .maybeSingle();
  if (!ticket) return null;

  const userId = ticket.user_id ? String(ticket.user_id) : null;
  let email = contractEmail(ticket.contact_email);
  if (!email && userId) {
    const { data: profile } = await db
      .from('profiles')
      .select('email')
      .eq('id', userId)
      .maybeSingle();
    email = contractEmail(profile?.email);
  }

  let mensagem = cleanText(data.content ?? data.mensagem, 12000);
  if (!mensagem && row.message_id) {
    const { data: message } = await db
      .from('support_messages')
      .select('content')
      .eq('id', row.message_id)
      .maybeSingle();
    mensagem = cleanText(message?.content, 12000);
  }
  if (!mensagem) {
    const { data: latest } = await db
      .from('support_messages')
      .select('content')
      .eq('ticket_id', row.ticket_id)
      .eq('sender_type', 'customer')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    mensagem = cleanText(latest?.content, 12000);
  }

  const assunto = cleanText(ticket.subject ?? data.subject, 500);
  if (!email || !assunto || !mensagem) return null;

  const isPanel = row.event_type !== 'support.ticket_created';
  const origem: SupportWebhookOrigem = isPanel ? 'panel_reply' : userId ? 'form_auth' : 'form_public';
  const ticketNumber =
    ticket.ticket_number == null ? cleanText(data.ticketNumber, 40) || null : String(ticket.ticket_number);

  const contract: SupportWebhookContract = {
    versao: 1,
    event_id: row.event_id,
    origem,
    ticket_id: String(ticket.id),
    ticket_number: ticketNumber,
    // Resposta pelo painel só existe com sessão do dono; no formulário, só com login.
    auth_verified: isPanel ? true : Boolean(userId),
    user_id: userId,
    email_cliente: email,
    assunto,
    mensagem,
    caixa_suporte: readServerEnv('SUPPORT_INBOX_EMAIL')?.trim() || DEFAULT_SUPPORT_MAILBOX,
    ocorrido_em: envelope?.occurredAt || new Date().toISOString(),
  };
  if (supportTestMode()) contract.modo_teste = true;
  return contract;
}

/** Corpo enviado ao n8n: envelope original + contrato dentro de `data` (o normalizador lê `data`). */
export function buildSupportWebhookBody(
  envelope: SupportOutboxEnvelope,
  contract: SupportWebhookContract,
): SupportOutboxEnvelope & { modo_teste?: true } {
  return {
    ...envelope,
    ...(contract.modo_teste ? { modo_teste: true as const } : {}),
    data: { ...envelope.data, ...contract },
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

async function claimSingleOutboxRowFallback(
  rowId: string,
  allowedStatuses: SupportOutboxStatus[],
  workerId: string,
  leaseSeconds: number,
  db: SupabaseClient,
): Promise<SupportOutboxRow | null> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const leaseIso = new Date(nowMs + leaseSeconds * 1000).toISOString();
  const leasePatch = {
    status: 'processing' as const,
    locked_at: nowIso,
    locked_by: workerId,
    lease_expires_at: leaseIso,
    updated_at: nowIso,
  };

  if (allowedStatuses.length > 0) {
    const { data: claimed, error } = await db
      .from('support_outbox_events')
      .update(leasePatch)
      .eq('id', rowId)
      .in('status', allowedStatuses)
      .select('*')
      .maybeSingle();

    if (error) {
      throw new Error(`support_outbox_claim_failed:${error.code ?? 'unknown'}`);
    }
    if (claimed) {
      return claimed as SupportOutboxRow;
    }
  }

  const { data: reclaimed, error: reclaimError } = await db
    .from('support_outbox_events')
    .update(leasePatch)
    .eq('id', rowId)
    .eq('status', 'processing')
    .lte('lease_expires_at', nowIso)
    .select('*')
    .maybeSingle();

  if (reclaimError) {
    throw new Error(`support_outbox_reclaim_failed:${reclaimError.code ?? 'unknown'}`);
  }
  return (reclaimed as SupportOutboxRow | null) ?? null;
}

async function claimSupportOutboxEvents(
  options: {
    limit?: number;
    eventId?: string;
    includeUncertain?: boolean;
    workerId?: string;
    leaseSeconds?: number;
  },
  db: SupabaseClient,
): Promise<SupportOutboxRow[]> {
  const limit = Math.min(Math.max(options.limit ?? 25, 1), 100);
  const leaseSeconds = Math.min(
    Math.max(options.leaseSeconds ?? DEFAULT_LEASE_SECONDS, 5),
    3600,
  );
  const workerId = options.workerId?.trim() || 'outbox-replay';

  const maybeRpc = (db as unknown as {
    rpc?: (
      fn: string,
      params: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
  }).rpc;

  if (typeof maybeRpc === 'function') {
    const { data: rpcData, error: rpcError } = await maybeRpc.call(
      db,
      'claim_support_outbox_events_atomic',
      {
        p_limit: limit,
        p_event_id: options.eventId ?? null,
        p_include_uncertain: Boolean(options.includeUncertain),
        p_worker_id: workerId,
        p_lease_seconds: leaseSeconds,
      },
    );

    if (rpcError) {
      throw new Error(
        `support_outbox_claim_atomic_failed:${rpcError.code ?? rpcError.message ?? 'unknown'}`,
      );
    }

    const rows = Array.isArray(rpcData)
      ? rpcData
      : rpcData
        ? [rpcData]
        : [];
    return rows.filter(
      (item): item is SupportOutboxRow =>
        Boolean(item && typeof item === 'object' && typeof (item as SupportOutboxRow).event_id === 'string'),
    );
  }

  const nowIso = new Date().toISOString();

  if (options.eventId) {
    const { data, error } = await db
      .from('support_outbox_events')
      .select('*')
      .eq('event_id', options.eventId)
      .maybeSingle();

    if (error) {
      throw new Error(`support_outbox_query_failed:${error.code ?? 'unknown'}`);
    }
    if (!data) return [];

    const allowed: SupportOutboxStatus[] = options.includeUncertain
      ? ['pending', 'failed', 'uncertain']
      : ['pending', 'failed'];
    const claimed = await claimSingleOutboxRowFallback(
      String((data as SupportOutboxRow).id),
      allowed,
      workerId,
      leaseSeconds,
      db,
    );
    return claimed ? [claimed] : [];
  }

  const { data: readyRows, error: readyError } = await db
    .from('support_outbox_events')
    .select('*')
    .in('status', ['pending', 'failed'])
    .lte('next_retry_at', nowIso)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (readyError) {
    throw new Error(`support_outbox_query_failed:${readyError.code ?? 'unknown'}`);
  }

  const { data: expiredProcessingRows, error: expiredError } = await db
    .from('support_outbox_events')
    .select('*')
    .eq('status', 'processing')
    .lte('lease_expires_at', nowIso)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (expiredError) {
    throw new Error(`support_outbox_query_failed:${expiredError.code ?? 'unknown'}`);
  }

  const candidates = new Map<string, SupportOutboxRow>();
  for (const row of [...(readyRows ?? []), ...(expiredProcessingRows ?? [])] as SupportOutboxRow[]) {
    if (!candidates.has(row.id) && candidates.size < limit) {
      candidates.set(row.id, row);
    }
  }

  const claimedRows: SupportOutboxRow[] = [];
  for (const candidate of candidates.values()) {
    const claimed = await claimSingleOutboxRowFallback(
      candidate.id,
      ['pending', 'failed'],
      workerId,
      leaseSeconds,
      db,
    );
    if (claimed) {
      claimedRows.push(claimed);
    }
  }
  return claimedRows;
}

export async function dispatchSupportEvent(
  eventRow: SupportOutboxRow,
  db: SupabaseClient = defaultSupabase,
  fetchImpl: typeof fetch = fetch,
  options: DispatchSupportEventOptions = {},
): Promise<DispatchSupportEventResult> {
  if (eventRow.status === 'sent') {
    return { eventId: eventRow.event_id, status: 'sent' };
  }
  if (
    (eventRow.status === 'uncertain' && !options.includeUncertain) ||
    eventRow.status === 'dead_letter'
  ) {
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

  let activeRow = eventRow;
  if (!options.alreadyClaimed) {
    const claimed = await claimSupportOutboxEvents(
      {
        limit: 1,
        eventId: eventRow.event_id,
        includeUncertain: Boolean(options.includeUncertain),
        workerId: options.workerId ?? 'outbox-dispatch',
        leaseSeconds: options.leaseSeconds ?? DEFAULT_LEASE_SECONDS,
      },
      db,
    );

    if (claimed.length === 0) {
      const { data: current } = await db
        .from('support_outbox_events')
        .select('status')
        .eq('event_id', eventRow.event_id)
        .maybeSingle();
      const currentStatus = (current?.status as SupportOutboxStatus | undefined) ?? 'processing';
      return { eventId: eventRow.event_id, status: currentStatus };
    }
    activeRow = claimed[0];
  }

  const nextAttempts = (activeRow.attempts ?? 0) + 1;
  const nowIso = new Date().toISOString();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (secret) {
    headers['X-Internal-Secret'] = secret;
  }

  // Sem e-mail, assunto ou mensagem o n8n descarta o evento e ainda responde 200.
  // Não envia: fica em falha para revisão/replay, em vez de aparecer como entregue.
  let contract: SupportWebhookContract | null = null;
  try {
    contract = await resolveSupportWebhookContract(activeRow, db);
  } catch {
    contract = null;
  }
  if (!contract) {
    const terminal = nextAttempts >= (activeRow.max_attempts ?? 5);
    const nextStatus: SupportOutboxStatus = terminal ? 'dead_letter' : 'failed';
    await db
      .from('support_outbox_events')
      .update({
        status: nextStatus,
        attempts: nextAttempts,
        next_retry_at: terminal ? nowIso : nextRetryIso(nextAttempts),
        last_error: 'missing_contract_fields',
        locked_at: null,
        locked_by: null,
        lease_expires_at: null,
        updated_at: nowIso,
      })
      .eq('id', activeRow.id);
    logOutbox({
      eventId: activeRow.event_id,
      eventType: activeRow.event_type,
      ticketId: activeRow.ticket_id,
      status: nextStatus,
      attempts: nextAttempts,
      errorCode: 'missing_contract_fields',
    });
    return { eventId: activeRow.event_id, status: nextStatus };
  }

  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(buildSupportWebhookBody(activeRow.payload, contract)),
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
          locked_at: null,
          locked_by: null,
          lease_expires_at: null,
          updated_at: nowIso,
        })
        .eq('id', activeRow.id);

      logOutbox({
        eventId: activeRow.event_id,
        eventType: activeRow.event_type,
        ticketId: activeRow.ticket_id,
        status: 'sent',
        attempts: nextAttempts,
        httpStatus: response.status,
      });

      return { eventId: activeRow.event_id, status: 'sent', httpStatus: response.status };
    }

    const terminal = nextAttempts >= (activeRow.max_attempts ?? 5);
    const nextStatus: SupportOutboxStatus = terminal ? 'dead_letter' : 'failed';

    await db
      .from('support_outbox_events')
      .update({
        status: nextStatus,
        attempts: nextAttempts,
        next_retry_at: terminal ? nowIso : nextRetryIso(nextAttempts),
        last_error: `http_${response.status}`,
        locked_at: null,
        locked_by: null,
        lease_expires_at: null,
        updated_at: nowIso,
      })
      .eq('id', activeRow.id);

    logOutbox({
      eventId: activeRow.event_id,
      eventType: activeRow.event_type,
      ticketId: activeRow.ticket_id,
      status: nextStatus,
      attempts: nextAttempts,
      httpStatus: response.status,
    });

    return { eventId: activeRow.event_id, status: nextStatus, httpStatus: response.status };
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError');
    const terminal = nextAttempts >= (activeRow.max_attempts ?? 5);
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
        locked_at: null,
        locked_by: null,
        lease_expires_at: null,
        updated_at: nowIso,
      })
      .eq('id', activeRow.id);

    logOutbox({
      eventId: activeRow.event_id,
      eventType: activeRow.event_type,
      ticketId: activeRow.ticket_id,
      status: nextStatus,
      attempts: nextAttempts,
      errorCode,
    });

    return { eventId: activeRow.event_id, status: nextStatus };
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
  workerId?: string;
  leaseSeconds?: number;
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

  const { url } = getSupportWebhookConfig();
  if (!url) {
    return summary;
  }

  const workerId = options.workerId?.trim() || 'outbox-replay';
  const rows = await claimSupportOutboxEvents(
    {
      limit: options.limit,
      eventId: options.eventId,
      includeUncertain: options.includeUncertain,
      workerId,
      leaseSeconds: options.leaseSeconds,
    },
    db,
  );

  for (const row of rows) {
    summary.processed += 1;
    const result = await dispatchSupportEvent(row, db, fetchImpl, {
      alreadyClaimed: true,
      workerId,
      includeUncertain: options.includeUncertain,
    });
    if (result.status === 'sent') summary.sent += 1;
    else if (result.status === 'failed') summary.failed += 1;
    else if (result.status === 'uncertain') summary.uncertain += 1;
    else if (result.status === 'dead_letter') summary.deadLetter += 1;
    else summary.skipped += 1;
  }

  return summary;
}
