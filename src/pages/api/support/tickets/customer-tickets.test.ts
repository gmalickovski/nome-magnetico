import assert from 'node:assert/strict';
import { beforeEach, describe, it, mock } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';

interface TicketRow {
  id: string;
  user_id: string | null;
  ticket_number: string | null;
  subject: string;
  status: string;
  contact_email: string | null;
  reopened_at: string | null;
  reopen_count: number;
  resolved_at: string | null;
  notion_page_id: string | null;
  slack_thread_ts: string | null;
  slack_channel_id: string | null;
  gmail_thread_id: string | null;
  created_at: string;
  updated_at: string;
  last_message_at: string;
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
  client_request_id: string | null;
  content: string;
  created_at: string;
}

interface OutboxRow {
  id: string;
  event_id: string;
  event_type: string;
  ticket_id: string;
  message_id: string | null;
  payload: Record<string, unknown>;
  status: string;
  attempts: number;
  max_attempts: number;
  next_retry_at: string;
  last_error: string | null;
  sent_at: string | null;
}

const ownerId = '11111111-1111-4111-8111-111111111111';
const otherUserId = '22222222-2222-4222-8222-222222222222';
const ownedTicketId = '33333333-3333-4333-8333-333333333333';
const otherTicketId = '44444444-4444-4444-8444-444444444444';
const anonTicketId = '55555555-5555-4555-8555-555555555555';
const unknownTicketId = '66666666-6666-4666-8666-666666666666';

const tickets: TicketRow[] = [];
const messages: MessageRow[] = [];
const outbox: OutboxRow[] = [];
let seq = 1;
let failMessageInsert = false;
let failTicketUpdate = false;
let failOutboxInsert = false;
let rpcHandler: ((fn: string, params: Record<string, unknown>) => Promise<unknown>) | null = null;

function seedData() {
  tickets.length = 0;
  messages.length = 0;
  outbox.length = 0;
  seq = 1;

  tickets.push(
    {
      id: ownedTicketId,
      user_id: ownerId,
      ticket_number: 'TKT-0101',
      subject: 'Dúvida sobre assinatura',
      status: 'open',
      contact_email: 'cliente@example.com',
      reopened_at: null,
      reopen_count: 0,
      resolved_at: null,
      notion_page_id: 'notion-101',
      slack_thread_ts: '1700000000.0001',
      slack_channel_id: 'C0CBVMKAYQ2',
      gmail_thread_id: 'th-101',
      created_at: '2026-11-30T10:00:00.000Z',
      updated_at: '2026-11-30T12:00:00.000Z',
      last_message_at: '2026-11-30T12:00:00.000Z',
    },
    {
      id: otherTicketId,
      user_id: otherUserId,
      ticket_number: 'TKT-0102',
      subject: 'Chamado de outro cliente',
      status: 'open',
      contact_email: 'outro@example.com',
      reopened_at: null,
      reopen_count: 0,
      resolved_at: null,
      notion_page_id: null,
      slack_thread_ts: null,
      slack_channel_id: null,
      gmail_thread_id: null,
      created_at: '2026-11-30T10:00:00.000Z',
      updated_at: '2026-11-30T10:00:00.000Z',
      last_message_at: '2026-11-30T10:00:00.000Z',
    },
    {
      id: anonTicketId,
      user_id: null,
      ticket_number: 'TKT-0103',
      subject: 'Chamado anônimo com mesmo e-mail',
      status: 'open',
      contact_email: 'cliente@example.com',
      reopened_at: null,
      reopen_count: 0,
      resolved_at: null,
      notion_page_id: null,
      slack_thread_ts: null,
      slack_channel_id: null,
      gmail_thread_id: null,
      created_at: '2026-11-30T10:00:00.000Z',
      updated_at: '2026-11-30T10:00:00.000Z',
      last_message_at: '2026-11-30T10:00:00.000Z',
    },
  );

  messages.push(
    {
      id: 'aaaa0000-0000-4000-8000-000000000001',
      ticket_id: ownedTicketId,
      author_id: ownerId,
      is_admin: false,
      visibility: 'public',
      channel: 'form',
      sender_type: 'customer',
      delivery_status: 'sent',
      client_request_id: null,
      content: 'Primeira mensagem com <script>alert(1)</script>',
      created_at: '2026-11-30T10:00:00.000Z',
    },
    {
      id: 'aaaa0000-0000-4000-8000-000000000002',
      ticket_id: ownedTicketId,
      author_id: null,
      is_admin: true,
      visibility: 'internal',
      channel: 'system',
      sender_type: 'team',
      delivery_status: 'sent',
      client_request_id: null,
      content: 'NOTA INTERNA SECRETA DE TRIAGEM',
      created_at: '2026-11-30T11:00:00.000Z',
    },
    {
      id: 'aaaa0000-0000-4000-8000-000000000003',
      ticket_id: ownedTicketId,
      author_id: null,
      is_admin: true,
      visibility: 'public',
      channel: 'email',
      sender_type: 'team',
      delivery_status: 'sent',
      client_request_id: null,
      content: 'Resposta pública da equipe via e-mail.',
      created_at: '2026-11-30T12:00:00.000Z',
    },
    {
      id: 'bbbb0000-0000-4000-8000-000000000001',
      ticket_id: otherTicketId,
      author_id: otherUserId,
      is_admin: false,
      visibility: 'public',
      channel: 'form',
      sender_type: 'customer',
      delivery_status: 'sent',
      client_request_id: null,
      content: 'Mensagem privada de outro cliente',
      created_at: '2026-11-30T12:00:00.000Z',
    },
  );
}

