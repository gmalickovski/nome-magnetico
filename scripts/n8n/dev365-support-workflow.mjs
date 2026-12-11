import { createHash, timingSafeEqual } from 'node:crypto';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Destinos de produção explicitamente proibidos na homologação em TESTE
const FORBIDDEN_PROD_SUPABASE_REF = 'bhxneaeuhybtucmbmpvg';
const FORBIDDEN_PROD_NOTION_TICKETS_DB = 'e8f3eb07-d850-4559-a652-c226b8ca9b34';
const FORBIDDEN_PROD_NOTION_CONTACTS_DB = '5fd39900-e456-4b3a-84e3-b5948979014c';
const FORBIDDEN_PROD_SLACK_CHANNEL = 'C0CBVMKAYQ2';
const FORBIDDEN_PROD_HOSTS = new Set([
  'nomemagnetico.com.br',
  'www.nomemagnetico.com.br',
  'app.nomemagnetico.com.br',
  'admin.nomemagnetico.com.br',
]);

function normalizeId(value) {
  return String(value ?? '').trim().toLowerCase().replace(/-/g, '');
}

function safeSecretEqual(expected, provided) {
  if (!expected || !provided) return false;
  const a = createHash('sha256').update(String(expected)).digest();
  const b = createHash('sha256').update(String(provided)).digest();
  return timingSafeEqual(a, b);
}

/**
 * Ponto 1: Isola e valida toda a configuração de homologação antes de executar qualquer etapa.
 * Falha fechada (lança erro) se qualquer parâmetro obrigatório estiver ausente ou apontar para produção.
 * Zero fallbacks para destinos reais. Confirmação automática desligada por padrão.
 */
export function loadAndValidateTestConfig(env = {}) {
  const requiredKeys = [
    'NM_TESTE_BASE_URL',
    'NM_TESTE_SUPABASE_URL',
    'NM_TESTE_SUPPORT_MAILBOX',
    'NM_TESTE_ALLOWED_RECIPIENTS',
    'NM_TESTE_NOTION_TICKETS_DB_ID',
    'NM_TESTE_NOTION_CONTACTS_DB_ID',
    'NM_TESTE_SLACK_CHANNEL_ID',
    'NM_SUPPORT_INTERNAL_SECRET',
  ];

  for (const key of requiredKeys) {
    if (!env[key] || !String(env[key]).trim()) {
      throw new Error(`config_missing:${key}`);
    }
  }

  let baseUrl;
  try {
    baseUrl = new URL(String(env.NM_TESTE_BASE_URL).trim());
  } catch {
    throw new Error('config_invalid:NM_TESTE_BASE_URL');
  }
  if (FORBIDDEN_PROD_HOSTS.has(baseUrl.hostname.toLowerCase())) {
    throw new Error('config_forbidden_prod:NM_TESTE_BASE_URL');
  }

  let supabaseUrl;
  try {
    supabaseUrl = new URL(String(env.NM_TESTE_SUPABASE_URL).trim());
  } catch {
    throw new Error('config_invalid:NM_TESTE_SUPABASE_URL');
  }
  if (supabaseUrl.hostname.toLowerCase().includes(FORBIDDEN_PROD_SUPABASE_REF)) {
    throw new Error('config_forbidden_prod:NM_TESTE_SUPABASE_URL');
  }

  const mailbox = String(env.NM_TESTE_SUPPORT_MAILBOX).trim().toLowerCase();
  const senderAlias = String(env.NM_TESTE_SUPPORT_SENDER_ALIAS || mailbox).trim().toLowerCase();
  if (!EMAIL_RE.test(mailbox) || !EMAIL_RE.test(senderAlias)) {
    throw new Error('config_invalid:mailbox_or_alias');
  }

  const allowedRecipients = String(env.NM_TESTE_ALLOWED_RECIPIENTS)
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => EMAIL_RE.test(s));
  if (allowedRecipients.length === 0) {
    throw new Error('config_invalid:NM_TESTE_ALLOWED_RECIPIENTS');
  }

  const notionTicketsDbId = String(env.NM_TESTE_NOTION_TICKETS_DB_ID).trim();
  const notionContactsDbId = String(env.NM_TESTE_NOTION_CONTACTS_DB_ID).trim();
  if (normalizeId(notionTicketsDbId) === normalizeId(FORBIDDEN_PROD_NOTION_TICKETS_DB)) {
    throw new Error('config_forbidden_prod:NM_TESTE_NOTION_TICKETS_DB_ID');
  }
  if (normalizeId(notionContactsDbId) === normalizeId(FORBIDDEN_PROD_NOTION_CONTACTS_DB)) {
    throw new Error('config_forbidden_prod:NM_TESTE_NOTION_CONTACTS_DB_ID');
  }

  const slackChannelId = String(env.NM_TESTE_SLACK_CHANNEL_ID).trim();
  if (slackChannelId === FORBIDDEN_PROD_SLACK_CHANNEL) {
    throw new Error('config_forbidden_prod:NM_TESTE_SLACK_CHANNEL_ID');
  }

  const gmailLabel = String(env.NM_TESTE_GMAIL_LABEL || 'Nome Magnético/Suporte Teste').trim();
  if (!gmailLabel) {
    throw new Error('config_invalid:NM_TESTE_GMAIL_LABEL');
  }

  return {
    environment: 'TESTE',
    appBaseUrl: baseUrl.toString().replace(/\/$/, ''),
    supabaseUrl: supabaseUrl.toString().replace(/\/$/, ''),
    internalSecret: String(env.NM_SUPPORT_INTERNAL_SECRET).trim(),
    mailbox,
    senderAlias,
    gmailLabel,
    allowedRecipients: new Set(allowedRecipients),
    notionTicketsDbId,
    notionContactsDbId,
    notionProductPageId: env.NM_TESTE_NOTION_PRODUCT_PAGE_ID
      ? String(env.NM_TESTE_NOTION_PRODUCT_PAGE_ID).trim()
      : null,
    slackChannelId,
    slackOnCallMention: env.NM_TESTE_SLACK_ONCALL_MENTION
      ? String(env.NM_TESTE_SLACK_ONCALL_MENTION).trim()
      : null,
    autoConfirmEnabled: String(env.NM_SUPPORT_AUTO_CONFIRM_ENABLED || 'false') === 'true',
    overlapSeconds: Number(env.NM_TESTE_GMAIL_OVERLAP_SEC || 180),
  };
}

