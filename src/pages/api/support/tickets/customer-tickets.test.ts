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

const ownerId = '11111111-1111-4111-8111-111111111111';
const otherUserId = '22222222-2222-4222-8222-222222222222';
const ownedTicketId = '33333333-3333-4333-8333-333333333333';
const otherTicketId = '44444444-4444-4444-8444-444444444444';
const anonTicketId = '55555555-5555-4555-8555-555555555555';
const unknownTicketId = '66666666-6666-4666-8666-666666666666';

const tickets: TicketRow[] = [];
const messages: MessageRow[] = [];
function seedData() {
  tickets.length = 0;
  messages.length = 0;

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
    const getStore = (): Array<Record<string, unknown>> => {
      if (table === 'support_tickets') return tickets as unknown as Array<Record<string, unknown>>;
      if (table === 'support_messages') return messages as unknown as Array<Record<string, unknown>>;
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

    const builder = {
      select() {
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((row) => row[col] === val);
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
      maybeSingle() {
        const list = queryRows();
        return Promise.resolve({ data: list[0] ?? null, error: null });
      },
      then(onFulfilled: (v: unknown) => unknown, onRejected?: (r: unknown) => unknown) {
        return Promise.resolve({ data: queryRows(), error: null }).then(onFulfilled, onRejected);
      },
    };
    return builder;
  };
}

const mockDb = {
  from: createMockFrom(),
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

describe('Área do cliente — histórico de chamados (DEV-367)', { concurrency: false }, () => {
  beforeEach(() => {
    seedData();
  });

  it('retorna histórico cronológico público para o dono, excluindo notas internas e preservando XSS como texto', async () => {
    const pendingReply = { ...messages[2], id: unknownTicketId, content: 'Envio sem confirmação.' };
    for (const status of ['pending', 'uncertain', 'failed']) {
      messages.push({ ...pendingReply, delivery_status: status });
    }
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

  });

  it('desabilita a rota de respostas para qualquer chamado e preserva leitura', async () => {
    const body = { content: 'Resposta via painel' };
    assert.equal((await callReply(ownedTicketId, null, body)).status, 401);
    for (const id of [ownedTicketId, otherTicketId, anonTicketId, unknownTicketId]) {
      const response = await callReply(id, ownerId, body);
      assert.equal(response.status, 410);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      assert.match((await response.json()).error, /e-mail/);
    }

    const get = await callGet(ownedTicketId, ownerId);
    assert.equal(get.status, 200);
    assert.equal((await get.json()).ticket.replyEnabled, false);
    assert.equal(messages.filter((message) => message.channel === 'panel').length, 0);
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