function createMockFrom() {
  return (table: string) => {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    const orders: Array<{ col: string; ascending: boolean }> = [];
    let limitCount: number | null = null;
    let isHead = false;
    let pendingInsert: Record<string, unknown> | null = null;
    let pendingUpdate: Record<string, unknown> | null = null;

    const getStore = (): Array<Record<string, unknown>> => {
      if (table === 'support_tickets') return tickets as unknown as Array<Record<string, unknown>>;
      if (table === 'support_messages') return messages as unknown as Array<Record<string, unknown>>;
      if (table === 'support_outbox_events') return outbox as unknown as Array<Record<string, unknown>>;
      return [];
    };

    const normTs = (val: unknown) => String(val ?? '').replace(/\+00:00$/, 'Z');
    const queryRows = () => {
      let result = getStore().filter((row) => filters.every((fn) => fn(row)));
      if (orders.length > 0) {
        result = [...result].sort((a, b) => {
          for (const ord of orders) {
            const av = ord.col === 'created_at' ? normTs(a[ord.col]) : String(a[ord.col] ?? '');
            const bv = ord.col === 'created_at' ? normTs(b[ord.col]) : String(b[ord.col] ?? '');
            if (av !== bv) {
              return ord.ascending ? av.localeCompare(bv) : bv.localeCompare(av);
            }
          }
          return 0;
        });
      }
      if (limitCount !== null) {
        result = result.slice(0, limitCount);
      }
      return result;
    };

    const doInsert = () => {
      if (table === 'public_analysis_rate_limits') {
        return { error: null };
      }
      if (table === 'support_messages') {
        if (failMessageInsert) return { data: null, error: { code: 'XX000', message: 'msg_fail' } };
        const dup = messages.find(
          (m) =>
            pendingInsert!.client_request_id &&
            m.ticket_id === pendingInsert!.ticket_id &&
            m.client_request_id === pendingInsert!.client_request_id,
        );
        if (dup) return { data: null, error: { code: '23505' } };
        seq += 1;
        const created: MessageRow = {
          id: `cccc0000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
          ticket_id: String(pendingInsert!.ticket_id),
          author_id: (pendingInsert!.author_id as string) ?? null,
          is_admin: Boolean(pendingInsert!.is_admin),
          visibility: String(pendingInsert!.visibility ?? 'public'),
          channel: String(pendingInsert!.channel ?? 'panel'),
          sender_type: String(pendingInsert!.sender_type ?? 'customer'),
          delivery_status: String(pendingInsert!.delivery_status ?? 'sent'),
          client_request_id: (pendingInsert!.client_request_id as string) ?? null,
          content: String(pendingInsert!.content),
          created_at: String(pendingInsert!.created_at ?? new Date().toISOString()),
        };
        messages.push(created);
        return { data: created, error: null };
      }
      if (table === 'support_outbox_events') {
        if (failOutboxInsert) return { data: null, error: { code: 'XX000', message: 'outbox_fail' } };
        const dup = outbox.find((o) => o.event_id === pendingInsert!.event_id);
        if (dup) return { data: null, error: { code: '23505' } };
        seq += 1;
        const created: OutboxRow = {
          id: `outbox-${seq}`,
          event_id: String(pendingInsert!.event_id),
          event_type: String(pendingInsert!.event_type),
          ticket_id: String(pendingInsert!.ticket_id),
          message_id: (pendingInsert!.message_id as string) ?? null,
          payload: (pendingInsert!.payload as Record<string, unknown>) ?? {},
          status: String(pendingInsert!.status ?? 'pending'),
          attempts: Number(pendingInsert!.attempts ?? 0),
          max_attempts: Number(pendingInsert!.max_attempts ?? 5),
          next_retry_at: String(pendingInsert!.next_retry_at ?? new Date().toISOString()),
          last_error: null,
          sent_at: null,
        };
        outbox.push(created);
        return { data: created, error: null };
      }
      return { data: null, error: null };
    };

    const builder = {
      select(_cols?: string, opts?: { count?: string; head?: boolean }) {
        if (opts?.head) isHead = true;
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((row) => row[col] === val);
        return builder;
      },
      gte() {
        return builder;
      },
      or(expr: string) {
        // Suporta expressão `created_at.lt.<iso>,and(created_at.eq.<iso>,id.lt.<uuid>)`
        const m = expr.match(
          /^created_at\.lt\.([^,]+),and\(created_at\.eq\.([^,]+),id\.lt\.([^)]+)\)$/,
        );
        if (m) {
          const [, ltDate, eqDate, ltId] = m;
          filters.push((row) => {
            const c = normTs(row.created_at);
            const id = String(row.id ?? '');
            return c < ltDate || (c === eqDate && id < ltId);
          });
        }
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orders.push({ col, ascending: opts?.ascending ?? true });
        return builder;
      },
      limit(n: number) {
        limitCount = n;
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
      maybeSingle() {
        const list = queryRows();
        return Promise.resolve({ data: list[0] ?? null, error: null });
      },
      single() {
        if (pendingInsert) return Promise.resolve(doInsert());
        const list = queryRows();
        return Promise.resolve({ data: list[0] ?? null, error: null });
      },
      then(onFulfilled: (v: unknown) => unknown, onRejected?: (r: unknown) => unknown) {
        if (isHead) {
          return Promise.resolve({ count: 0, error: null }).then(onFulfilled, onRejected);
        }
        if (pendingInsert) {
          return Promise.resolve(doInsert()).then(onFulfilled, onRejected);
        }
        if (pendingUpdate) {
          if (table === 'support_tickets' && failTicketUpdate) {
            return Promise.resolve({ error: { code: 'XX000', message: 'ticket_update_fail' } }).then(onFulfilled, onRejected);
          }
          const list = queryRows();
          for (const row of list) Object.assign(row, pendingUpdate);
          return Promise.resolve({ error: null }).then(onFulfilled, onRejected);
        }
        return Promise.resolve({ data: queryRows(), error: null }).then(onFulfilled, onRejected);
      },
    };
    return builder;
  };
}

const mockDb = {
  from: createMockFrom(),
  get rpc() {
    return rpcHandler ?? undefined;
  },
} as unknown as SupabaseClient;

mock.module('../../../../backend/db/supabase', {
  namedExports: { supabase: mockDb },
});

const { GET } = await import('./[id].ts');
const { POST } = await import('./[id]/reply.ts');

async function callGet(ticketId: string, userId: string | null, cursor?: string) {
  const url = new URL(`https://app.nomemagnetico.com.br/api/support/tickets/${ticketId}`);
  if (cursor) url.searchParams.set('cursor', cursor);
  return GET({
    params: { id: ticketId },
    url,
    request: new Request(url),
    locals: { user: userId ? { id: userId } : null },
  } as unknown as Parameters<typeof GET>[0]);
}

async function callReply(
  ticketId: string,
  userId: string | null,
  body: unknown,
  origin = 'https://app.nomemagnetico.com.br',
) {
  const url = `https://app.nomemagnetico.com.br/api/support/tickets/${ticketId}/reply`;
  return POST({
    params: { id: ticketId },
    request: new Request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        origin,
      },
      body: JSON.stringify(body),
    }),
    locals: { user: userId ? { id: userId } : null },
    clientAddress: '203.0.113.50',
  } as unknown as Parameters<typeof POST>[0]);
}

describe('Área do cliente — detalhe e resposta de chamados (DEV-366)', { concurrency: false }, () => {
  beforeEach(() => {
    seedData();
    failMessageInsert = false;
    failTicketUpdate = false;
    failOutboxInsert = false;
    rpcHandler = null;
    delete process.env.SUPPORT_PANEL_REPLY_DISABLED;
    delete process.env.N8N_WEBHOOK_SUPPORT;
  });

  it('retorna histórico cronológico público para o dono, excluindo notas internas e preservando XSS como texto', async () => {
    const res = await callGet(ownedTicketId, ownerId);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'private, no-store');
    const { ticket } = await res.json();

    assert.equal(ticket.ticket_number, 'TKT-0101');
    assert.equal(ticket.messages.length, 2);
    assert.equal(ticket.messages[0].sender_type, 'customer');
    assert.equal(ticket.messages[0].content, 'Primeira mensagem com <script>alert(1)</script>');
    assert.equal(ticket.messages[1].sender_type, 'team');
    assert.equal(ticket.messages[1].channel, 'email');
    assert.equal(
      ticket.messages.some((m: { content: string }) => m.content.includes('NOTA INTERNA')),
      false,
    );
  });

  it('mantém paginação keyset estável mesmo com timestamps idênticos e sem duplicatas', async () => {
    const sameTs = '2026-11-30T09:00:00.000Z';
    for (let i = 1; i <= 35; i += 1) {
      messages.push({
        id: `dddd0000-0000-4000-8000-${String(i).padStart(12, '0')}`,
        ticket_id: ownedTicketId,
        author_id: ownerId,
        is_admin: false,
        visibility: 'public',
        channel: 'panel',
        sender_type: 'customer',
        delivery_status: 'sent',
        client_request_id: null,
        content: `Msg empilhada ${i}`,
        created_at: sameTs,
      });
    }

    const page1Res = await callGet(ownedTicketId, ownerId);
    const page1 = (await page1Res.json()).ticket;
    assert.equal(page1.messages.length, 30);
    assert.equal(page1.hasOlderMessages, true);
    assert.ok(page1.nextCursor);

    const page2Res = await callGet(ownedTicketId, ownerId, page1.nextCursor);
    const page2 = (await page2Res.json()).ticket;
    assert.equal(page2.messages.length, 7);
    assert.equal(page2.hasOlderMessages, false);

    const allIds = [...page2.messages, ...page1.messages].map((m: { id: string }) => m.id);
    assert.equal(new Set(allIds).size, 37);
  });

  it('bloqueia visitante, outro usuário, id inexistente e chamado anônimo sem vazar existência', async () => {
    assert.equal((await callGet(ownedTicketId, null)).status, 401);
    assert.equal((await callGet(otherTicketId, ownerId)).status, 404);
    assert.equal((await callGet(anonTicketId, ownerId)).status, 404);
    assert.equal((await callGet(unknownTicketId, ownerId)).status, 404);
    assert.equal((await callGet('nao-e-uuid', ownerId)).status, 400);

    const reqId = '99999999-9999-4999-8999-999999999999';
    assert.equal((await callReply(ownedTicketId, null, { content: 'oi', clientRequestId: reqId })).status, 401);
    assert.equal((await callReply(otherTicketId, ownerId, { content: 'oi teste', clientRequestId: reqId })).status, 404);
    assert.equal((await callReply(anonTicketId, ownerId, { content: 'oi teste', clientRequestId: reqId })).status, 404);
    assert.equal((await callReply(ownedTicketId, ownerId, { content: 'oi teste', clientRequestId: reqId }, 'https://evil.example')).status, 403);
  });

  it('grava resposta pelo painel com idempotência e reabre chamado fechado sem nova confirmação de abertura', async () => {
    tickets[0].status = 'closed';
    const reqId = '77777777-7777-4777-8777-777777777777';

    const [r1, r2] = await Promise.all([
      callReply(ownedTicketId, ownerId, {
        content: 'Preciso reabrir para confirmar um detalhe.',
        clientRequestId: reqId,
      }),
      callReply(ownedTicketId, ownerId, {
        content: 'Preciso reabrir para confirmar um detalhe.',
        clientRequestId: reqId,
      }),
    ]);

    assert.ok(r1.ok && r2.ok);
    const panelMsgs = messages.filter((m) => m.client_request_id === reqId);
    assert.equal(panelMsgs.length, 1);
    assert.equal(panelMsgs[0].channel, 'panel');
    assert.equal(tickets[0].status, 'open');
    assert.equal(tickets[0].reopen_count, 1);

    assert.equal(outbox.length, 1);
    assert.equal(outbox[0].event_type, 'support.ticket_reopened');
    assert.equal((outbox[0].payload.data as Record<string, unknown>).sendOpenConfirmation, false);
  });

  it('respeita kill-switch SUPPORT_PANEL_REPLY_DISABLED preservando leitura do histórico', async () => {
    process.env.SUPPORT_PANEL_REPLY_DISABLED = 'true';
    const getRes = await callGet(ownedTicketId, ownerId);
    assert.equal(getRes.status, 200);
    assert.equal((await getRes.json()).ticket.replyEnabled, false);

    const postRes = await callReply(ownedTicketId, ownerId, {
      content: 'Tentativa durante pausa do painel.',
      clientRequestId: '88888888-8888-4888-8888-888888888888',
    });
    assert.equal(postRes.status, 503);
  });

  it('Ponto 7: repara reabertura e outbox em retentativas após falhas parciais sem duplicar mensagem nem reabertura', async () => {
    tickets[0].status = 'closed';
    const reqId = '12121212-1212-4121-8121-121212121212';

    // Falha 1: erro ao gravar mensagem
    failMessageInsert = true;
    const f1 = await callReply(ownedTicketId, ownerId, { content: 'Retorno teste', clientRequestId: reqId });
    assert.equal(f1.status, 500);
    assert.equal(messages.filter((m) => m.client_request_id === reqId).length, 0);
    assert.equal(tickets[0].status, 'closed');

    // Falha 2: grava mensagem, mas falha ao atualizar/reabrir ticket
    failMessageInsert = false;
    failTicketUpdate = true;
    const f2 = await callReply(ownedTicketId, ownerId, { content: 'Retorno teste', clientRequestId: reqId });
    assert.equal(f2.status, 500);
    assert.equal(messages.filter((m) => m.client_request_id === reqId).length, 1);
    assert.equal(tickets[0].status, 'closed');
    assert.equal(outbox.length, 0);

    // Falha 3: retentativa reabre o ticket, mas falha ao gravar outbox
    failTicketUpdate = false;
    failOutboxInsert = true;
    const f3 = await callReply(ownedTicketId, ownerId, { content: 'Retorno teste', clientRequestId: reqId });
    assert.equal(f3.status, 500);
    assert.equal(messages.filter((m) => m.client_request_id === reqId).length, 1);
    assert.equal(tickets[0].status, 'open');
    assert.equal(tickets[0].reopen_count, 1);
    assert.equal(outbox.length, 0);

    // Recuperação: retentativa repara a outbox mantendo 1 mensagem e reopen_count=1
    failOutboxInsert = false;
    const okRes = await callReply(ownedTicketId, ownerId, { content: 'Retorno teste', clientRequestId: reqId });
    assert.equal(okRes.status, 200);
    assert.equal(messages.filter((m) => m.client_request_id === reqId).length, 1);
    assert.equal(tickets[0].status, 'open');
    assert.equal(tickets[0].reopen_count, 1);
    assert.equal(outbox.length, 1);
    assert.equal(outbox[0].event_type, 'support.ticket_reopened');

    // Testa também caminho RPC atômico
    let rpcCalled = 0;
    rpcHandler = async (fn, params) => {
      rpcCalled += 1;
      assert.equal(fn, 'reply_customer_support_ticket_atomic');
      return {
        data: [{
          found: true,
          duplicate: false,
          reopened: false,
          ticket_status: 'open',
          previous_status: 'open',
          message_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
          sender_type: 'customer',
          channel: 'panel',
          content: params.p_content,
          created_at: '2026-12-01T15:00:00.123456Z',
          event_id: 'customer_reply:rpc:1',
          outbox_row_id: 'outbox-rpc-1',
        }],
        error: null,
      };
    };
    const rpcRes = await callReply(ownedTicketId, ownerId, {
      content: 'Via RPC atômica',
      clientRequestId: '34343434-3434-4343-8343-343434343434',
    });
    assert.equal(rpcRes.status, 201);
    assert.equal(rpcCalled, 1);
  });

  it('Ponto 8: preserva microssegundos no cursor entre mensagens no mesmo milissegundo sem pular nem duplicar', async () => {
    messages.length = 0;
    // 32 mensagens no mesmo milissegundo `2026-11-30T09:00:00.123xxxZ` (incluindo +00:00 e empate de microssegundo)
    for (let i = 1; i <= 32; i += 1) {
      const micro = String(i <= 28 ? 123000 + i * 10 : 123456).padStart(6, '0');
      const tz = i % 2 === 0 ? '+00:00' : 'Z';
      messages.push({
        id: `ffff0000-0000-4000-8000-${String(i).padStart(12, '0')}`,
        ticket_id: ownedTicketId,
        author_id: ownerId,
        is_admin: false,
        visibility: 'public',
        channel: 'panel',
        sender_type: 'customer',
        delivery_status: 'sent',
        client_request_id: null,
        content: `Micro ${i}`,
        created_at: `2026-11-30T09:00:00.${micro}${tz}`,
      });
    }

    const p1Res = await callGet(ownedTicketId, ownerId);
    assert.equal(p1Res.status, 200);
    const p1 = (await p1Res.json()).ticket;
    assert.equal(p1.messages.length, 30);
    assert.equal(p1.hasOlderMessages, true);
    // Verifica que os 6 dígitos de microssegundos foram preservados no nextCursor (não truncados para .123Z)
    assert.match(p1.nextCursor, /\.123\d{3}Z\|/);

    const p2Res = await callGet(ownedTicketId, ownerId, p1.nextCursor);
    assert.equal(p2Res.status, 200);
    const p2 = (await p2Res.json()).ticket;
    assert.equal(p2.messages.length, 2);
    assert.equal(p2.hasOlderMessages, false);

    const seenIds = [...p2.messages, ...p1.messages].map((m: { id: string }) => m.id);
    assert.equal(seenIds.length, 32);
    assert.equal(new Set(seenIds).size, 32);
  });
});