export function isRecipientAllowedForTest(email, cfg) {
  const normalized = String(email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(normalized)) return false;
  if (normalized === cfg.mailbox || normalized === cfg.senderAlias) return false;
  if (normalized === 'contato@nomemagnetico.com.br') return false;
  if (normalized.endsWith('@nomemagnetico.com.br') || normalized.endsWith('@studiomlk.com.br')) {
    return false;
  }
  return cfg.allowedRecipients.has(normalized);
}

/**
 * Ponto 2: Entrada dedicada de webhook para eventos da outbox do formulário/painel.
 * Lê o body real do n8n (`req.body ?? req`), autentica, valida versão/tipo/IDs e só responde 2xx
 * após persistir o aceite de `eventId` (inclusive para repetição já aceita `already_sent`).
 */
export async function handleWebhookRequest(req, cfg, ingestClient) {
  const headers = req?.headers ?? {};
  const secret =
    headers['x-internal-secret'] ??
    headers['X-Internal-Secret'] ??
    '';

  if (!safeSecretEqual(cfg.internalSecret, secret)) {
    return { status: 401, body: { ok: false, error: 'Não autorizado' } };
  }

  const payload = req?.body ?? req;
  if (
    !payload ||
    typeof payload !== 'object' ||
    payload.eventVersion !== 1 ||
    !['support.ticket_created', 'support.customer_replied', 'support.ticket_reopened'].includes(payload.eventType) ||
    typeof payload.eventId !== 'string' ||
    payload.eventId.trim().length === 0 ||
    !UUID_RE.test(String(payload.ticketId ?? ''))
  ) {
    return { status: 400, body: { ok: false, error: 'Evento inválido' } };
  }

  const eventId = payload.eventId.trim();
  const ticketId = String(payload.ticketId);
  const ackKey = `outbox_ack:${eventId}`;

  let claim;
  try {
    claim = await ingestClient.claimEffect({
      effectKey: ackKey,
      ticketId,
      effectType: 'outbox_ack',
      destination: 'n8n_webhook',
    });
  } catch {
    return { status: 500, body: { ok: false, error: 'Falha ao persistir aceite do evento' } };
  }

  if (claim.claimed) {
    await ingestClient.completeEffect({
      effectKey: ackKey,
      status: 'sent',
      providerRef: eventId,
      destination: 'n8n_webhook',
    });
  } else if (claim.reason === 'needs_reconciliation') {
    await ingestClient.reconcileEffect({
      effectKey: ackKey,
      confirmedSent: true,
      providerRef: eventId,
      destination: 'n8n_webhook',
    });
  } else if (claim.reason !== 'already_sent') {
    return { status: 409, body: { ok: false, error: 'Evento em processamento' } };
  }

  return {
    status: 200,
    body: { ok: true, accepted: true, eventId, ticketId },
    normalizedItem: {
      channelType: 'outbox_event',
      eventVersion: payload.eventVersion,
      eventId,
      eventType: payload.eventType,
      ticketId,
      messageId: payload.messageId ?? null,
      ticketNumber: payload.data?.ticketNumber ?? '',
      subject: payload.data?.subject ?? 'Contato pelo site',
      contactEmail: String(payload.data?.contactEmail ?? '').trim().toLowerCase(),
      contactName: payload.data?.contactName ?? '',
      content: String(payload.data?.content ?? ''),
      reopened: Boolean(payload.data?.reopened),
      notionPageId: payload.data?.notionPageId ?? null,
      slackThreadTs: payload.data?.slackThreadTs ?? null,
      slackChannelId: payload.data?.slackChannelId ?? null,
      gmailThreadId: payload.data?.gmailThreadId ?? null,
      sendOpenConfirmation: payload.data?.sendOpenConfirmation !== false,
    },
  };
}

