import assert from 'node:assert/strict';
import { beforeEach, it, mock } from 'node:test';
import type { AccessLifecyclePayload } from './access-lifecycle';

type Row = Record<string, unknown>;
const originalEnds = '2027-01-09T02:25:00.000Z'; // 08/01, 23h25 em São Paulo
const d0Key = 'original:d0';
const sent = new Set<string>();
const notifications: AccessLifecyclePayload[] = [];
const events: string[] = [];
let subscriptions: Row[];
let notifyAccepted: boolean;
let lateRenewal: Row | null;
let recheckFails: boolean;
let holdTransport: Promise<void> | undefined;
let onTransport: (() => void) | undefined;

function access(id: string, extra: Row = {}): Row {
  return {
    id, user_id: 'fixture-user', product_type: 'nome_social',
    starts_at: '2026-12-10T02:25:00Z', ends_at: originalEnds, refunded_at: null,
    amount_paid: 9800, stripe_session_id: 'cs_test_fixture', ...extra,
  };
}
const later = (extra: Row = {}) => access('renewal', {
  starts_at: originalEnds, ends_at: '2027-02-08T02:25:00Z', ...extra,
});

mock.module('../db/supabase', { namedExports: { supabase: {
  from(table: string) {
    const filters: Array<(r: Row) => boolean> = [];
    let writeFilter = false;
    const instant = (r: Row, key: string) => Date.parse(String(r[key]));
    const chain = {
      select: () => chain,
      not(key: string, operator: string, value: unknown) {
        assert.equal(operator, 'is');
        filters.push((r) => r[key] !== value); return chain;
      },
      is(key: string, value: unknown) {
        filters.push((r) => r[key] === value); return chain;
      },
      eq(key: string, value: unknown) {
        if (key === 'user_id') writeFilter = true;
        filters.push((r) => r[key] === value); return chain;
      },
      in(key: string, values: unknown[]) {
        filters.push((r) => values.includes(r[key])); return chain;
      },
      gte(key: string, date: string) {
        filters.push((r) => instant(r, key) >= Date.parse(date)); return chain;
      },
      gt(key: string, date: string) {
        filters.push((r) => instant(r, key) > Date.parse(date)); return chain;
      },
      lt(key: string, date: string) {
        filters.push((r) => instant(r, key) < Date.parse(date)); return chain;
      },
      lte(key: string, date: string) {
        filters.push((r) => instant(r, key) <= Date.parse(date)); return chain;
      },
      order: () => chain,
      async range(from: number, to: number) {
        if (table === 'subscriptions' && writeFilter && recheckFails) {
          return { data: null, error: { message: 'recheck unavailable' } };
        }
        const rows = table === 'subscriptions'
          ? [...subscriptions, ...(writeFilter && lateRenewal ? [lateRenewal] : [])]
          : table === 'profiles'
            ? [{ id: 'fixture-user', email: 'fixture@example.test', nome: 'Teste' }]
            : table === 'access_lifecycle_sends'
              ? [...sent].map((key) => {
                const [subscription_id, etapa] = key.split(':');
                return { id: key, subscription_id, etapa };
              }) : [];
        return { data: rows.filter((r) => filters.every((f) => f(r))).slice(from, to + 1), error: null };
      },
      async insert(row: Row) {
        assert.equal(table, 'access_lifecycle_sends');
        const key = `${row.subscription_id}:${row.etapa}`;
        if (sent.has(key)) return { error: { code: '23505' } };
        sent.add(key);
        return { error: null };
      },
      delete() {
        assert.equal(table, 'access_lifecycle_sends');
        return { eq: (_col: string, id: string) => ({ eq: async (_stage: string, etapa: string) => {
          sent.delete(`${id}:${etapa}`); return { error: null };
        } }) };
      },
    };
    return chain;
  },
} } });
mock.module('../notifications/notify', { namedExports: {
  notify: async (event: string, payload: AccessLifecyclePayload) => {
    assert.equal(event, 'access.lifecycle');
    notifications.push(payload);
    onTransport?.();
    if (holdTransport) await holdTransport;
    return notifyAccepted;
  },
} });
mock.module('../analytics/posthog-server', { namedExports: {
  captureServerEvent: async ({ event }: { event: string }) => { events.push(event); },
} });

const { handleAccessLifecycle } = await import('./access-lifecycle');

beforeEach(() => {
  process.env.INTERNAL_API_SECRET = 'isolated-d0-fixture';
  process.env.ACCESS_LIFECYCLE_SEND_ENABLED = 'true';
  process.env.APP_URL = 'https://app.example.test';
  subscriptions = [access('original')];
  sent.clear();
  notifications.length = 0;
  events.length = 0;
  notifyAccepted = true;
  lateRenewal = null;
  recheckFails = false;
  holdTransport = undefined;
  onTransport = undefined;
});

