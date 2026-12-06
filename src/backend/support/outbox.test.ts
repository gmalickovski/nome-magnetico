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

/** Chamados por e-mail (fora da reconciliação do formulário) usados nos testes sem seed. */
function deliveryReceipt(init?: RequestInit): Response {
  const body = JSON.parse(String(init?.body));
  return Response.json({ delivered: true, event_id: body.eventId });
}

const DEFAULT_TICKET_IDS = ['tkt-1', 'tkt-2', 'tkt-3', 'tkt-race-1', 'tkt-race-2', 'tkt-lease-1'];

function defaultTickets() {
  return DEFAULT_TICKET_IDS.map((id) => ({
    id,
    ticket_number: `TKT-${id}`,
    subject: `Assunto ${id}`,
    source: 'email',
    contact_email: `cliente-${id}@exemplo.invalid`,
    user_id: null,
  }));
}

function defaultMessages() {
  return DEFAULT_TICKET_IDS.map((id) => ({
    id: `msg-${id.replace('tkt-', '')}`,
    ticket_id: id,
    channel: 'email',
    sender_type: 'customer',
    content: `Mensagem do chamado ${id}`,
  }));
}

function createMemoryOutboxDb(seed?: {
  tickets?: Array<Record<string, unknown>>;
  messages?: Array<Record<string, unknown>>;
  profiles?: Array<Record<string, unknown>>;
  enableRpc?: boolean;
}) {
  const rows: SupportOutboxRow[] = [];
  const tickets = seed?.tickets ?? defaultTickets();
  const messages = seed?.messages ?? defaultMessages();
  const profiles = seed?.profiles ?? [];

  const from = (table: string) => {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    let limitNum = 100;
    let pendingInsert: Record<string, unknown> | null = null;
    let pendingUpdate: Record<string, unknown> | null = null;

    const getStore = (): Array<Record<string, unknown>> => {
      if (table === 'support_tickets') return tickets;
      if (table === 'support_messages') return messages;
      if (table === 'profiles') return profiles;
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
      return (
        ((row.status === 'pending' || row.status === 'failed') && row.next_retry_at <= nowIso) ||
        (Boolean(eventId) && includeUncertain && row.status === 'uncertain') ||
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
    delete process.env.SUPPORT_N8N_TEST_MODE;
  });

  it('envia o contrato do n8n com e-mail resolvido no servidor (formulário público)', async () => {
    const { db } = createMemoryOutboxDb({
      tickets: [
        { id: 'tkt-pub', ticket_number: 'TKT-0901', subject: 'Não recebi o PDF', source: 'email', contact_email: 'Ana@Exemplo.invalid', user_id: null },
      ],
      messages: [],
    });
    const bodies: Array<Record<string, any>> = [];
    const fetchCapture = (async (_input, init) => {
      bodies.push(JSON.parse(String(init?.body)));
      return deliveryReceipt(init);
    }) as typeof fetch;

    const res = await enqueueAndDispatchSupportEvent(
      {
        eventId: 'ticket_created:tkt-pub',
        eventType: 'support.ticket_created',
        ticketId: 'tkt-pub',
        messageId: 'msg-pub',
        // E-mail do navegador é ignorado: vale o do chamado.
        data: { subject: 'Não recebi o PDF', contactEmail: 'spoof@atacante.invalid', content: 'O PDF não chegou no meu e-mail.' },
      },
      db,
      fetchCapture,
    );

    assert.equal(res.delivery.status, 'sent');
    const d = bodies[0].data;
    assert.equal(bodies[0].eventType, 'support.ticket_created');
    assert.equal(d.email_cliente, 'ana@exemplo.invalid');
    assert.equal(d.assunto, 'Não recebi o PDF');
    assert.equal(d.mensagem, 'O PDF não chegou no meu e-mail.');
    assert.equal(d.origem, 'form_public');
    assert.equal(d.auth_verified, false);
    assert.equal(d.user_id, null);
    assert.equal(d.ticket_id, 'tkt-pub');
    assert.equal(d.ticket_number, 'TKT-0901');
    assert.equal(d.event_id, 'ticket_created:tkt-pub');
    assert.equal(d.caixa_suporte, 'suporte@nomemagnetico.com.br');
    assert.equal(d.versao, 1);
    assert.ok(!('modo_teste' in d));
    const json = JSON.stringify(bodies[0]).toLowerCase();
    for (const proibido of ['token', 'cookie', 'authorization', 'password', 'senha']) {
      assert.ok(!json.includes(proibido), proibido);
    }
  });

  it('resposta pelo painel: origem panel_reply, e-mail do perfil do dono e mensagem lida do banco', async () => {
    process.env.SUPPORT_N8N_TEST_MODE = 'true';
    const { db } = createMemoryOutboxDb({
      tickets: [
        { id: 'tkt-panel', ticket_number: 'TKT-0902', subject: 'Acesso', source: 'email', contact_email: null, user_id: 'user-1' },
      ],
      messages: [
        { id: 'msg-panel', ticket_id: 'tkt-panel', channel: 'panel', sender_type: 'customer', content: 'Ainda sem acesso.' },
      ],
      profiles: [{ id: 'user-1', email: 'dono@exemplo.invalid' }],
    });
    const bodies: Array<Record<string, any>> = [];
    const fetchCapture = (async (_input, init) => {
      bodies.push(JSON.parse(String(init?.body)));
      return deliveryReceipt(init);
    }) as typeof fetch;

    for (const [eventType, eventId] of [
      ['support.customer_replied', 'customer_reply:tkt-panel:msg-panel'],
      ['support.ticket_reopened', 'customer_reply:tkt-panel:msg-panel-2'],
    ] as const) {
      const res = await enqueueAndDispatchSupportEvent(
        { eventId, eventType, ticketId: 'tkt-panel', messageId: 'msg-panel', data: { channel: 'panel' } },
        db,
        fetchCapture,
      );
      assert.equal(res.delivery.status, 'sent');
    }

    for (const body of bodies) {
      assert.equal(body.data.origem, 'panel_reply');
      assert.equal(body.data.auth_verified, true);
      assert.equal(body.data.user_id, 'user-1');
      assert.equal(body.data.email_cliente, 'dono@exemplo.invalid');
      assert.equal(body.data.mensagem, 'Ainda sem acesso.');
      assert.equal(body.data.modo_teste, true);
      assert.equal(body.modo_teste, true);
    }
  });

  it('formulário com login vira form_auth', async () => {
    const { db } = createMemoryOutboxDb({
      tickets: [{ id: 'tkt-auth', ticket_number: 'TKT-0903', subject: 'Reembolso', source: 'form', contact_email: 'logada@exemplo.invalid', user_id: 'user-2' }],
      messages: [],
    });
    const bodies: Array<Record<string, any>> = [];
    const fetchCapture = (async (_input, init) => {
      bodies.push(JSON.parse(String(init?.body)));
      return deliveryReceipt(init);
    }) as typeof fetch;
    await enqueueAndDispatchSupportEvent(
      { eventId: 'ticket_created:tkt-auth', eventType: 'support.ticket_created', ticketId: 'tkt-auth', data: { content: 'Quero o reembolso.' } },
      db,
      fetchCapture,
    );
    assert.equal(bodies[0].data.origem, 'form_auth');
    assert.equal(bodies[0].data.auth_verified, true);
    assert.equal(bodies[0].data.user_id, 'user-2');
  });

  it('sem e-mail resolvível não envia e deixa em falha para revisão', async () => {
    const { db, rows } = createMemoryOutboxDb({
      tickets: [{ id: 'tkt-sem-email', ticket_number: 'TKT-0904', subject: 'Sem e-mail', source: 'email', contact_email: null, user_id: null }],
      messages: [],
    });
    let calls = 0;
    const okFetch = (async (_input, init) => {
      calls += 1;
      return deliveryReceipt(init);
    }) as typeof fetch;
    const res = await enqueueAndDispatchSupportEvent(
      { eventId: 'ticket_created:tkt-sem-email', eventType: 'support.ticket_created', ticketId: 'tkt-sem-email', data: { content: 'Texto' } },
      db,
      okFetch,
    );
    assert.equal(calls, 0);
    assert.equal(res.delivery.status, 'failed');
    assert.equal(rows[0].last_error, 'missing_contract_fields');
  });

  it('enfileira com idempotência por event_id e envia com X-Internal-Secret', async () => {
    const { db, rows } = createMemoryOutboxDb();
    const requests: Array<{ url: string; headers: HeadersInit | undefined; body: string }> = [];

    const mockFetch = (async (_input, init) => {
      requests.push({
        url: String(_input),
        headers: init?.headers,
        body: String(init?.body ?? ''),
      });
      return deliveryReceipt(init);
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

    const mockFetch = (async (_input, init) => {
      if (shouldFail) return new Response('unavailable', { status: 503 });
      return deliveryReceipt(init);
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

  it('agenda uma nova tentativa após timeout e confirma o mesmo evento no replay', async () => {
    const { db, rows } = createMemoryOutboxDb();
    const timeoutFetch: typeof fetch = async () => { throw new DOMException('Timeout', 'TimeoutError'); };
    const res = await enqueueAndDispatchSupportEvent({
      eventId: 'ticket_created:tkt-3', eventType: 'support.ticket_created', ticketId: 'tkt-3', data: {},
    }, db, timeoutFetch);
    assert.equal(res.delivery.status, 'failed');
    assert.equal(rows[0].last_error, 'webhook_timeout');
    assert.ok(Date.parse(rows[0].next_retry_at) > Date.now());
    const okFetch: typeof fetch = async (_input, init) => deliveryReceipt(init);

    assert.equal((await replayPendingSupportEvents({}, db, okFetch)).processed, 0);
    assert.equal((await replayPendingSupportEvents({ eventId: rows[0].event_id }, db, okFetch)).processed, 0);
    assert.equal((await dispatchSupportEvent(rows[0], db, okFetch)).status, 'failed');
    rows[0].next_retry_at = new Date(Date.now() - 1000).toISOString();
    assert.equal((await replayPendingSupportEvents({}, db, okFetch)).sent, 1);
    assert.equal((await replayPendingSupportEvents({}, db, okFetch)).processed, 0);
  });

  it('rejeita aceite genérico ou com ID divergente e sinaliza quando esgotar', async () => {
    const { db, rows } = createMemoryOutboxDb();
    const accepted: typeof fetch = async () => Response.json({ ok: true }, { status: 202 });
    const res = await enqueueAndDispatchSupportEvent({
      eventId: 'ticket_created:tkt-3', eventType: 'support.ticket_created', ticketId: 'tkt-3', data: {},
    }, db, accepted);
    assert.equal(res.delivery.status, 'failed');
    assert.equal(rows[0].last_error, 'delivery_not_confirmed');
    assert.equal(rows[0].sent_at, null);

    rows[0].attempts = rows[0].max_attempts - 1;
    rows[0].next_retry_at = new Date(Date.now() - 1000).toISOString();
    const wrongId: typeof fetch = async () => Response.json({ delivered: true, event_id: 'outro-evento' });
    const replay = await replayPendingSupportEvents({}, db, wrongId);
    assert.equal(replay.deadLetter, 1);
    assert.equal(rows[0].status, 'dead_letter');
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

    const okFetch: typeof fetch = async (_input, init) => deliveryReceipt(init);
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
      const slowFetch = (async (_input, init) => {
        fetchCalls += 1;
        await new Promise((r) => setTimeout(r, 25));
        return deliveryReceipt(init);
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
    const slowFetch = (async (_input, init) => {
      fetchCalls += 1;
      await new Promise((r) => setTimeout(r, 25));
      return deliveryReceipt(init);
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
