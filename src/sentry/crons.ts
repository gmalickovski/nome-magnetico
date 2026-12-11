import { captureCheckIn } from '@sentry/astro';
import { cronSchedules } from './cron-schedules';
import { getSentryRuntimeConfig } from './env';

type CronMonitor = keyof typeof cronSchedules;

function sendCheckIn(...args: Parameters<typeof captureCheckIn>): string | undefined {
  try {
    return captureCheckIn(...args);
  } catch {
    console.warn('[sentry-crons] falha ao emitir check-in');
    return undefined;
  }
}

/** Observa o resultado do job sem alterar seus retornos nem suas exceções. */
export async function runMonitoredCron<T>(
  monitorSlug: CronMonitor,
  run: () => Promise<T>,
  hasErrors: (result: T) => boolean,
): Promise<T> {
  const schedule = cronSchedules[monitorSlug];
  if (!schedule || getSentryRuntimeConfig()?.environment !== 'production') return run();

  const started = performance.now();
  const checkInId = sendCheckIn(
    { monitorSlug, status: 'in_progress' },
    {
      schedule: { type: 'crontab', value: schedule },
      timezone: 'America/Sao_Paulo',
      checkinMargin: 10,
      maxRuntime: 10,
    },
  );
  if (!checkInId) return run();

  let status: 'ok' | 'error' = 'error';
  try {
    const result = await run();
    status = hasErrors(result) ? 'error' : 'ok';
    return result;
  } finally {
    sendCheckIn({ monitorSlug, checkInId, status, duration: (performance.now() - started) / 1000 });
  }
}