function headerMap(headers = []) {
  const map = {};
  for (const h of headers) {
    if (h?.name) map[String(h.name).toLowerCase()] = String(h.value ?? '');
  }
  return map;
}

function extractEmail(raw = '') {
  const m = String(raw).match(/<([^>]+)>/);
  return (m ? m[1] : String(raw)).trim().toLowerCase();
}

function extractName(raw = '') {
  const m = String(raw).match(/^\s*"?([^"<]+?)"?\s*</);
  return m ? m[1].trim() : '';
}

function decodeBody(payload) {
  if (!payload) return '';
  if (payload.body?.data && (!payload.mimeType || payload.mimeType === 'text/plain')) {
    return Buffer.from(
      String(payload.body.data).replace(/-/g, '+').replace(/_/g, '/'),
      'base64',
    ).toString('utf8');
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      const txt = decodeBody(part);
      if (txt) return txt;
    }
  }
  return '';
}

export function normalizeGmailMessage(msg, cfg) {
  const headers = headerMap(msg.payload?.headers ?? []);
  const fromRaw = headers.from ?? '';
  const fromEmail = extractEmail(fromRaw);
  const replyToEmail = extractEmail(headers['reply-to'] ?? '');
  const toCombined = `${headers.to ?? ''} ${headers['delivered-to'] ?? ''} ${headers['x-original-to'] ?? ''}`.toLowerCase();
  const autoSubmitted = (headers['auto-submitted'] ?? '').toLowerCase();
  const precedence = (headers.precedence ?? '').toLowerCase();
  const xAutoreply = headers['x-autoreply'] ?? headers['x-autorespond'] ?? '';
  const nmSource = (headers['x-nm-source'] ?? '').toLowerCase();
  const labelIds = Array.isArray(msg.labelIds) ? msg.labelIds : [];

  const isBounce =
    !fromEmail || /mailer-daemon|postmaster|noreply|no-reply/.test(fromEmail);
  const isAutoReply =
    (autoSubmitted && autoSubmitted !== 'no') ||
    /bulk|auto_reply|junk/.test(precedence) ||
    Boolean(xAutoreply);
  const isSelfSent =
    labelIds.includes('SENT') ||
    fromEmail === cfg.mailbox ||
    fromEmail === cfg.senderAlias ||
    fromEmail === 'contato@nomemagnetico.com.br';
  const isFormSmtpCopy =
    nmSource === 'form' || /^\[Contato NM\]/i.test(headers.subject ?? '');
  const hasAlias =
    toCombined.includes(cfg.mailbox) || toCombined.includes(cfg.senderAlias);

  if (isBounce || isAutoReply || isSelfSent || isFormSmtpCopy || !hasAlias) {
    return {
      ignore: true,
      ignoreReason: isBounce
        ? 'bounce'
        : isAutoReply
          ? 'auto_reply'
          : isSelfSent
            ? 'self_sent'
            : isFormSmtpCopy
              ? 'form_smtp_copy'
              : 'not_support_alias',
      gmailMessageId: msg.id,
    };
  }

  const content = (decodeBody(msg.payload) || msg.snippet || '').trim();
  if (!content) {
    return { ignore: true, ignoreReason: 'empty_body', gmailMessageId: msg.id };
  }

  return {
    ignore: false,
    channelType: 'gmail_inbound',
    gmailMessageId: msg.id,
    gmailThreadId: msg.threadId,
    mimeMessageId: headers['message-id'] ?? null,
    inReplyTo: headers['in-reply-to'] ?? null,
    referencesHeader: headers.references ?? null,
    contactEmail: fromEmail,
    replyToEmail: replyToEmail || null,
    unexpectedReplyTo: Boolean(replyToEmail && replyToEmail !== fromEmail),
    contactName: extractName(fromRaw),
    subject: headers.subject || '(Sem assunto)',
    content,
    internalDateMs: msg.internalDate ? Number(msg.internalDate) : Date.now(),
    receivedAt: msg.internalDate
      ? new Date(Number(msg.internalDate)).toISOString()
      : new Date().toISOString(),
  };
}

