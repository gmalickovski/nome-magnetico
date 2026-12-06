import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { supabase as defaultSupabase } from '../db/supabase';
import { supportInboxEmail } from './outbox';

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function isInternalSupportEmail(email: string, subject = ''): boolean {
  return normalizeEmail(email).endsWith('@nomemagnetico.com.br') || /^\s*\[contato nm\]/i.test(subject);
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

export type CreateFromEmailResult =
  | { action: 'ignored' | 'review_ambiguous'; ticketId: null; ticketNumber: null; messageId: null }
  | { action: 'created' | 'duplicate'; ticketId: string; ticketNumber: string | null; messageId: string };

export async function createTicketFromEmail(
  input: CreateFromEmailInput,
  db: SupabaseClient = defaultSupabase,
): Promise<CreateFromEmailResult> {
  if (isInternalSupportEmail(input.contactEmail, input.subject)) {
    return { action: 'ignored', ticketId: null, ticketNumber: null, messageId: null };
  }
  if (normalizeEmail(input.mailbox) !== supportInboxEmail()) {
    return { action: 'review_ambiguous', ticketId: null, ticketNumber: null, messageId: null };
  }

  const row = await resolveGmailMessage({
    ...input,
    eventId: gmailIntakeEventId(input.gmailMessageId, input.mimeMessageId),
    senderEmail: input.contactEmail,
  }, true, db);
  if (row.decision === 'revisao' || row.decision === 'unmatched') {
    return { action: 'review_ambiguous', ticketId: null, ticketNumber: null, messageId: null };
  }
  if (!row.ticket_id || !row.message_id) throw new Error('support_gmail_intake_missing_ticket');
  return {
    action: row.replayed || row.decision === 'continuidade' ? 'duplicate' : 'created',
    ticketId: row.ticket_id,
    ticketNumber: row.ticket_number,
    messageId: row.message_id,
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
  subject?: string;
  content: string;
  receivedAt?: string | null;
}

type GmailDecision = 'abertura' | 'continuidade' | 'abertura_apos_encerramento' | 'revisao' | 'unmatched';
type GmailReviewReason = 'multiple_tickets_matched' | 'unexpected_sender' | 'unconfirmed_reference' | 'unexpected_mailbox';
type GmailIntakeRow = {
  decision: GmailDecision;
  reason: GmailReviewReason | null;
  replayed: boolean;
  ticket_id: string | null;
  ticket_number: string | null;
  ticket_anterior: string | null;
  message_id: string | null;
  status: string | null;
  previous_status: string | null;
  user_id: string | null;
  notion_page_id: string | null;
  slack_thread_ts: string | null;
  slack_channel_id: string | null;
};

export type CorrelateEmailReplyResult =
  | {
      action: 'appended' | 'created_after_closed' | 'duplicate';
      ticketId: string;
      ticketNumber: string | null;
      ticketAnterior: string | null;
      messageId: string;
      reopened: false;
      previousStatus: string | null;
      notionPageId: string | null;
      slackThreadTs: string | null;
      slackChannelId: string | null;
    }
  | { action: 'unmatched' | 'ignored' }
  | { action: 'review_ambiguous'; reason: GmailReviewReason };

function gmailIntakeEventId(messageId: string, mimeMessageId?: string | null): string {
  return mimeMessageId ? `gmail:studio-mlk:${mimeMessageId}` : `gmail-api:${messageId}`;
}

async function resolveGmailMessage(
  input: CorrelateEmailReplyInput & { eventId: string; contactName?: string | null },
  allowOpening: boolean,
  db: SupabaseClient,
): Promise<GmailIntakeRow> {
  const { data, error } = await db.rpc('resolve_support_gmail_intake_atomic', {
    p_event_id: input.eventId,
    p_mailbox: normalizeEmail(input.mailbox),
    p_gmail_message_id: input.gmailMessageId,
    p_gmail_thread_id: input.gmailThreadId ?? null,
    p_mime_message_id: input.mimeMessageId ?? null,
    p_in_reply_to: input.inReplyTo ?? null,
    p_references_header: input.referencesHeader ?? null,
    p_reference_ids: [...new Set([
      ...extractReferenceMessageIds(input.inReplyTo),
      ...extractReferenceMessageIds(input.referencesHeader),
    ])],
    p_sender_email: normalizeEmail(input.senderEmail),
    p_contact_name: input.contactName?.trim() || null,
    p_subject: input.subject?.trim() || null,
    p_content: input.content,
    p_received_at: input.receivedAt ?? null,
    p_allow_opening: allowOpening,
  }).single<GmailIntakeRow>();
  if (error || !data) throw new Error(`support_gmail_intake_failed:${error?.code ?? 'empty'}`);
  return data;
}

export async function correlateEmailReply(
  input: CorrelateEmailReplyInput,
  db: SupabaseClient = defaultSupabase,
): Promise<CorrelateEmailReplyResult> {
  if (isInternalSupportEmail(input.senderEmail, input.subject)) return { action: 'ignored' };
  if (normalizeEmail(input.mailbox) !== supportInboxEmail()) {
    return { action: 'review_ambiguous', reason: 'unexpected_mailbox' };
  }
  const eventId = gmailIntakeEventId(input.gmailMessageId, input.mimeMessageId);
  const row = await resolveGmailMessage({ ...input, eventId }, false, db);
  if (row.decision === 'unmatched') return { action: 'unmatched' };
  if (row.decision === 'revisao') {
    return { action: 'review_ambiguous', reason: row.reason ?? 'unconfirmed_reference' };
  }
  if (!row.ticket_id || !row.message_id) throw new Error('support_gmail_intake_missing_ticket');
  return {
    action: row.replayed ? 'duplicate'
      : row.decision === 'abertura_apos_encerramento' ? 'created_after_closed' : 'appended',
    ticketId: row.ticket_id,
    ticketNumber: row.ticket_number,
    ticketAnterior: row.ticket_anterior,
    messageId: row.message_id,
    reopened: false,
    previousStatus: row.previous_status,
    notionPageId: row.notion_page_id,
    slackThreadTs: row.slack_thread_ts,
    slackChannelId: row.slack_channel_id,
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

const INTAKE_FORM_EVENT_TYPES = ['support.ticket_created', 'support.customer_replied', 'support.ticket_reopened'] as const;
const supportEventType = z.enum(INTAKE_FORM_EVENT_TYPES);
const gmailRfcMessageId = z.string().max(280).regex(/^<[^<>\s]+@[^<>\s]+>$/);
const intakeFormSchema = z.object({
  versao: z.literal(1),
  origem: z.enum(['form_public', 'form_auth', 'panel_reply']),
  event_id: z.string().max(160).regex(/^(?:form:nm:)?[A-Za-z0-9_.:-]+$/),
  event_type: supportEventType.optional(),
  ticket_id: z.string().uuid().optional(),
  ticket_number: z.string().max(24).regex(/^TKT-\d+$/).optional(),
  email_cliente: z.string().email().max(320),
  user_id: z.string().uuid().nullish(),
  caixa_suporte: z.string().email().max(320),
  auth_verified: z.boolean(),
});

const intakeGmailSchema = z.object({
  versao: z.literal(1),
  origem: z.literal('gmail'),
  event_id: z.string().max(305),
  email_cliente: z.string().email().max(320),
  rfc_message_id: gmailRfcMessageId,
  gmail_message_id: z.string().min(1).max(200).optional(),
  gmail_thread_id: z.string().min(1).max(200).nullish(),
  caixa_suporte: z.string().email().max(320).optional(),
  nome_cliente: z.string().max(320).nullish(),
  assunto: z.string().trim().min(1).max(500),
  mensagem: z.string().trim().min(1).max(12000),
  in_reply_to: gmailRfcMessageId.nullish(),
  references: z.string().max(10000).nullish(),
  ocorrido_em: z.string().datetime({ offset: true }).nullish(),
});

export const supportIntakeEventSchema = z
  .union([intakeFormSchema, intakeGmailSchema])
  .refine((event) => event.origem !== 'gmail' || event.event_id === `gmail:studio-mlk:${event.rfc_message_id}`, {
    message: 'Identificador do evento Gmail inválido.',
    path: ['event_id'],
  });

type IntakeFormEvent = z.infer<typeof intakeFormSchema>;
type IntakeGmailEvent = z.infer<typeof intakeGmailSchema>;
type AccountSituation = 'ativo' | 'inativo' | 'sem_cadastro' | 'desconhecido';
type AccountDetail = 'Pagante ativo' | 'Acesso teste ativo' | 'Pagou - acesso vencido'
  | 'Conta sem compra' | 'Sem cadastro' | 'Interno ou teste' | 'Desconhecido';
type IntakeAccount = {
  situacao_cadastro: AccountSituation;
  situacao_cadastro_detalhe: AccountDetail;
  acesso_ate: string | null;
};
const UNKNOWN_ACCOUNT: IntakeAccount = {
  situacao_cadastro: 'desconhecido',
  situacao_cadastro_detalhe: 'Desconhecido',
  acesso_ate: null,
};
type AccountLink = 'verificado' | 'pendente';
type IntakeContext = IntakeAccount & {
  event_type: IntakeFormEvent['event_type'] | null;
  ticket_id: string | null;
  ticket_number: string | null;
  ticket_anterior: string | null;
  status_chamado: string | null;
  acao_chamado: 'abertura' | 'continuidade' | 'abertura_apos_encerramento' | 'revisao' | 'ignorado';
  vinculo_conta: AccountLink;
  motivo_revisao: string | null;
  notion_page_id: string | null;
};
export type IntakeSlackClaim = {
  effect_key: string;
  channel_id: string;
  thread_ts: string | null;
};
type ResolveIntakeResult = {
  context: IntakeContext;
  slack_claim: IntakeSlackClaim | null;
};

// Canal aprovado para o alerta de suporte. Sem canal configurado, nenhum alerta é elegível.
function supportSlackChannel(): string | null {
  const channel = process.env.SUPPORT_SLACK_CHANNEL_ID?.trim();
  return channel && /^[CG][A-Z0-9]{6,}$/.test(channel) ? channel : null;
}

// Reserva o alerta no ledger antes de devolver ao n8n. Só um processamento recebe a reserva;
// reentregas, execuções concorrentes e alertas já concluídos devolvem null. O resultado
// incerto fica para reconciliação (reconcile_effect) antes de qualquer nova tentativa.
async function claimIntakeSlackAlert(
  ticket: { id: string; slack_thread_ts?: string | null; slack_channel_id?: string | null },
  eventType: string,
  eventId: string,
  db: SupabaseClient,
): Promise<IntakeSlackClaim | null> {
  const channel = supportSlackChannel();
  if (!channel) return null;
  const effectKey = eventType === 'support.ticket_created'
    ? `slack:ticket_created:${ticket.id}`
    : `slack:${eventType}:${eventId.startsWith('gmail:')
      ? createHash('sha256').update(eventId).digest('hex')
      : eventId}`;
  const claim = await claimSupportEffect(
    { effectKey, ticketId: ticket.id, effectType: 'slack_alert', destination: channel },
    db,
  );
  if (!claim.claimed) return null;
  const threadTs = ticket.slack_channel_id === channel ? (ticket.slack_thread_ts ?? null) : null;
  return { effect_key: claim.effectKey, channel_id: channel, thread_ts: threadTs };
}

function intakeReview(
  event: IntakeFormEvent | IntakeGmailEvent,
  reason: string,
  action: 'revisao' | 'ignorado' = 'revisao',
): ResolveIntakeResult {
  return {
    context: {
      event_type: event.origem === 'gmail' ? null : event.event_type ?? null,
      ticket_id: null,
      ticket_number: null,
      ticket_anterior: null,
      status_chamado: null,
      acao_chamado: action,
      ...UNKNOWN_ACCOUNT,
      vinculo_conta: 'pendente',
      motivo_revisao: reason,
      notion_page_id: null,
    },
    slack_claim: null,
  };
}

async function readIntakeAccount(userId: string | null, email: string, db: SupabaseClient) {
  const profiles = db.from('profiles').select('id, email, role, is_test, test_ends_at');
  const { data: profile, error } = await (
    userId ? profiles.eq('id', userId) : profiles.ilike('email', email.replace(/[\\_%]/g, '\\$&'))
  ).maybeSingle();

  return { profile, error };
}

async function classifyIntakeAccount(
  profile: { id: string; role: string | null; is_test: boolean | null; test_ends_at: string | null },
  db: SupabaseClient,
): Promise<IntakeAccount> {
  if (profile.role === 'admin') {
    return { situacao_cadastro: 'ativo', situacao_cadastro_detalhe: 'Interno ou teste', acesso_ate: null };
  }

  const now = Date.now();
  const { data, error } = await db
    .from('subscriptions')
    .select('product_type, ends_at, stripe_session_id, payment_provider, refunded_at')
    .eq('user_id', profile.id);
  if (error) return UNKNOWN_ACCOUNT;

  const subscriptions = (data ?? [])
    .filter((row) => !row.refunded_at && Number.isFinite(Date.parse(row.ends_at)))
    .sort((a, b) => Date.parse(b.ends_at) - Date.parse(a.ends_at));
  const isTrial = (row: (typeof subscriptions)[number]) =>
    row.payment_provider === 'test' || row.stripe_session_id?.startsWith('trial_');
  const isActive = (row: (typeof subscriptions)[number]) => Date.parse(row.ends_at) > now;
  const nomeSocial = subscriptions.filter((row) => row.product_type === 'nome_social');
  const paid = nomeSocial.find((row) => !isTrial(row));
  if (paid && isActive(paid)) {
    return { situacao_cadastro: 'ativo', situacao_cadastro_detalhe: 'Pagante ativo', acesso_ate: paid.ends_at };
  }

  const trial = nomeSocial.find((row) => isTrial(row) && isActive(row));
  if (trial) {
    return { situacao_cadastro: 'ativo', situacao_cadastro_detalhe: 'Acesso teste ativo', acesso_ate: trial.ends_at };
  }

  const globalTestActive = profile.is_test &&
    (!profile.test_ends_at || Date.parse(profile.test_ends_at) > now) &&
    !subscriptions.some((row) => isTrial(row) && isActive(row));
  if (globalTestActive) {
    return { situacao_cadastro: 'ativo', situacao_cadastro_detalhe: 'Acesso teste ativo', acesso_ate: profile.test_ends_at };
  }

  if (paid) {
    return { situacao_cadastro: 'inativo', situacao_cadastro_detalhe: 'Pagou - acesso vencido', acesso_ate: paid.ends_at };
  }
  if (profile.is_test || nomeSocial.some(isTrial)) {
    return { situacao_cadastro: 'inativo', situacao_cadastro_detalhe: 'Interno ou teste', acesso_ate: null };
  }
  return { situacao_cadastro: 'inativo', situacao_cadastro_detalhe: 'Conta sem compra', acesso_ate: null };
}

type IntakeProfile = Parameters<typeof classifyIntakeAccount>[0];
async function describeIntakeAccount(
  profile: IntakeProfile | null,
  lookupFailed: boolean,
  db: SupabaseClient,
): Promise<IntakeAccount> {
  const account = lookupFailed ? UNKNOWN_ACCOUNT
    : profile ? await classifyIntakeAccount(profile, db)
    : { situacao_cadastro: 'sem_cadastro', situacao_cadastro_detalhe: 'Sem cadastro', acesso_ate: null } as const;
  if (account.situacao_cadastro === 'desconhecido') {
    console.warn(JSON.stringify({ scope: 'support_intake_account_lookup', ok: false }));
  }
  return account;
}

async function resolveGmailIntake(event: IntakeGmailEvent, db: SupabaseClient): Promise<ResolveIntakeResult> {
  if (isInternalSupportEmail(event.email_cliente, event.assunto)) {
    return intakeReview(event, 'Mensagem interna de suporte ignorada.', 'ignorado');
  }
  if (!event.caixa_suporte || normalizeEmail(event.caixa_suporte) !== supportInboxEmail()) {
    return intakeReview(event, 'Caixa de suporte não confirmada.');
  }
  if (!event.gmail_message_id) {
    return intakeReview(event, 'Identificador da mensagem do Gmail ausente.');
  }

  const row = await resolveGmailMessage({
    eventId: event.event_id,
    mailbox: event.caixa_suporte,
    gmailMessageId: event.gmail_message_id,
    gmailThreadId: event.gmail_thread_id,
    mimeMessageId: event.rfc_message_id,
    inReplyTo: event.in_reply_to,
    referencesHeader: event.references,
    senderEmail: event.email_cliente,
    contactName: event.nome_cliente,
    subject: event.assunto,
    content: event.mensagem,
    receivedAt: event.ocorrido_em,
  }, true, db);
  if (row.decision === 'revisao' || row.decision === 'unmatched') {
    return intakeReview(event, row.reason ?? 'unconfirmed_reference');
  }
  if (!row.ticket_id || !row.ticket_number || !row.message_id) {
    throw new Error('support_gmail_intake_missing_ticket');
  }

  const { profile, error } = await readIntakeAccount(row.user_id, normalizeEmail(event.email_cliente), db);
  const account = await describeIntakeAccount(profile, Boolean(error || (row.user_id && !profile)), db);
  const eventType = row.decision === 'continuidade' ? 'support.customer_replied' : 'support.ticket_created';
  return {
    context: {
      event_type: eventType,
      ticket_id: row.ticket_id,
      ticket_number: row.ticket_number,
      ticket_anterior: row.ticket_anterior,
      status_chamado: row.status,
      acao_chamado: row.decision,
      ...account,
      vinculo_conta: row.user_id ? 'verificado' : 'pendente',
      motivo_revisao: account.situacao_cadastro === 'desconhecido' ? 'Consulta de cadastro indisponível para este evento.' : null,
      notion_page_id: row.notion_page_id,
    },
    slack_claim: account.situacao_cadastro === 'desconhecido' ? null
      : await claimIntakeSlackAlert({
        id: row.ticket_id,
        slack_thread_ts: row.slack_thread_ts,
        slack_channel_id: row.slack_channel_id,
      }, eventType, event.event_id, db),
  };
}

// Formulários já foram persistidos pelo site. A leitura da outbox valida a reentrega
// sem gravar outro chamado e sem confiar nos vínculos de conta enviados pelo n8n.
export async function resolveSupportIntake(
  event: IntakeFormEvent | IntakeGmailEvent,
  db: SupabaseClient = defaultSupabase,
): Promise<ResolveIntakeResult> {
  if (event.origem === 'gmail') return resolveGmailIntake(event, db);
  if (!event.ticket_id || !event.ticket_number || !event.event_type) {
    return intakeReview(event, 'Evento ou identificadores do chamado ausentes.');
  }
  const isOpening = event.event_type === 'support.ticket_created';
  if (isOpening === (event.origem === 'panel_reply')) {
    return intakeReview(event, 'Origem incompatível com o tipo do evento.');
  }

  const eventId = event.event_id.replace(/^form:nm:/, '');
  const { data: outbox, error: outboxError } = await db
    .from('support_outbox_events')
    .select('event_type, event_version, ticket_id')
    .eq('event_id', eventId)
    .maybeSingle();
  if (outboxError) throw new Error('support_intake_outbox_read_failed');
  if (!outbox || outbox.ticket_id !== event.ticket_id ||
      outbox.event_type !== event.event_type || outbox.event_version !== event.versao) {
    return intakeReview(event, 'O evento não corresponde à fila de suporte.');
  }

  const { data: ticket, error: ticketError } = await db
    .from('support_tickets')
    .select('id, ticket_number, status, source, contact_email, user_id, notion_page_id, slack_thread_ts, slack_channel_id')
    .eq('id', outbox.ticket_id)
    .maybeSingle();
  if (ticketError) throw new Error('support_intake_ticket_read_failed');
  if (!ticket || ticket.ticket_number !== event.ticket_number || (isOpening && ticket.source !== 'form')) {
    return intakeReview(event, 'O protocolo não corresponde ao chamado gravado.');
  }

  const ownerId: string | null = ticket.user_id ?? null;
  const authenticated = event.origem !== 'form_public';
  if (authenticated !== Boolean(ownerId) || event.auth_verified !== authenticated ||
      (event.user_id ?? null) !== ownerId) {
    return intakeReview(event, 'O vínculo de conta não corresponde ao chamado gravado.');
  }

  const email = normalizeEmail(event.email_cliente);
  const ticketEmail = normalizeEmail(ticket.contact_email ?? '');
  if (ticketEmail && ticketEmail !== email) {
    return intakeReview(event, 'O contato não corresponde ao chamado gravado.');
  }

  const { profile, error: accountError } = await readIntakeAccount(ownerId, email, db);
  if (!ticketEmail && !accountError && (!ownerId || normalizeEmail(profile?.email ?? '') !== email)) {
    return intakeReview(event, 'O contato não corresponde ao chamado gravado.');
  }
  if (event.event_type === 'support.ticket_reopened') {
    return intakeReview(event, 'Evento de reabertura emitido pelo fluxo anterior do site.');
  }

  const account = await describeIntakeAccount(profile, Boolean(accountError || (ownerId && !profile)), db);
  const slackClaim = account.situacao_cadastro === 'desconhecido'
    ? null
    : await claimIntakeSlackAlert(ticket, event.event_type, eventId, db);

  return {
    context: {
      event_type: event.event_type,
      ticket_id: ticket.id,
      ticket_number: ticket.ticket_number,
      ticket_anterior: null,
      status_chamado: ticket.status,
      acao_chamado: isOpening ? 'abertura' : 'continuidade',
      ...account,
      vinculo_conta: ownerId ? 'verificado' : 'pendente',
      motivo_revisao: account.situacao_cadastro === 'desconhecido' ? 'Consulta de cadastro indisponível para este evento.' : null,
      notion_page_id: ticket.notion_page_id ?? null,
    },
    slack_claim: slackClaim,
  };
}
