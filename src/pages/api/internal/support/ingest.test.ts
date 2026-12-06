import assert from 'node:assert/strict';
import { beforeEach, describe, it, mock } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';

interface TicketRow {
  id: string;
  ticket_number: string;
  subject: string;
  status: string;
  contact_email: string | null;
  contact_name: string | null;
  user_id: string | null;
  source: string;
  gmail_mailbox: string | null;
  gmail_message_id: string | null;
  gmail_thread_id: string | null;
  mime_message_id: string | null;
  notion_page_id: string | null;
  slack_thread_ts: string | null;
  slack_channel_id: string | null;
  reopened_at: string | null;
  reopen_count: number;
  resolved_at: string | null;
  previous_ticket_id?: string;
  last_message_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  ticket_id: string;
  author_id: string | null;
  is_admin: boolean;
  visibility: string;
  channel: string;
  sender_type: string;
  delivery_status: string;
  gmail_message_id: string | null;
  gmail_thread_id: string | null;
  mime_message_id: string | null;
  in_reply_to: string | null;
  references_header: string | null;
  content: string;
  created_at: string;
}

interface LedgerRow {
  effect_key: string;
  ticket_id: string;
  effect_type: string;
  status: string;
  provider_ref: string | null;
  destination: string | null;
  attempts: number;
  last_error: string | null;
  updated_at: string;
}

const tickets: TicketRow[] = [];
const messages: MessageRow[] = [];
const ledger: LedgerRow[] = [];
const outbox: Array<Record<string, unknown>> = [];
const profiles: Array<Record<string, unknown>> = [];
const subscriptions: Array<Record<string, unknown>> = [];
let accountReadFails = false;
let subscriptionReadFails = false;
let seq = 100;

function resetDb() {
  tickets.length = 0;
  messages.length = 0;
  ledger.length = 0;
  outbox.length = 0;
  profiles.length = 0;
  subscriptions.length = 0;
  accountReadFails = false;
  subscriptionReadFails = false;
  gmailResults.clear();
  seq = 100;
}