async function run(now: string, dry = false) {
  const response = await handleAccessLifecycle(new Request(
    'https://app.example.test/api/internal/notify-expiring' + (dry ? '?dry_run=1' : ''),
    { method: 'POST', headers: { 'X-Internal-Secret': 'isolated-d0-fixture' } },
  ), new Date(now));
  assert.equal(response.status, 200);
  return response.json();
}

it('09h de São Paulo e um ms antes: sem aviso, analytics ou registro; no instante exato, envia', async () => {
  for (const now of ['2027-01-08T12:00:56Z', '2027-01-09T02:24:59.999Z']) {
    assert.equal((await run(now)).counts.d0.eligible, 0);
  }
  assert.equal(sent.size + notifications.length + events.length, 0);
  assert.equal((await run(originalEnds)).counts.d0.sent, 1);
  assert.equal(notifications[0].attributes.STATUS_ACESSO, 'expirado');
  assert.deepEqual(events, ['access_expired']);
});

it('cortesia expirada no dia anterior: dry-run não escreve e o cron seguinte não perde', async () => {
  subscriptions = [access('original', { amount_paid: 0, stripe_session_id: 'trial_dev457' })];
  const preview = await run('2027-01-09T12:00:00Z', true);
  assert.equal(preview.recipients[0].is_trial_or_gift, true);
  assert.equal(sent.size + notifications.length, 0);
  assert.equal((await run('2027-01-09T12:00:00Z')).counts.d0.sent, 1);
  assert.equal(notifications[0].daysLeft, -1);
  assert.equal(notifications[0].isTrialOrGift, true);
  assert.equal((await run('2027-01-10T12:00:00Z')).counts.d0.skipped_duplicate, 1);
  assert.equal(notifications.length, 1);
});

it('reprocessa até dois crons perdidos, sem abrir envio retroativo além da janela', async () => {
  assert.equal((await run('2027-01-12T12:00:00Z')).counts.d0.eligible, 0);
  assert.equal((await run('2027-01-11T12:00:00Z')).counts.d0.sent, 1);
});

it('suprime quando existe novo acesso do mesmo produto, mesmo se entrou durante o lote', async () => {
  subscriptions.push(later());
  assert.equal((await run('2027-01-09T12:00:00Z')).counts.d0.skipped_renewed, 1);
  subscriptions.pop();
  lateRenewal = later();
  assert.equal((await run('2027-01-09T12:00:00Z')).counts.d0.skipped_renewed, 1);
  assert.equal(sent.has(d0Key), false);
  assert.equal(notifications.filter((p) => p.etapa === 'd0').length + events.length, 0);
});

it('um acesso de outro produto ou uma renovação estornada não bloqueiam o aviso do produto correto', async () => {
  subscriptions.push(later({ product_type: 'nome_bebe' }), later({ id: 'refunded', refunded_at: originalEnds }));
  assert.equal((await run('2027-01-09T12:00:00Z')).counts.d0.sent, 1);
  assert.equal(notifications.find((p) => p.etapa === 'd0')?.productType, 'nome_social');
});

it('retry após rejeição registrada mantém a chance de envio dentro da janela', async () => {
  notifyAccepted = false;
  assert.equal((await run('2027-01-09T12:00:00Z')).counts.d0.errors, 1);
  assert.equal(sent.has(d0Key), false);
  assert.equal(events.length, 0);
  notifyAccepted = true;
  assert.equal((await run('2027-01-10T12:00:00Z')).counts.d0.sent, 1);
  assert.deepEqual(events, ['access_expired']);
});

it('se a releitura falhar, não envia D0 e libera a reserva para o próximo cron', async () => {
  recheckFails = true;
  const result = await run('2027-01-09T12:00:00Z');
  assert.equal(result.counts.d0.errors, 1);
  assert.equal(notifications.length + events.length + sent.size, 0);
  recheckFails = false;
  assert.equal((await run('2027-01-10T12:00:00Z')).counts.d0.sent, 1);
});

it('execuções concorrentes não duplicam aviso ou evento', async () => {
  let release!: () => void;
  holdTransport = new Promise<void>((resolve) => { release = resolve; });
  const reachedTransport = new Promise<void>((resolve) => { onTransport = resolve; });
  const first = run(originalEnds);
  await reachedTransport;
  try {
    assert.equal((await run(originalEnds)).counts.d0.skipped_duplicate, 1);
  } finally { release(); }
  assert.equal((await first).counts.d0.sent, 1);
  assert.equal(notifications.length, 1);
  assert.deepEqual(events, ['access_expired']);
});