/**
 * Ponto 4: Consome `nextPageToken` até o fim, processa item a item sem `.first()`
 * e avança cursor/mensagens processadas apenas até o último item contíguo confirmado.
 */
export async function pollGmailBatch(state, cfg, providers, processor) {
  const nowSec = Math.floor(Date.now() / 1000);
  const lastCursorSec = typeof state.lastGmailEpochSec === 'number'
    ? state.lastGmailEpochSec
    : nowSec - 900;
  const afterEpochSec = Math.max(0, lastCursorSec - cfg.overlapSeconds);
  const query = `label:"${cfg.gmailLabel}" after:${afterEpochSec}`;

  const processedIds = new Set(Array.isArray(state.processedIds) ? state.processedIds : []);
  const pendingIds = [];
  let pageToken = undefined;
  let pagesFetched = 0;

  do {
    const page = await providers.gmail.listMessages({ q: query, pageToken, maxResults: 50 });
    pagesFetched += 1;
    for (const item of page.messages ?? []) {
      if (item.id && !processedIds.has(item.id)) {
        pendingIds.push(item.id);
      }
    }
    pageToken = page.nextPageToken;
  } while (pageToken);

  const itemsWithTime = [];
  for (const id of pendingIds) {
    const full = await providers.gmail.getMessage(id);
    itemsWithTime.push(full);
  }
  itemsWithTime.sort((a, b) => Number(a.internalDate ?? 0) - Number(b.internalDate ?? 0));

  let succeededCount = 0;
  let failedAtId = null;
  let contiguousEpochSec = lastCursorSec;

  for (const rawMsg of itemsWithTime) {
    const normalized = normalizeGmailMessage(rawMsg, cfg);
    try {
      if (!normalized.ignore) {
        await processor(normalized);
      }
      processedIds.add(rawMsg.id);
      succeededCount += 1;
      const msgSec = Math.floor(Number(rawMsg.internalDate ?? Date.now()) / 1000);
      if (msgSec > contiguousEpochSec) {
        contiguousEpochSec = msgSec;
      }
    } catch {
      failedAtId = rawMsg.id;
      break;
    }
  }

  return {
    pagesFetched,
    totalFetched: itemsWithTime.length,
    succeededCount,
    failedAtId,
    nextState: {
      lastGmailEpochSec: failedAtId ? contiguousEpochSec : Math.max(contiguousEpochSec, nowSec),
      processedIds: [...processedIds].slice(-1000),
    },
  };
}

