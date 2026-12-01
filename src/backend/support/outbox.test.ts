import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  dispatchSupportEvent,
  enqueueAndDispatchSupportEvent,
  reconcileMissingOutboxEvents,
  replayPendingSupportEvents,
  type SupportOutboxRow,
} from './outbox';

function createMemoryOutboxDb(seed?: {
  tickets?: Array<Record<string, unknown>>;
  messages?: Array<Record<string, unknown>>;
}) {
  const rows: SupportOutboxRow[] = [];
  const tickets = seed?.tickets ?? [];
  const messages = seed?.messages ?? [];

  const from = (table: string) => {
    let filters: Record<string, unknown> = {};
    let inStatuses: string[] | null = null;
    let lteNextRetry: string | null = null;
    let limitNum = 100;
    let pendingInsert: Record<string, unknown> | null = null;
    let pendingUpdate: Record<string, unknown> | null = null;

    const getStore = (): Array<Record<string, unknown>> => {
      if (table === 'support_tickets') return tickets;
      if (table === 'support_messages') return messages;
      return rows as unknown as Array<Record<string, unknown>>;
    };

    const matchRows = () =>
      getStore().filter((r) => {
        for (const [k, v] of Object.entries(filters)) {
          if (r[k] !== v) return false;
        }
        if (inStatuses && !inStatuses.includes(String(r.status))) return false;
        if (lteNextRetry && String(r.next_retry_at) > lteNextRetry) return false;
        return true;
      });

    const builder = {
      select() {
        return builder;
      },
      eq(k: string, v: unknown) {
        filters[k] = v;
        return builder;
      },
      in(_k: string, values: string[]) {
        inStatuses = values;
        return builder;
      },
      lte(_k: string, val: string) {
        lteNextRetry = val;
        return builder;
      },
      order() {
        return builder;
      },
      limit(n: number) {
        limitNum = n;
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
        const list = matchRows();
        return Promise.resolve({ data: list[0] ?? null, error: null });
      },
      single() {
        if (pendingInsert) {
          const dup = rows.find((r) => r.event_id === pendingInsert!.event_id);
          if (dup) {
            return Promise.resolve({ data: null, error: { code: '23505', message: 'duplicate' } });
          }
          const created: SupportOutboxRow = {
            id: `outbox-${rows.length + 1}`,
            ...(pendingInsert as Omit<SupportOutboxRow, 'id' | 'last_error' | 'sent_at'>),
            last_error: null,
            sent_at: null,
          };
          rows.push(created);
          return Promise.resolve({ data: created, error: null });
        }
        const list = matchRows();
        return Promise.resolve({ data: list[0] ?? null, error: null });
      },
      then(onFulfilled: (v: unknown) => unknown, onRejected?: (r: unknown) => unknown) {
        if (pendingUpdate) {
          for (const r of matchRows()) {
            Object.assign(r, pendingUpdate);
          }
          return Promise.resolve({ error: null }).then(onFulfilled, onRejected);
        }
        const list = matchRows().slice(0, limitNum);
        return Promise.resolve({ data: list, error: null }).then(onFulfilled, onRejected);
      },
    };
    return builder;
  };

  return { db: { from } as unknown as SupabaseClient, rows };
}

