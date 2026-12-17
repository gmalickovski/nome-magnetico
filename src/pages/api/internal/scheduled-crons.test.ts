import assert from 'node:assert/strict';
import { beforeEach, it, mock } from 'node:test';
import type { APIContext } from 'astro';
import type { captureCheckIn } from '@sentry/astro';

const { cronSchedules } = await import('../../../sentry/cron-schedules');
it('mantém somente o horário confirmado do n8n', () => {
  assert.deepEqual(cronSchedules, { 'nm-access-lifecycle': '0 9 * * *', 'nm-paid-conversions': null });
});

const schedules = {
  'nm-access-lifecycle': cronSchedules['nm-access-lifecycle'],
  'nm-paid-conversions': '*/17 * * * *',
} as Record<string, string | null>;
const checkIns: Parameters<typeof captureCheckIn>[] = [];
let failingQuery: 'subscription' | 'cleanup' | null;
let failingCheckIn: 'in_progress' | 'ok' | 'error' | null;
let databaseCalls: string[];

mock.module('@sentry/astro', {
  namedExports: {
    captureCheckIn: (...args: Parameters<typeof captureCheckIn>) => {
      checkIns.push(args);
      if (args[0].status === failingCheckIn) throw new Error('transport unavailable');
      return 'fixture-check-in';
    },
  },
});
mock.module('../../../sentry/cron-schedules', { namedExports: { cronSchedules: schedules } });
mock.module('../../../backend/db/supabase', {
  namedExports: {
    supabase: {
      from(table: string) {
        assert.equal(table, 'subscriptions');
        const chain = {
          select: () => chain,
          is: () => chain,
          not: () => chain,
          gte: () => chain,
          lt: () => chain,
          lte: () => chain,
          order: () => chain,
          range: async () => {
            databaseCalls.push(table);
            return failingQuery === 'subscription'
              ? { data: null, error: { message: 'database fixture failure' } }
              : { data: [], error: null };
          },
        };
        return chain;
      },
      async rpc(name: string) {
        databaseCalls.push(name);
        return name === 'nm_clean_paid_attribution' && failingQuery === 'cleanup'
          ? { data: null, error: { message: 'cleanup fixture failure' } }
          : { data: [], error: null };
      },
    },
  },
});

const { POST: notifyExpiring } = await import('./notify-expiring');
const { POST: accessLifecycle } = await import('./access-lifecycle');
const { POST: paidConversions } = await import('./paid-conversions');
const { runMonitoredCron } = await import('../../../sentry/crons');

const secret = 'cron-fixture';
function request(path: string, provided: string | null = secret): APIContext {
  return {
    request: new Request(`http://127.0.0.1/api/internal/${path}`, {
      method: 'POST',
      headers: provided === null ? {} : { 'X-Internal-Secret': provided },
    }),
  } as APIContext;
}

beforeEach(() => {
  checkIns.length = 0;
  databaseCalls = [];
  failingQuery = null;
  failingCheckIn = null;
  schedules['nm-access-lifecycle'] = cronSchedules['nm-access-lifecycle'];
  schedules['nm-paid-conversions'] = '*/17 * * * *';
  process.env.INTERNAL_API_SECRET = secret;
  process.env.ACCESS_LIFECYCLE_SEND_ENABLED = 'true';
  process.env.PAID_ATTRIBUTION_ENABLED = '1';
  process.env.SENTRY_DSN = 'http://fixture@127.0.0.1:9/1';
  process.env.SENTRY_ENVIRONMENT = 'production';
  delete process.env.SENTRY_ENABLED;
});

const routes = [
  ['notify-expiring', notifyExpiring, 'nm-access-lifecycle', 'subscription', 500],
  ['access-lifecycle', accessLifecycle, null, 'subscription', 500],
  ['paid-conversions', paidConversions, 'nm-paid-conversions', 'cleanup', 503],
] as const;