function buildConfirmationMime(item, ticketNumber, cfg) {
  const firstName = String(item.contactName ?? '').trim().split(/\s+/)[0] || '';
  const greeting = firstName && /^[A-Za-zÀ-ÿ-]{2,30}$/.test(firstName) ? `Olá, ${firstName}!` : 'Olá!';
  const subject = item.channelType === 'gmail_inbound'
    ? (/^re:/i.test(item.subject) ? item.subject : `Re: ${item.subject}`)
    : `[Nome Magnético] Recebemos sua mensagem (${ticketNumber || 'Suporte'})`;
  const textBody = `${greeting}\n\nRecebemos sua mensagem. Seu chamado é ${ticketNumber || 'registrado em nossa fila'}.\nSe quiser acrescentar algo, responda a este e-mail.\n\nEquipe Nome Magnético`;
  const messageIdHeader = `<nm-${ticketNumber || item.ticketId}-${Date.now()}@nomemagnetico.com.br>`;

  const lines = [
    `From: Nome Magnético Suporte <${cfg.senderAlias}>`,
    `Reply-To: ${cfg.senderAlias}`,
    `To: ${item.contactEmail}`,
    `Message-ID: ${messageIdHeader}`,
    `Subject: =?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
  ];
  if (item.mimeMessageId) {
    lines.push(`In-Reply-To: ${item.mimeMessageId}`);
    lines.push(`References: ${[item.referencesHeader, item.mimeMessageId].filter(Boolean).join(' ')}`);
  }
  lines.push('', Buffer.from(textBody, 'utf8').toString('base64'));
  const raw = Buffer.from(lines.join('\r\n'), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  return { raw, messageIdHeader };
}

/**
 * Reconcilia resultado `uncertain` no ledger consultando o provedor antes de decidir por reenvio.
 */
async function claimOrReconcileEffect({ effectKey, ticketId, effectType, destination }, providers) {
  let claim = await providers.ingest.claimEffect({ effectKey, ticketId, effectType, destination });
  if (claim.claimed) return { canExecute: true, providerRef: null };
  if (claim.reason === 'already_sent') return { canExecute: false, providerRef: claim.providerRef };

  if (claim.reason === 'needs_reconciliation' && typeof providers.reconcileProvider === 'function') {
    const check = await providers.reconcileProvider({ effectKey, ticketId, effectType, destination });
    const rec = await providers.ingest.reconcileEffect({
      effectKey,
      confirmedSent: Boolean(check?.confirmedSent),
      providerRef: check?.providerRef ?? null,
      destination,
    });
    if (rec.status === 'sent') {
      return { canExecute: false, providerRef: rec.providerRef };
    }
    claim = await providers.ingest.claimEffect({ effectKey, ticketId, effectType, destination });
    if (claim.claimed) return { canExecute: true, providerRef: null };
  }

  return { canExecute: false, providerRef: claim.providerRef ?? null };
}

/**
 * Pontos 5 e 6: Processa um único item de suporte de forma isolada e idempotente.
 * - Persiste/correlaciona ticket canônico (Gmail inbound tenta correlate primeiro mesmo sem In-Reply-To se threadId existir).
 * - Garante reserva `claimed === true` antes de todo envio Slack, Gmail ou Notion.
 * - Mantém alerta imediato Slack independente da confirmação e da IA, e atualiza na mesma thread.
 * - Executa triagem FAQ + IA + rascunho humano (com fallback manual se IA falhar).
 */
export async function processSupportItem(item, cfg, providers) {
  let ticketId = item.ticketId ?? null;
  let ticketNumber = item.ticketNumber ?? '';
  let messageId = item.messageId ?? null;
  let isNewTicket = item.channelType === 'outbox_event' && item.eventType === 'support.ticket_created';
  let reopened = Boolean(item.reopened);
  let notionPageId = item.notionPageId ?? null;
  let slackThreadTs = item.slackThreadTs ?? null;
  let slackChannelId = item.slackChannelId ?? cfg.slackChannelId;
  let gmailThreadId = item.gmailThreadId ?? null;
  let contactEmail = item.contactEmail ?? '';

  if (item.channelType === 'gmail_inbound') {
    let correlated = null;
    if (item.gmailThreadId || item.inReplyTo || item.referencesHeader) {
      correlated = await providers.ingest.correlateEmailReply({
        mailbox: cfg.mailbox,
        gmailMessageId: item.gmailMessageId,
        gmailThreadId: item.gmailThreadId,
        mimeMessageId: item.mimeMessageId,
        inReplyTo: item.inReplyTo,
        referencesHeader: item.referencesHeader,
        senderEmail: item.contactEmail,
        subject: item.subject,
        content: item.content,
        receivedAt: item.receivedAt,
      });
    }

    if (correlated?.action === 'ignored') return { status: 'ignored' };
    if (correlated?.action === 'review_ambiguous') {
      return { status: 'review_ambiguous', reason: correlated.reason, ticketId: correlated.ticketId ?? null };
    }

    if (correlated && (correlated.action === 'appended' || correlated.action === 'reopened' || correlated.action === 'duplicate' || correlated.action === 'created_after_closed')) {
      ticketId = correlated.ticketId;
      ticketNumber = correlated.ticketNumber ?? ticketNumber;
      messageId = correlated.messageId ?? messageId;
      reopened = Boolean(correlated.reopened);
      notionPageId = correlated.notionPageId ?? notionPageId;
      slackThreadTs = correlated.slackThreadTs ?? slackThreadTs;
      slackChannelId = correlated.slackChannelId ?? slackChannelId;
      isNewTicket = correlated.action === 'created_after_closed';
    } else {
      const created = await providers.ingest.createFromEmail({
        mailbox: cfg.mailbox,
        gmailMessageId: item.gmailMessageId,
        gmailThreadId: item.gmailThreadId,
        mimeMessageId: item.mimeMessageId,
        contactEmail: item.contactEmail,
        contactName: item.contactName || null,
        subject: item.subject,
        content: item.content,
        receivedAt: item.receivedAt,
      });
      if (created.action === 'ignored') return { status: 'ignored' };
      if (created.action === 'review_ambiguous') return { status: 'review_ambiguous' };
      ticketId = created.ticketId;
      ticketNumber = created.ticketNumber ?? '';
      messageId = created.messageId ?? null;
      isNewTicket = created.action === 'created';
    }
  } else if (item.channelType === 'outbox_event') {
    const refs = await providers.ingest.getTicketRefs(ticketId).catch(() => null);
    if (refs) {
      ticketNumber = refs.ticketNumber ?? ticketNumber;
      notionPageId = refs.notionPageId ?? notionPageId;
      slackThreadTs = refs.slackThreadTs ?? slackThreadTs;
      slackChannelId = refs.slackChannelId ?? slackChannelId;
      gmailThreadId = refs.gmailThreadId ?? gmailThreadId;
      contactEmail = refs.contactEmail ?? contactEmail;
    }
  }

  const eventKey = item.eventId ?? `gmail:${item.gmailMessageId}`;

  // 1. Notion (criação única por chamado ou comentário/reabertura por evento)
  try {
    const notionKey = isNewTicket ? `notion_create:${ticketId}` : `notion_update:${eventKey}`;
    const notionGate = await claimOrReconcileEffect(
      { effectKey: notionKey, ticketId, effectType: 'notion_sync', destination: cfg.notionTicketsDbId },
      providers,
    );
    if (notionGate.canExecute) {
      try {
        if (!notionPageId && isNewTicket) {
          const contactId = await providers.notion.ensureContact({
            databaseId: cfg.notionContactsDbId,
            email: contactEmail,
            name: item.contactName || contactEmail,
          });
          const createdPage = await providers.notion.createTicket({
            databaseId: cfg.notionTicketsDbId,
            productPageId: cfg.notionProductPageId,
            contactPageId: contactId,
            ticketId,
            ticketNumber,
            subject: item.subject,
            channel: item.channelType === 'gmail_inbound' ? cfg.mailbox : 'Formulário do site',
            threadId: gmailThreadId,
          });
          notionPageId = createdPage.pageId;
          await providers.ingest.linkProviders({ ticketId, notionPageId });
          await providers.ingest.completeEffect({
            effectKey: notionKey,
            status: 'sent',
            providerRef: notionPageId,
            destination: cfg.notionTicketsDbId,
          });
        } else if (notionPageId) {
          await providers.notion.commentAndReopen({
            pageId: notionPageId,
            reopened,
            summary: `[${ticketNumber || ticketId}] Nova mensagem recebida.`,
          });
          await providers.ingest.completeEffect({
            effectKey: notionKey,
            status: 'sent',
            providerRef: notionPageId,
            destination: cfg.notionTicketsDbId,
          });
        }
      } catch (err) {
        await providers.ingest.completeEffect({
          effectKey: notionKey,
          status: err?.isTimeout ? 'uncertain' : 'failed',
          lastError: err?.message ?? 'notion_error',
        });
      }
    }
  } catch {
    // Falha no Notion não bloqueia alerta Slack nem confirmação
  }

  // 2. Slack imediato (independente da confirmação e da IA)
  const slackKey = isNewTicket ? `slack_initial:${ticketId}` : `slack_update:${eventKey}`;
  try {
    const slackGate = await claimOrReconcileEffect(
      { effectKey: slackKey, ticketId, effectType: 'slack_alert', destination: cfg.slackChannelId },
      providers,
    );
    if (slackGate.canExecute) {
      try {
        const res = await providers.slack.postMessage({
          channel: cfg.slackChannelId,
          thread_ts: !isNewTicket && slackThreadTs ? slackThreadTs : undefined,
          text: isNewTicket
            ? `🎫 *[NM Suporte · TESTE]* Chamado \`${ticketNumber || ticketId}\` aberto\n• *Origem:* ${item.channelType}\n• *ID:* \`${ticketId}\``
            : `💬 *[NM Suporte · TESTE]* Novo retorno em \`${ticketNumber || ticketId}\`${reopened ? ' (Reaberto)' : ''}`,
        });
        if (isNewTicket && res?.ts) {
          slackThreadTs = res.ts;
          await providers.ingest.linkProviders({
            ticketId,
            slackThreadTs: res.ts,
            slackChannelId: cfg.slackChannelId,
          });
        }
        await providers.ingest.completeEffect({
          effectKey: slackKey,
          status: 'sent',
          providerRef: res?.ts ?? 'ok',
          destination: cfg.slackChannelId,
        });
      } catch (err) {
        await providers.ingest.completeEffect({
          effectKey: slackKey,
          status: err?.isTimeout ? 'uncertain' : 'failed',
          lastError: err?.message ?? 'slack_error',
        });
      }
    } else if (slackGate.providerRef && !slackThreadTs) {
      slackThreadTs = slackGate.providerRef;
    }
  } catch {
    // Continua para confirmação e triagem
  }

  // 3. Confirmação automática única (desligada por padrão; valida allowlist + bloqueia aliases/bounces)
  const canConfirm =
    cfg.autoConfirmEnabled &&
    isNewTicket &&
    item.sendOpenConfirmation !== false &&
    !item.unexpectedReplyTo &&
    isRecipientAllowedForTest(contactEmail, cfg);

  if (canConfirm) {
    const confirmKey = `auto_confirm:${ticketId}`;
    const confirmGate = await claimOrReconcileEffect(
      { effectKey: confirmKey, ticketId, effectType: 'gmail_auto_confirm', destination: contactEmail },
      providers,
    );
    if (confirmGate.canExecute) {
      const mime = buildConfirmationMime({ ...item, contactEmail, ticketId }, ticketNumber, cfg);
      try {
        const sent = await providers.gmail.sendMessage({
          raw: mime.raw,
          threadId: gmailThreadId || undefined,
        });
        gmailThreadId = sent.threadId ?? gmailThreadId;
        await providers.ingest.linkProviders({
          ticketId,
          gmailMailbox: cfg.mailbox,
          gmailThreadId,
          gmailMessageId: sent.id,
          mimeMessageId: mime.messageIdHeader,
        });
        await providers.ingest.completeEffect({
          effectKey: confirmKey,
          status: 'sent',
          providerRef: sent.id,
          destination: contactEmail,
        });
      } catch (err) {
        await providers.ingest.completeEffect({
          effectKey: confirmKey,
          status: err?.isTimeout ? 'uncertain' : 'failed',
          lastError: err?.message ?? 'gmail_send_error',
        });
      }
    }
  }

  // 4. Triagem FAQ + IA + Rascunho para aprovação humana + Atualização na mesma thread Slack
  let triage = {
    priority: 'P2',
    category: 'dúvida',
    summary: 'Triagem manual necessária',
    draftText: null,
    aiFailed: false,
  };

  try {
    const faqs = await providers.faq.listActive();
    triage = await providers.ai.classifyAndDraft({
      subject: item.subject,
      content: item.content,
      faqs,
    });
  } catch {
    triage = { ...triage, aiFailed: true };
  }

  if (notionPageId && !triage.aiFailed) {
    try {
      await providers.notion.updateClassification({
        pageId: notionPageId,
        priority: triage.priority,
        category: triage.category,
      });
    } catch {
      // Não interrompe thread Slack/rascunho
    }
  }

  if (triage.draftText && isRecipientAllowedForTest(contactEmail, cfg)) {
    const draftKey = `gmail_draft:${eventKey}`;
    try {
      const draftGate = await claimOrReconcileEffect(
        { effectKey: draftKey, ticketId, effectType: 'gmail_draft', destination: contactEmail },
        providers,
      );
      if (draftGate.canExecute) {
        const draftRes = await providers.gmail.createDraft({
          to: contactEmail,
          from: cfg.senderAlias,
          subject: /^re:/i.test(item.subject) ? item.subject : `Re: ${item.subject}`,
          threadId: gmailThreadId || undefined,
          text: triage.draftText,
        });
        await providers.ingest.completeEffect({
          effectKey: draftKey,
          status: 'sent',
          providerRef: draftRes?.id ?? 'draft',
          destination: contactEmail,
        });
      }
    } catch {
      await providers.ingest.completeEffect({
        effectKey: draftKey,
        status: 'failed',
        lastError: 'gmail_draft_error',
      }).catch(() => {});
    }
  }

  if (slackThreadTs) {
    const triageSlackKey = `slack_triage:${eventKey}`;
    try {
      const triageGate = await claimOrReconcileEffect(
        { effectKey: triageSlackKey, ticketId, effectType: 'slack_triage_update', destination: cfg.slackChannelId },
        providers,
      );
      if (triageGate.canExecute) {
        const isHigh = triage.priority === 'P0' || triage.priority === 'P1';
        const mention = isHigh && cfg.slackOnCallMention ? `${cfg.slackOnCallMention} ` : '';
        const text = `${mention}📋 *Classificação:* ${triage.priority} · ${triage.category}\n• *Resumo:* ${triage.summary}`;
        const res = await providers.slack.postMessage({
          channel: cfg.slackChannelId,
          thread_ts: slackThreadTs,
          text,
        });
        await providers.ingest.completeEffect({
          effectKey: triageSlackKey,
          status: 'sent',
          providerRef: res?.ts ?? 'ok',
          destination: cfg.slackChannelId,
        });
      }
    } catch {
      await providers.ingest.completeEffect({
        effectKey: triageSlackKey,
        status: 'failed',
        lastError: 'slack_triage_error',
      }).catch(() => {});
    }
  }

  return {
    status: 'processed',
    ticketId,
    ticketNumber,
    messageId,
    notionPageId,
    slackThreadTs,
    gmailThreadId,
    aiFailed: Boolean(triage.aiFailed),
  };
}