describe('support outbox durável (DEV-365)', { concurrency: false }, () => {
  beforeEach(() => {
    process.env.N8N_WEBHOOK_SUPPORT = 'https://n8n.teste.local/webhook/nm-support-v2-teste';
    process.env.N8N_SUPPORT_WEBHOOK_SECRET = 'segredo-teste-123';
  });

  it('enfileira com idempotência por event_id e envia com X-Internal-Secret', async () => {
    const { db, rows } = createMemoryOutboxDb();
    const requests: Array<{ url: string; headers: HeadersInit | undefined; body: string }> = [];

    const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      requests.push({
        url: String(url),
        headers: init?.headers,
        body: String(init?.body ?? ''),
      });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    const first = await enqueueAndDispatchSupportEvent(
      {
        eventId: 'ticket_created:tkt-1',
        eventType: 'support.ticket_created',
        ticketId: 'tkt-1',
        messageId: 'msg-1',
        data: { subject: 'Teste' },
      },
      db,
      mockFetch,
    );

    assert.equal(first.delivery.status, 'sent');
    assert.equal(rows[0].status, 'sent');
    assert.equal(requests.length, 1);
    assert.equal((requests[0].headers as Record<string, string>)['X-Internal-Secret'], 'segredo-teste-123');

    // Segunda tentativa com mesmo eventId não reenvia
    const second = await enqueueAndDispatchSupportEvent(
      {
        eventId: 'ticket_created:tkt-1',
        eventType: 'support.ticket_created',
        ticketId: 'tkt-1',
        messageId: 'msg-1',
        data: { subject: 'Teste' },
      },
      db,
      mockFetch,
    );
    assert.equal(second.delivery.status, 'sent');
    assert.equal(requests.length, 1);
  });

  it('marca status failed quando webhook retorna 503 e permite replay após recuperação', async () => {
    const { db, rows } = createMemoryOutboxDb();
    let shouldFail = true;

    const mockFetch = (async () => {
      if (shouldFail) return new Response('unavailable', { status: 503 });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    const res = await enqueueAndDispatchSupportEvent(
      {
        eventId: 'ticket_created:tkt-2',
        eventType: 'support.ticket_created',
        ticketId: 'tkt-2',
        data: { subject: 'Falha temporária' },
      },
      db,
      mockFetch,
    );

    assert.equal(res.delivery.status, 'failed');
    assert.equal(rows[0].status, 'failed');
    assert.equal(rows[0].attempts, 1);

    // Simula chegada da janela de retry e recuperação do webhook
    rows[0].next_retry_at = new Date(Date.now() - 1000).toISOString();
    shouldFail = false;

    const replay = await replayPendingSupportEvents({}, db, mockFetch);
    assert.equal(replay.processed, 1);
    assert.equal(replay.sent, 1);
    assert.equal(rows[0].status, 'sent');
  });

  it('marca status uncertain em timeout após disparo e bloqueia replay cego sem includeUncertain', async () => {
    const { db, rows } = createMemoryOutboxDb();

    const timeoutFetch = (async () => {
      const err = new Error('The operation timed out');
      err.name = 'TimeoutError';
      throw err;
    }) as typeof fetch;

    const res = await enqueueAndDispatchSupportEvent(
      {
        eventId: 'ticket_created:tkt-3',
        eventType: 'support.ticket_created',
        ticketId: 'tkt-3',
        data: {},
      },
      db,
      timeoutFetch,
    );

    assert.equal(res.delivery.status, 'uncertain');
    assert.equal(rows[0].status, 'uncertain');

    let called = 0;
    const okFetch = (async () => {
      called += 1;
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    const blocked = await dispatchSupportEvent(rows[0], db, okFetch);
    assert.equal(blocked.status, 'uncertain');
    assert.equal(called, 0);

    const explicitReplay = await replayPendingSupportEvents(
      { eventId: 'ticket_created:tkt-3', includeUncertain: true },
      db,
      okFetch,
    );
    assert.equal(explicitReplay.sent, 1);
    assert.equal(called, 1);
  });

  it('reconcilia e entrega chamado/resposta que nunca chegou a ter linha na outbox', async () => {
    const { db, rows } = createMemoryOutboxDb({
      tickets: [
        {
          id: 'tkt-orphan-1',
          ticket_number: 'TKT-0500',
          subject: 'Falha parcial antes da outbox',
          source: 'form',
          status: 'open',
          contact_email: 'ana@example.com',
          contact_name: 'Ana',
          user_id: null,
          created_at: '2026-12-01T10:00:00.000Z',
        },
      ],
      messages: [
        {
          id: 'msg-orphan-1',
          ticket_id: 'tkt-orphan-1',
          channel: 'form',
          sender_type: 'customer',
          content: 'Mensagem inicial sem linha na outbox',
          created_at: '2026-12-01T10:00:00.000Z',
        },
        {
          id: 'msg-orphan-panel-2',
          ticket_id: 'tkt-orphan-1',
          channel: 'panel',
          sender_type: 'customer',
          content: 'Resposta pelo painel sem linha na outbox',
          created_at: '2026-12-01T10:05:00.000Z',
        },
      ],
    });

    assert.equal(rows.length, 0);
    const rec = await reconcileMissingOutboxEvents(db);
    assert.equal(rec.reconciledCount, 2);
    assert.deepEqual(rec.reconciledEventIds, [
      'ticket_created:tkt-orphan-1',
      'customer_reply:tkt-orphan-1:msg-orphan-panel-2',
    ]);

    const okFetch = (async () => new Response('{}', { status: 200 })) as typeof fetch;
    const replay = await replayPendingSupportEvents({}, db, okFetch);
    assert.equal(replay.processed, 2);
    assert.equal(replay.sent, 2);
  });
});