function createFrom() {
  return (table: string) => {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    let pendingInsert: Record<string, unknown> | null = null;
    let pendingUpdate: Record<string, unknown> | null = null;
    let isDelete = false;

    const getStore = (): Array<Record<string, unknown>> => {
      if (table === 'support_tickets') return tickets as unknown as Array<Record<string, unknown>>;
      if (table === 'support_messages') return messages as unknown as Array<Record<string, unknown>>;
      if (table === 'support_effect_ledger') return ledger as unknown as Array<Record<string, unknown>>;
      if (table === 'support_outbox_events') return outbox;
      if (table === 'profiles') return profiles;
      if (table === 'subscriptions') return subscriptions;
      return [];
    };

    const matchAll = () => getStore().filter((row) => filters.every((fn) => fn(row)));

    const executeInsert = () => {
      if (table === 'support_tickets') {
        const dup = tickets.find(
          (t) =>
            pendingInsert!.gmail_message_id &&
            t.gmail_mailbox === pendingInsert!.gmail_mailbox &&
            t.gmail_message_id === pendingInsert!.gmail_message_id,
        );
        if (dup) return { data: null, error: { code: '23505' } };
        seq += 1;
        const created: TicketRow = {
          id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
          ticket_number: `TKT-${seq}`,
          subject: String(pendingInsert!.subject),
          status: String(pendingInsert!.status ?? 'open'),
          contact_email: (pendingInsert!.contact_email as string) ?? null,
          contact_name: (pendingInsert!.contact_name as string) ?? null,
          user_id: (pendingInsert!.user_id as string) ?? null,
          source: String(pendingInsert!.source ?? 'email'),
          gmail_mailbox: (pendingInsert!.gmail_mailbox as string) ?? null,
          gmail_message_id: (pendingInsert!.gmail_message_id as string) ?? null,
          gmail_thread_id: (pendingInsert!.gmail_thread_id as string) ?? null,
          mime_message_id: (pendingInsert!.mime_message_id as string) ?? null,
          notion_page_id: null,
          slack_thread_ts: null,
          slack_channel_id: null,
          reopened_at: null,
          reopen_count: 0,
          resolved_at: null,
          last_message_at: String(pendingInsert!.last_message_at ?? new Date().toISOString()),
          updated_at: new Date().toISOString(),
        };
        tickets.push(created);
        return { data: created, error: null };
      }

      if (table === 'support_messages') {
        const dup = messages.find(
          (m) => pendingInsert!.gmail_message_id && m.gmail_message_id === pendingInsert!.gmail_message_id,
        );
        if (dup) return { data: null, error: { code: '23505' } };
        seq += 1;
        const created: MessageRow = {
          id: `10000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
          ticket_id: String(pendingInsert!.ticket_id),
          author_id: (pendingInsert!.author_id as string) ?? null,
          is_admin: Boolean(pendingInsert!.is_admin),
          visibility: String(pendingInsert!.visibility ?? 'public'),
          channel: String(pendingInsert!.channel ?? 'email'),
          sender_type: String(pendingInsert!.sender_type ?? 'customer'),
          delivery_status: String(pendingInsert!.delivery_status ?? 'sent'),
          gmail_message_id: (pendingInsert!.gmail_message_id as string) ?? null,
          gmail_thread_id: (pendingInsert!.gmail_thread_id as string) ?? null,
          mime_message_id: (pendingInsert!.mime_message_id as string) ?? null,
          in_reply_to: (pendingInsert!.in_reply_to as string) ?? null,
          references_header: (pendingInsert!.references_header as string) ?? null,
          content: String(pendingInsert!.content),
          created_at: String(pendingInsert!.created_at ?? new Date().toISOString()),
        };
        messages.push(created);
        return { data: created, error: null };
      }

      if (table === 'support_effect_ledger') {
        const dup = ledger.find((l) => l.effect_key === pendingInsert!.effect_key);
        if (dup) return { data: null, error: { code: '23505' } };
        const created: LedgerRow = {
          effect_key: String(pendingInsert!.effect_key),
          ticket_id: String(pendingInsert!.ticket_id),
          effect_type: String(pendingInsert!.effect_type),
          status: String(pendingInsert!.status ?? 'pending'),
          provider_ref: null,
          destination: (pendingInsert!.destination as string) ?? null,
          attempts: Number(pendingInsert!.attempts ?? 1),
          last_error: null,
          updated_at: new Date().toISOString(),
        };
        ledger.push(created);
        return { data: created, error: null };
      }

      return { data: null, error: null };
    };

    const builder = {
      select() {
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((row) => row[col] === val);
        return builder;
      },
      ilike(col: string, value: string) {
        filters.push((row) => String(row[col]).toLowerCase() === value.toLowerCase());
        return builder;
      },
      gt(col: string, value: string) {
        filters.push((row) => String(row[col]) > value);
        return builder;
      },
      limit() {
        return builder;
      },
      in(col: string, vals: unknown[]) {
        filters.push((row) => vals.includes(row[col]));
        return builder;
      },
      insert(row: Record<string, unknown>) {
        pendingInsert = row;
        return builder;
      },
      update(patch: Record<string, unknown>) {
        pendingUpdate = patch;
        return builder;
      },
      delete() {
        isDelete = true;
        return builder;
      },
      maybeSingle() {
        if (accountReadFails && table === 'profiles') {
          return Promise.resolve({ data: null, error: { code: 'unavailable' } });
        }
        if (pendingUpdate) {
          const rows = matchAll();
          if (rows[0]) Object.assign(rows[0], pendingUpdate);
          return Promise.resolve({ data: rows[0] ?? null, error: null });
        }
        const rows = matchAll();
        return Promise.resolve({ data: rows[0] ?? null, error: null });
      },
      single() {
        if (pendingInsert) {
          return Promise.resolve(executeInsert());
        }
        const rows = matchAll();
        return Promise.resolve({ data: rows[0] ?? null, error: null });
      },
      then(onFulfilled: (v: unknown) => unknown, onRejected?: (r: unknown) => unknown) {
        if (pendingUpdate) {
          const rows = matchAll();
          for (const r of rows) Object.assign(r, pendingUpdate);
          return Promise.resolve({ data: rows, error: null }).then(onFulfilled, onRejected);
        }
        if (isDelete) {
          const store = getStore();
          for (let i = store.length - 1; i >= 0; i -= 1) {
            if (filters.every((fn) => fn(store[i]))) store.splice(i, 1);
          }
          return Promise.resolve({ error: null }).then(onFulfilled, onRejected);
        }
        const response = table === 'subscriptions' && subscriptionReadFails
          ? { data: null, error: { code: 'unavailable' } }
          : { data: matchAll(), error: null };
        return Promise.resolve(response).then(onFulfilled, onRejected);
      },
    };
    return builder;
  };
}

type RpcResult = { data: unknown; error: { code: string } | null };
const gmailResults = new Map<string, Record<string, unknown>>();
let mockRpcHandler: (fn: string, params: Record<string, unknown>) => Promise<RpcResult>;

async function fakeGmailRpc(fn: string, params: Record<string, unknown>): Promise<RpcResult> {
  assert.equal(fn, 'resolve_support_gmail_intake_atomic');
  const gmailId = String(params.p_gmail_message_id);
  const sender = String(params.p_sender_email);
  const mailbox = String(params.p_mailbox);
  const thread = params.p_gmail_thread_id as string | null;
  const eventId = String(params.p_event_id);
  const existing = gmailResults.get(eventId) ?? gmailResults.get(gmailId);
  if (existing) return { data: { ...existing, replayed: true }, error: null };

  const references = params.p_reference_ids as string[];
  const candidates = tickets.filter((row) =>
    (row.gmail_mailbox === mailbox && thread && row.gmail_thread_id === thread) ||
    messages.some((message) => message.ticket_id === row.id && references.includes(message.mime_message_id ?? '')),
  );
  const leaves = candidates.filter((row) => !candidates.some((other) => other.previous_ticket_id === row.id));
  const candidate = leaves[0];
  if (leaves.length > 1 || (candidate && candidate.contact_email !== sender) || (!candidate && references.length)) {
    const reason = leaves.length > 1 ? 'multiple_tickets_matched'
      : candidate ? 'unexpected_sender' : 'unconfirmed_reference';
    return { data: { decision: 'revisao', reason }, error: null };
  }
  if (!candidate && !params.p_allow_opening) return { data: { decision: 'unmatched' }, error: null };

  const previousStatus = candidate?.status ?? null;
  const afterClosing = previousStatus === 'closed' || previousStatus === 'resolved';
  // Synchronous mutations model the single RPC boundary, independent of API delivery order.
  let ticket = candidate;
  if (!ticket || afterClosing) {
    const created = await mockSupabase.from('support_tickets').insert({
      gmail_mailbox: mailbox, gmail_thread_id: thread, gmail_message_id: gmailId,
      mime_message_id: params.p_mime_message_id, contact_email: sender, subject: params.p_subject,
    }).single();
    ticket = created.data as TicketRow;
    if (afterClosing) ticket.previous_ticket_id = candidate.id;
  }
  const result = {
    decision: afterClosing ? 'abertura_apos_encerramento' : candidate ? 'continuidade' : 'abertura',
    ticket_id: ticket.id, ticket_number: ticket.ticket_number,
    ticket_anterior: afterClosing ? candidate.ticket_number : null,
    status: ticket.status, previous_status: previousStatus, user_id: ticket.user_id,
    notion_page_id: ticket.notion_page_id, slack_thread_ts: null, slack_channel_id: null,
    message_id: `msg-${gmailId}`,
  };
  gmailResults.set(eventId, result);
  gmailResults.set(gmailId, result);
  await mockSupabase.from('support_messages').insert({
    ticket_id: ticket.id, gmail_message_id: gmailId, gmail_thread_id: thread,
    mime_message_id: params.p_mime_message_id, content: params.p_content,
  }).single();
  return { data: result, error: null };
}

let gmailRpcQueue = Promise.resolve();
const mockSupabase = {
  from: createFrom(),
  rpc(fn: string, params: Record<string, unknown>) {
    return {
      single: () => {
        const pending = gmailRpcQueue.then(() => mockRpcHandler(fn, params));
        gmailRpcQueue = pending.then(() => undefined, () => undefined);
        return pending;
      },
    };
  },
} as unknown as SupabaseClient;

mock.module('../../../../backend/db/supabase', {
  namedExports: { supabase: mockSupabase },
});

const { POST } = await import('./ingest.ts');

async function callIngest(body: unknown, secret = 'segredo-interno-teste') {
  const req = new Request('http://localhost/api/internal/support/ingest', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(secret ? { 'X-Internal-Secret': secret } : {}),
    },
    body: JSON.stringify(body),
  });
  return POST({ request: req } as Parameters<typeof POST>[0]);
}

describe('POST /api/internal/support/ingest (DEV-365)', { concurrency: false }, () => {
  beforeEach(() => {
    resetDb();
    mockRpcHandler = fakeGmailRpc;
    process.env.INTERNAL_API_SECRET = 'segredo-interno-teste';
  });

  it('rejeita chamada sem X-Internal-Secret válido', async () => {
    const res = await callIngest(
      {
        action: 'create_from_email',
        mailbox: 'suporte@nomemagnetico.com.br',
        gmailMessageId: 'gm-1',
        gmailThreadId: 'th-1',
        contactEmail: 'cliente@example.com',
        subject: 'Ajuda',
        content: 'Mensagem teste',
      },
      '',
    );
    assert.equal(res.status, 401);
    assert.equal(tickets.length, 0);
  });

  it('mantém a rota legada e abre novo protocolo após encerramento', async () => {
    const createRes = await callIngest({
      action: 'create_from_email',
      mailbox: 'suporte@nomemagnetico.com.br',
      gmailMessageId: 'gm-1',
      gmailThreadId: 'th-1',
      mimeMessageId: '<msg-1@example.com>',
      contactEmail: 'Cliente@Example.com',
      contactName: 'Maria Teste',
      subject: 'Dúvida pagamento',
      content: 'Oi, preciso de ajuda.',
    });
    assert.equal(createRes.status, 200);
    const created = await createRes.json();
    assert.equal(created.action, 'created');
    assert.equal(tickets.length, 1);
    assert.equal(messages.length, 1);

    // Reentrega da mesma mensagem Gmail não duplica
    const dupRes = await callIngest({
      action: 'create_from_email',
      mailbox: 'suporte@nomemagnetico.com.br',
      gmailMessageId: 'gm-1',
      gmailThreadId: 'th-1',
      contactEmail: 'cliente@example.com',
      subject: 'Dúvida pagamento',
      content: 'Oi, preciso de ajuda.',
    });
    const dup = await dupRes.json();
    assert.equal(dup.action, 'duplicate');
    assert.equal(tickets.length, 1);

    // A resposta na mesma conversa cria o sucessor sem reabrir o chamado.
    tickets[0].status = 'closed';
    const replyRes = await callIngest({
      action: 'correlate_email_reply',
      mailbox: 'suporte@nomemagnetico.com.br',
      gmailMessageId: 'gm-2',
      gmailThreadId: 'th-1',
      inReplyTo: '<msg-1@example.com>',
      senderEmail: 'cliente@example.com',
      content: 'Complementando minha dúvida após fechamento.',
    });
    const reply = await replyRes.json();
    assert.equal(reply.action, 'created_after_closed');
    assert.equal(reply.reopened, false);
    assert.equal(reply.ticketAnterior, created.ticketNumber);
    assert.notEqual(reply.ticketId, created.ticketId);
    assert.equal(tickets[0].status, 'closed');
    assert.equal(tickets[0].reopen_count, 0);
    assert.equal(messages.length, 2);
  });

  it('bloqueia correlação quando remetente não participa do chamado (ambiguidade)', async () => {
    await callIngest({
      action: 'create_from_email',
      mailbox: 'suporte@nomemagnetico.com.br',
      gmailMessageId: 'gm-10',
      gmailThreadId: 'th-10',
      contactEmail: 'titular@example.com',
      subject: 'Assunto comum',
      content: 'Mensagem do titular.',
    });

    const badReply = await callIngest({
      action: 'correlate_email_reply',
      mailbox: 'suporte@nomemagnetico.com.br',
      gmailMessageId: 'gm-11',
      gmailThreadId: 'th-10',
      senderEmail: 'terceiro@example.com',
      content: 'Tentativa externa na mesma thread.',
    });
    const body = await badReply.json();
    assert.equal(body.action, 'review_ambiguous');
    assert.equal(body.reason, 'unexpected_sender');
    assert.equal(messages.length, 1);
  });

  it('garante atomicidade no ledger de efeitos contra corrida de 2 workers', async () => {
    const createRes = await callIngest({
      action: 'create_from_email',
      mailbox: 'suporte@nomemagnetico.com.br',
      gmailMessageId: 'gm-20',
      gmailThreadId: 'th-20',
      contactEmail: 'ana@example.com',
      subject: 'Teste concorrência',
      content: 'Conteúdo teste.',
    });
    const { ticketId } = await createRes.json();

    const [c1, c2] = await Promise.all([
      callIngest({
        action: 'claim_effect',
        effectKey: `slack_initial:${ticketId}`,
        ticketId,
        effectType: 'slack_alert',
      }),
      callIngest({
        action: 'claim_effect',
        effectKey: `slack_initial:${ticketId}`,
        ticketId,
        effectType: 'slack_alert',
      }),
    ]);

    const r1 = await c1.json();
    const r2 = await c2.json();
    assert.equal([r1.claimed, r2.claimed].filter(Boolean).length, 1);

    await callIngest({
      action: 'complete_effect',
      effectKey: `slack_initial:${ticketId}`,
      status: 'uncertain',
      lastError: 'timeout_slack',
    });

    const c3 = await callIngest({
      action: 'claim_effect',
      effectKey: `slack_initial:${ticketId}`,
      ticketId,
      effectType: 'slack_alert',
    });
    const r3 = await c3.json();
    assert.equal(r3.claimed, false);
    assert.equal(r3.reason, 'needs_reconciliation');

    const rec = await callIngest({
      action: 'reconcile_effect',
      effectKey: `slack_initial:${ticketId}`,
      confirmedSent: false,
      lastError: 'not_found_in_slack',
    });
    assert.equal(rec.status, 200);
    assert.equal((await rec.json()).status, 'failed');

    const c4 = await callIngest({
      action: 'claim_effect',
      effectKey: `slack_initial:${ticketId}`,
      ticketId,
      effectType: 'slack_alert',
    });
    assert.equal((await c4.json()).claimed, true);
  });

  it('correlaciona resposta Gmail sem In-Reply-To nem References quando gmailThreadId já está vinculado', async () => {
    await callIngest({
      action: 'create_from_email',
      mailbox: 'suporte@nomemagnetico.com.br',
      gmailMessageId: 'gm-30',
      gmailThreadId: 'th-30',
      contactEmail: 'cliente30@example.com',
      subject: 'Dúvida',
      content: 'Mensagem inicial.',
    });

    const reply = await callIngest({
      action: 'correlate_email_reply',
      mailbox: 'suporte@nomemagnetico.com.br',
      gmailMessageId: 'gm-31',
      gmailThreadId: 'th-30',
      inReplyTo: null,
      referencesHeader: null,
      senderEmail: 'cliente30@example.com',
      content: 'Resposta sem headers de referência.',
    });
    const body = await reply.json();
    assert.equal(body.action, 'appended');
    assert.equal(messages.length, 2);
  });

  it('falha sem escrever fora da RPC quando a operação transacional falha', async () => {
    mockRpcHandler = async (fn, params) => {
      assert.equal(fn, 'resolve_support_gmail_intake_atomic');
      assert.equal(params.p_sender_email, 'cliente@example.com');
      assert.equal(params.p_allow_opening, true);
      return { data: null, error: { code: '23514' } };
    };
    const response = await callIngest({
      action: 'create_from_email',
      mailbox: 'suporte@nomemagnetico.com.br',
      gmailMessageId: 'gm-atomic-fail',
      gmailThreadId: 'th-atomic-fail',
      contactEmail: 'Cliente@Example.com',
      subject: 'Assunto',
      content: 'Mensagem',
    });
    assert.equal(response.status, 500);
    assert.equal(tickets.length, 0);
    assert.equal(messages.length, 0);
  });
});

describe('resolve_intake — eventos de formulário (DEV-367)', () => {
  const ownerId = '11111111-1111-4111-8111-111111111111';
  const email = 'cliente@example.com';

  function seedForm(userId: string | null) {
    const id = '22222222-2222-4222-8222-222222222222';
    const ticketNumber = 'TKT-0018';
    const eventId = `ticket_created:${id}`;
    tickets.push({
      id,
      ticket_number: ticketNumber,
      subject: 'Dúvida',
      status: 'open',
      contact_email: email,
      contact_name: null,
      user_id: userId,
      source: 'form',
      gmail_mailbox: null,
      gmail_message_id: null,
      gmail_thread_id: null,
      mime_message_id: null,
      notion_page_id: 'notion-18',
      slack_thread_ts: null,
      slack_channel_id: null,
      reopened_at: null,
      reopen_count: 0,
      resolved_at: null,
      last_message_at: '2026-12-02T14:00:00Z',
      updated_at: '2026-12-02T14:00:00Z',
    });
    outbox.push({
      event_id: eventId,
      event_type: 'support.ticket_created',
      event_version: 1,
      ticket_id: id,
    });
    return {
      versao: 1,
      origem: userId ? 'form_auth' : 'form_public',
      event_id: `form:nm:${eventId}`,
      event_type: 'support.ticket_created',
      ticket_id: id,
      ticket_number: ticketNumber,
      email_cliente: email,
      user_id: userId,
      caixa_suporte: 'suporte@nomemagnetico.com.br',
      auth_verified: Boolean(userId),
    };
  }

  beforeEach(() => {
    resetDb();
    mockRpcHandler = fakeGmailRpc;
    process.env.INTERNAL_API_SECRET = 'segredo-interno-teste';
  });

  it('confirma o protocolo original em reentregas simultâneas e preserva o vínculo da sessão', async () => {
    const event = seedForm(ownerId);
    profiles.push({ id: ownerId, email, role: 'customer', is_test: false, test_ends_at: null });
    subscriptions.push({ id: 'sub-1', user_id: ownerId, product_type: 'nome_social', ends_at: '2099-01-01' });

    const results = await Promise.all([
      callIngest({ action: 'resolve_intake', event }),
      callIngest({ action: 'resolve_intake', event: { ...event, event_id: outbox[0].event_id } }),
    ]);
    const expected = {
      context: {
        event_type: 'support.ticket_created',
        ticket_id: event.ticket_id,
        ticket_number: 'TKT-0018',
        ticket_anterior: null,
        status_chamado: 'open',
        acao_chamado: 'abertura',
        situacao_cadastro: 'ativo',
        situacao_cadastro_detalhe: 'Pagante ativo',
        acesso_ate: '2099-01-01',
        vinculo_conta: 'verificado',
        motivo_revisao: null,
        notion_page_id: 'notion-18',
      },
      slack_claim: null,
    };
    for (const response of results) {
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), expected);
    }
    assert.equal(tickets.length, 1);
    assert.equal(outbox.length, 1);
  });

  it('distingue conta inativa de ausência de cadastro sem vincular o chamado público', async () => {
    const event = seedForm(null);
    const anonymous = await callIngest({ action: 'resolve_intake', event });
    assert.equal((await anonymous.json()).context.situacao_cadastro, 'sem_cadastro');

    profiles.push({ id: ownerId, email: email.toUpperCase(), role: 'customer', is_test: false });
    const response = await callIngest({ action: 'resolve_intake', event });
    const { context } = await response.json();
    assert.equal(context.situacao_cadastro, 'inativo');
    assert.equal(context.vinculo_conta, 'pendente');
    assert.equal(tickets[0].user_id, null);
  });

  it('devolve uma falha recuperável quando o cadastro está indisponível', async () => {
    const event = seedForm(null);
    accountReadFails = true;
    const response = await callIngest({ action: 'resolve_intake', event });
    assert.equal(response.status, 503);
    const { context, slack_claim } = await response.json();
    assert.equal(context.situacao_cadastro, 'desconhecido');
    assert.equal(context.ticket_number, 'TKT-0018');
    assert.equal(slack_claim, null);
  });

  it('encaminha pares de IDs ou participantes conflitantes para revisão sem expor o chamado', async () => {
    const event = seedForm(ownerId);
    for (const override of [
      { ticket_number: 'TKT-0019' },
      { event_id: 'outro-evento' },
      { user_id: null },
      { email_cliente: 'outra-conta@example.com' },
    ]) {
      const response = await callIngest({ action: 'resolve_intake', event: { ...event, ...override } });
      assert.equal(response.status, 200);
      const { context } = await response.json();
      assert.equal(context.acao_chamado, 'revisao');
      assert.equal(context.ticket_id, null);
      assert.equal(context.ticket_number, null);
      assert.equal(context.notion_page_id, null);
    }
    const invalidVersion = await callIngest({ action: 'resolve_intake', event: { ...event, versao: 2 } });
    assert.equal(invalidVersion.status, 400);
  });

  it('reserva um único alerta no Slack por chamado e devolve null nas reentregas', async () => {
    const event = seedForm(ownerId);
    profiles.push({ id: ownerId, email, role: 'customer', is_test: false, test_ends_at: null });
    process.env.SUPPORT_SLACK_CHANNEL_ID = 'C0TESTE123';
    try {
      const results = await Promise.all([
        callIngest({ action: 'resolve_intake', event }),
        callIngest({ action: 'resolve_intake', event }),
      ]);
      const claims = [];
      for (const response of results) {
        assert.equal(response.status, 200);
        claims.push((await response.json()).slack_claim);
      }
      const granted = claims.filter(Boolean);
      assert.equal(granted.length, 1);
      assert.deepEqual(granted[0], {
        effect_key: `slack:ticket_created:${event.ticket_id}`,
        channel_id: 'C0TESTE123',
        thread_ts: null,
      });
      assert.equal(ledger.length, 1);
      assert.equal(ledger[0].effect_type, 'slack_alert');

      ledger[0].status = 'sent';
      const again = await callIngest({ action: 'resolve_intake', event });
      assert.equal((await again.json()).slack_claim, null);

      ledger[0].status = 'failed';
      const retry = await callIngest({ action: 'resolve_intake', event });
      assert.equal((await retry.json()).slack_claim?.effect_key, `slack:ticket_created:${event.ticket_id}`);
    } finally {
      delete process.env.SUPPORT_SLACK_CHANNEL_ID;
    }
  });

  it('não reserva alerta sem canal aprovado, em revisão ou com cadastro indisponível', async () => {
    const event = seedForm(null);
    process.env.SUPPORT_SLACK_CHANNEL_ID = 'canal-invalido';
    try {
      assert.equal((await (await callIngest({ action: 'resolve_intake', event })).json()).slack_claim, null);
      process.env.SUPPORT_SLACK_CHANNEL_ID = 'C0TESTE123';
      const review = await callIngest({ action: 'resolve_intake', event: { ...event, ticket_number: 'TKT-0099' } });
      assert.equal((await review.json()).slack_claim, null);
      accountReadFails = true;
      const unknown = await callIngest({ action: 'resolve_intake', event });
      assert.equal(unknown.status, 503);
      assert.equal((await unknown.json()).slack_claim, null);
      assert.equal(ledger.length, 0);
    } finally {
      delete process.env.SUPPORT_SLACK_CHANNEL_ID;
    }
  });

  it('detalha acesso pago, vencido, de teste, interno e falhas de assinatura', async () => {
    const event = seedForm(ownerId);
    const profile = { id: ownerId, email, role: 'customer', is_test: false, test_ends_at: null };
    profiles.push(profile);
    const cases = [
      { detail: 'Conta sem compra', situation: 'inativo', until: null },
      { detail: 'Pagou - acesso vencido', situation: 'inativo', until: '2020-01-31T00:00:00Z',
        subscription: { starts_at: '2020-01-01T00:00:00Z', ends_at: '2020-01-31T00:00:00Z' } },
      { detail: 'Acesso teste ativo', situation: 'ativo', until: '2099-01-31T00:00:00Z', isTest: true,
        subscription: { stripe_session_id: 'trial_sintetico', starts_at: '2099-01-01T00:00:00Z', ends_at: '2099-01-31T00:00:00Z' } },
      { detail: 'Interno ou teste', situation: 'ativo', until: null, role: 'admin' },
      { detail: 'Desconhecido', situation: 'desconhecido', until: null, lookupError: true },
    ];
    for (const scenario of cases) {
      Object.assign(profile, { is_test: scenario.isTest ?? false, role: scenario.role ?? 'customer' });
      subscriptions.length = 0;
      if (scenario.subscription) {
        subscriptions.push({ user_id: ownerId, product_type: 'nome_social', ...scenario.subscription });
      }
      subscriptionReadFails = scenario.lookupError ?? false;
      const response = await callIngest({ action: 'resolve_intake', event });
      assert.equal(response.status, scenario.lookupError ? 503 : 200);
      const { context } = await response.json();
      assert.equal(context.situacao_cadastro, scenario.situation);
      assert.equal(context.situacao_cadastro_detalhe, scenario.detail);
      assert.equal(context.acesso_ate, scenario.until);
    }
  });

  function gmailEvent(id: string, fields: Record<string, unknown> = {}) {
    return {
      versao: 1,
      origem: 'gmail',
      event_id: `gmail:studio-mlk:<${id}@example.com>`,
      rfc_message_id: `<${id}@example.com>`,
      gmail_message_id: id,
      gmail_thread_id: 'gmail-thread-teste',
      caixa_suporte: 'suporte@nomemagnetico.com.br',
      email_cliente: email,
      assunto: 'Chamado de teste',
      mensagem: 'Mensagem sintética',
      ...fields,
    };
  }

  async function resolveGmail(event: ReturnType<typeof gmailEvent>) {
    const response = await callIngest({ action: 'resolve_intake', event });
    assert.equal(response.status, 200);
    return (await response.json()).context;
  }

  it('reentrega Gmail novo em paralelo, continua no mesmo TKT e cria sucessor após encerramento', async () => {
    profiles.push({ id: ownerId, email, role: 'customer', is_test: false });
    const start = gmailEvent('abertura');
    const results = await Promise.all([resolveGmail(start), resolveGmail(start)]);
    const [opened] = results;
    assert.deepEqual(results[0], results[1]);
    assert.equal(opened.acao_chamado, 'abertura');
    assert.equal(opened.situacao_cadastro_detalhe, 'Conta sem compra');
    assert.equal(opened.vinculo_conta, 'pendente');
    assert.equal(tickets.length, 1);
    assert.equal(messages.length, 1);
    assert.equal(tickets[0].user_id, null);

    tickets[0].status = 'in_progress';
    const continued = await resolveGmail(gmailEvent('resposta', { in_reply_to: start.rfc_message_id }));
    assert.equal(continued.acao_chamado, 'continuidade');
    assert.equal(continued.ticket_number, opened.ticket_number);

    tickets[0].status = 'resolved';
    const followup = gmailEvent('apos-encerramento', { in_reply_to: start.rfc_message_id });
    const successor = await resolveGmail(followup);
    assert.equal(successor.acao_chamado, 'abertura_apos_encerramento');
    assert.equal(successor.ticket_anterior, opened.ticket_number);
    assert.notEqual(successor.ticket_number, opened.ticket_number);
    assert.equal(tickets[0].status, 'resolved');
    assert.deepEqual(await resolveGmail(followup), successor);
    assert.equal(tickets.length, 2);
    assert.equal(messages.length, 3);

    const other = await resolveGmail(gmailEvent('outro-assunto', { gmail_thread_id: 'outra-conversa' }));
    assert.equal(other.acao_chamado, 'abertura');
    assert.notEqual(other.ticket_number, successor.ticket_number);
  });

  it('encaminha Gmail ambíguo para revisão e ignora cópias internas antes da RPC', async () => {
    await resolveGmail(gmailEvent('original'));
    const badSender = await resolveGmail(gmailEvent('outro-remetente', { email_cliente: 'terceiro@example.com' }));
    assert.equal(badSender.acao_chamado, 'revisao');
    assert.equal(badSender.ticket_id, null);
    assert.equal(badSender.motivo_revisao, 'unexpected_sender');
    const badMailbox = await resolveGmail(gmailEvent('caixa-errada', { caixa_suporte: 'caixa@example.com' }));
    assert.equal(badMailbox.acao_chamado, 'revisao');

    for (const fields of [{ email_cliente: 'contato@nomemagnetico.com.br' }, { assunto: '[Contato NM] Web' }]) {
      const ignored = await resolveGmail(gmailEvent('copia-interna', fields));
      assert.equal(ignored.acao_chamado, 'ignorado');
      assert.equal(ignored.ticket_number, null);
    }
    const invalid = await callIngest({ action: 'resolve_intake', event: gmailEvent('invalido', { event_id: 'inventado' }) });
    assert.equal(invalid.status, 400);
    assert.equal(tickets.length, 1);
    assert.equal(messages.length, 1);
  });
});