function assertCheckIns(monitorSlug: string, finalStatus: 'ok' | 'error') {
  assert.equal(checkIns.length, 2);
  assert.deepEqual(checkIns[0], [
    { monitorSlug, status: 'in_progress' },
    {
      schedule: { type: 'crontab', value: schedules[monitorSlug] },
      timezone: 'America/Sao_Paulo',
      checkinMargin: 10,
      maxRuntime: 10,
    },
  ]);
  const [completion] = checkIns[1]!;
  assert.ok('duration' in completion && typeof completion.duration === 'number');
  const { duration, ...final } = completion;
  assert.ok(Number.isFinite(duration) && duration >= 0);
  assert.deepEqual(final, { monitorSlug, checkInId: 'fixture-check-in', status: finalStatus });
  assert.equal(checkIns[1]!.length, 1);
}

for (const [path, run, slug, failedQuery, failedStatus] of routes) {
  it(`POST ${path}: execução aceita respeita a política de check-in`, async () => {
    const response = await run(request(path));
    assert.equal(response.status, 200);
    assert.ok(databaseCalls.length > 0);
    if (slug) assertCheckIns(slug, 'ok');
    else assert.deepEqual(checkIns, []);
  });

  it(`POST ${path}: erro de banco respeita a política de check-in e preserva o HTTP ${failedStatus}`, async () => {
    failingQuery = failedQuery;
    assert.equal((await run(request(path))).status, failedStatus);
    if (slug) assertCheckIns(slug, 'error');
    else assert.deepEqual(checkIns, []);
  });

  it(`POST ${path}: recusa autenticação antes da consulta e do check-in`, async () => {
    assert.equal((await run(request(path, null))).status, 401);
    assert.deepEqual(databaseCalls, []);
    assert.deepEqual(checkIns, []);
  });
}

it('exclui dry-run e operação desativada do monitor', async () => {
  const response = await notifyExpiring(request('notify-expiring?dry_run=1'));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).dry_run, true);
  process.env.PAID_ATTRIBUTION_ENABLED = '0';
  assert.equal((await paidConversions(request('paid-conversions'))).status, 404);
  assert.deepEqual(checkIns, []);
});

it('só envia com horário confirmado, DSN e ambiente production, respeitando a desativação', async () => {
  const run = () => paidConversions(request('paid-conversions'));
  schedules['nm-paid-conversions'] = null;
  assert.equal((await run()).status, 200);
  schedules['nm-paid-conversions'] = '*/17 * * * *';
  process.env.SENTRY_ENVIRONMENT = 'development';
  process.env.SENTRY_ENABLED = 'true';
  assert.equal((await run()).status, 200);
  process.env.SENTRY_ENVIRONMENT = 'production';
  process.env.SENTRY_ENABLED = 'false';
  assert.equal((await run()).status, 200);
  delete process.env.SENTRY_ENABLED;
  delete process.env.SENTRY_DSN;
  delete process.env.PUBLIC_SENTRY_DSN;
  delete process.env.NEXT_PUBLIC_SENTRY_DSN;
  assert.equal((await run()).status, 200);
  assert.deepEqual(checkIns, []);
});

it('preserva resultados parciais, mas registra falha no monitor', async () => {
  const result = { failed: 1, sent: 2 };
  assert.equal(await runMonitoredCron('nm-paid-conversions', async () => result, (value) => value.failed > 0), result);
  assertCheckIns('nm-paid-conversions', 'error');
});

it('falha no SDK não impede o job nem substitui seu erro', async () => {
  failingCheckIn = 'in_progress';
  assert.equal((await paidConversions(request('paid-conversions'))).status, 200);
  assert.deepEqual(databaseCalls, ['nm_claim_purchase_deliveries', 'nm_clean_paid_attribution']);
  checkIns.length = 0;
  failingCheckIn = 'error';
  const error = new Error('job fixture failure');
  await assert.rejects(runMonitoredCron('nm-paid-conversions', async () => { throw error; }, () => false), (actual) => actual === error);
  assertCheckIns('nm-paid-conversions', 'error');
});