/**
 * Ponto 6: Envia resposta humana aprovada pelo alias de suporte na mesma conversa Gmail
 * (ou inicia conversa validada se o chamado não tiver thread) e registra no histórico do painel.
 */
export async function sendApprovedTeamReply({ ticketId, content, nextStatus }, cfg, providers) {
  const refs = await providers.ingest.getTicketRefs(ticketId);
  if (!refs || !refs.contactEmail || !isRecipientAllowedForTest(refs.contactEmail, cfg)) {
    throw new Error('approved_reply_invalid_recipient');
  }

  const replyEffectKey = `team_reply:${ticketId}:${createHash('sha256').update(content).digest('hex').slice(0, 16)}`;
  const gate = await claimOrReconcileEffect(
    { effectKey: replyEffectKey, ticketId, effectType: 'gmail_team_reply', destination: refs.contactEmail },
    providers,
  );
  if (!gate.canExecute) {
    return { status: 'duplicate', providerRef: gate.providerRef };
  }

  const mimeMessageId = `<nm-team-${ticketId}-${Date.now()}@nomemagnetico.com.br>`;
  const subject = `[Nome Magnético] Chamado ${refs.ticketNumber || ticketId}`;
  const lines = [
    `From: Nome Magnético Suporte <${cfg.senderAlias}>`,
    `Reply-To: ${cfg.senderAlias}`,
    `To: ${refs.contactEmail}`,
    `Message-ID: ${mimeMessageId}`,
    `Subject: =?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
  ];
  if (refs.mimeMessageId) {
    lines.push(`In-Reply-To: ${refs.mimeMessageId}`);
    lines.push(`References: ${refs.mimeMessageId}`);
  }
  lines.push('', Buffer.from(content, 'utf8').toString('base64'));
  const raw = Buffer.from(lines.join('\r\n'), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const sent = await providers.gmail.sendMessage({
    raw,
    threadId: refs.gmailThreadId || undefined,
  });

  await providers.ingest.recordTeamReply({
    ticketId,
    content,
    channel: 'email',
    deliveryStatus: 'sent',
    gmailMailbox: cfg.mailbox,
    gmailMessageId: sent.id,
    gmailThreadId: sent.threadId ?? refs.gmailThreadId,
    mimeMessageId,
    inReplyTo: refs.mimeMessageId,
    referencesHeader: refs.mimeMessageId,
    nextStatus: nextStatus ?? null,
  });

  await providers.ingest.completeEffect({
    effectKey: replyEffectKey,
    status: 'sent',
    providerRef: sent.id,
    destination: refs.contactEmail,
  });

  return { status: 'sent', gmailMessageId: sent.id, gmailThreadId: sent.threadId ?? refs.gmailThreadId };
}
