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
  enableRpc?: boolean;
}) {
  const rows: SupportOutboxRow[] = [];
  const tickets = seed?.tickets ?? [];
  const messages = seed?.messages ?? [];

  const from = (table: string) => {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    let limitNum = 100;
    let pendingInsert: Record<string, unknown> | null = null;
    let pendingUpdate: Record<string, unknown> | null = null;

    const getStore = (): Array<Record<string, unknown>> => {
      if (table === 'support_tickets') return tickets;
      if (table === 'support_messages') return messages;
      return rows as unknown as Array<Record<string, unknown>>;
    };

    const matchRows = () =>
      getStore().filter((r) => filters.every((fn) => fn(r)));

    const builder = {
      select() {
        return builder;
      },
      eq(k: string, v: unknown) {
        filters.push((r) => r[k] === v);
        return builder;
      },
      in(k: string, values: string[]) {
        filters.push((r) => values.includes(String(r[k])));
        return builder;
      },
      lte(k: string, val: string) {
        filters.push((r) => Boolean(r[k]) && String(r[k]) <= val);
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
        if (pendingUpdate) {
          const list = matchRows();
          if (list[0]) {
            Object.assign(list[0], pendingUpdate);
            return Promise.resolve({ data: { ...list[0] }, error: null });
          }
          return Promise.resolve({ data: null, error: null });
        }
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
            locked_at: null,
            locked_by: null,
            lease_expires_at: null,
          };
          rows.push(created);
          return Promise.resolve({ data: created, error: null });
        }
        const list = matchRows();
        return Promise.resolve({ data: list[0] ?? null, error: null });
      },
      then(onFulfilled: (v: unknown) => unknown, onRejected?: (r: unknown) => unknown) {
        if (pendingUpdate) {
          const list = matchRows();
          for (const r of list) {
            Object.assign(r, pendingUpdate);
          }
          return Promise.resolve({ data: list, error: null }).then(onFulfilled, onRejected);
        }
        const list = matchRows().slice(0, limitNum);
        return Promise.resolve({ data: list, error: null }).then(onFulfilled, onRejected);
      },
    };
    return builder;
  };

  const rpc = async (fn: string, params: Record<string, unknown>) => {
    if (fn !== 'claim_support_outbox_events_atomic') {
      return { data: null, error: { code: '42883', message: 'unknown_fn' } };
    }
    const nowIso = new Date().toISOString();
    const limit = Number(params.p_limit ?? 25);
    const eventId = params.p_event_id ? String(params.p_event_id) : null;
    const includeUncertain = Boolean(params.p_include_uncertain);
    const workerId = String(params.p_worker_id ?? 'outbox-replay');
    const leaseSeconds = Number(params.p_lease_seconds ?? 120);
    const leaseIso = new Date(Date.now() + leaseSeconds * 1000).toISOString();

    const eligible = rows.filter((row) => {
      if (eventId && row.event_id !== eventId) return false;
      const expiredProcessing =
        row.status === 'processing' &&
        (!row.lease_expires_at || row.lease_expires_at <= nowIso);
      if (eventId) {
        return (
          row.status === 'pending' ||
          row.status === 'failed' ||
          (includeUncertain && row.status === 'uncertain') ||
          expiredProcessing
        );
      }
      return (
        ((row.status === 'pending' || row.status === 'failed') &&
          row.next_retry_at <= nowIso) ||
        expiredProcessing
      );
    });

    const picked = eligible.slice(0, eventId ? 1 : limit);
    for (const row of picked) {
      row.status = 'processing';
      row.locked_at = nowIso;
      row.locked_by = workerId;
      row.lease_expires_at = leaseIso;
    }
    return { data: picked.map((r) => ({ ...r })), error: null };
  };

  return {
    db: (seed?.enableRpc ? { from, rpc } : { from }) as unknown as SupabaseClient,
    rows,
  };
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

  it('impede que duas execuções concorrentes de replay processem o mesmo evento pendente (fallback e RPC)', async () => {
    for (const enableRpc of [false, true]) {
      const { db, rows } = createMemoryOutboxDb({ enableRpc });
      rows.push({
        id: 'outbox-race-1',
        event_id: 'ticket_created:race-1',
        event_version: 1,
        event_type: 'support.ticket_created',
        ticket_id: 'tkt-race-1',
        message_id: 'msg-race-1',
        payload: {
          eventVersion: 1,
          eventId: 'ticket_created:race-1',
          eventType: 'support.ticket_created',
          ticketId: 'tkt-race-1',
          messageId: 'msg-race-1',
          occurredAt: '2026-12-01T10:00:00.000Z',
          data: {},
        },
        status: 'pending',
        attempts: 0,
        max_attempts: 5,
        next_retry_at: new Date(Date.now() - 5000).toISOString(),
        last_error: null,
        sent_at: null,
      });

      let fetchCalls = 0;
      const slowFetch = (async () => {
        fetchCalls += 1;
        await new Promise((r) => setTimeout(r, 25));
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }) as typeof fetch;

      const [r1, r2] = await Promise.all([
        replayPendingSupportEvents({ workerId: 'worker-a', skipReconcile: true }, db, slowFetch),
        replayPendingSupportEvents({ workerId: 'worker-b', skipReconcile: true }, db, slowFetch),
      ]);

      assert.equal(fetchCalls, 1);
      assert.equal(r1.sent + r2.sent, 1);
      assert.equal(r1.processed + r2.processed, 1);
      assert.equal(rows[0].status, 'sent');
      assert.equal(rows[0].locked_by, null);
      assert.equal(rows[0].lease_expires_at, null);
    }
  });

  it('impede duplicação entre dispatch direto concorrente e replay e recupera lease expirado', async () => {
    const { db, rows } = createMemoryOutboxDb({ enableRpc: true });
    rows.push({
      id: 'outbox-race-2',
      event_id: 'ticket_created:race-2',
      event_version: 1,
      event_type: 'support.ticket_created',
      ticket_id: 'tkt-race-2',
      message_id: 'msg-race-2',
      payload: {
        eventVersion: 1,
        eventId: 'ticket_created:race-2',
        eventType: 'support.ticket_created',
        ticketId: 'tkt-race-2',
        messageId: 'msg-race-2',
        occurredAt: '2026-12-01T10:00:00.000Z',
        data: {},
      },
      status: 'pending',
      attempts: 0,
      max_attempts: 5,
      next_retry_at: new Date(Date.now() - 5000).toISOString(),
      last_error: null,
      sent_at: null,
    });

    let fetchCalls = 0;
    const slowFetch = (async () => {
      fetchCalls += 1;
      await new Promise((r) => setTimeout(r, 25));
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    const [directRes, replayRes] = await Promise.all([
      dispatchSupportEvent(rows[0], db, slowFetch, { workerId: 'direct-1' }),
      replayPendingSupportEvents({ workerId: 'replay-1', skipReconcile: true }, db, slowFetch),
    ]);

    assert.equal(fetchCalls, 1);
    assert.equal(rows[0].status, 'sent');
    assert.ok(directRes.status === 'sent' || replayRes.sent === 1);

    // Simula evento preso em processing com lease ativo -> NÃO dispara
    rows.push({
      id: 'outbox-lease-1',
      event_id: 'ticket_created:lease-1',
      event_version: 1,
      event_type: 'support.ticket_created',
      ticket_id: 'tkt-lease-1',
      message_id: 'msg-lease-1',
      payload: {
        eventVersion: 1,
        eventId: 'ticket_created:lease-1',
        eventType: 'support.ticket_created',
        ticketId: 'tkt-lease-1',
        messageId: 'msg-lease-1',
        occurredAt: '2026-12-01T10:00:00.000Z',
        data: {},
      },
      status: 'processing',
      attempts: 0,
      max_attempts: 5,
      next_retry_at: new Date(Date.now() - 5000).toISOString(),
      locked_at: new Date().toISOString(),
      locked_by: 'crashed-worker',
      lease_expires_at: new Date(Date.now() + 60_000).toISOString(),
      last_error: null,
      sent_at: null,
    });

    const activeSkip = await replayPendingSupportEvents({ skipReconcile: true }, db, slowFetch);
    assert.equal(activeSkip.processed, 0);
    assert.equal(fetchCalls, 1);

    // Expira o lease -> replay retoma e entrega
    rows[1].lease_expires_at = new Date(Date.now() - 5000).toISOString();
    const recovered = await replayPendingSupportEvents({ skipReconcile: true }, db, slowFetch);
    assert.equal(recovered.processed, 1);
    assert.equal(recovered.sent, 1);
    assert.equal(fetchCalls, 2);
    assert.equal(rows[1].status, 'sent');
  });
});
