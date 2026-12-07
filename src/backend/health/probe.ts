import { z } from 'zod';

const deepParameter = z.literal('1').nullable();

type ProbeResult = { status: 'ok'; db: 'ok'; ms: number } | { status: 'degraded'; db: 'error' };

type Dependencies = {
  readDatabase: (signal: AbortSignal) => Promise<boolean>;
  reportFailure: (timeout: boolean, suppressed: number) => void;
  now?: () => number;
};

function json(body: object, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function createHealthProbe({ readDatabase, reportFailure, now = () => performance.now() }: Dependencies) {
  let last: { result: ProbeResult; completedAt: number } | undefined;
  let pending: Promise<ProbeResult> | undefined;
  let nextReportAt = -Infinity;
  let suppressed = 0;

  async function refresh(): Promise<ProbeResult> {
    const started = now();
    const signal = AbortSignal.timeout(3_000);
    let healthy = false;
    try {
      healthy = await readDatabase(signal) && !signal.aborted;
    } catch {
      // Only expose the probe status, including for transport or configuration errors.
    }
    const completedAt = now();
    const result: ProbeResult = healthy
      ? { status: 'ok', db: 'ok', ms: Math.round(completedAt - started) }
      : { status: 'degraded', db: 'error' };
    last = { result, completedAt };
    if (!healthy) {
      if (completedAt >= nextReportAt) {
        nextReportAt = completedAt + 300_000;
        reportFailure(signal.aborted, suppressed);
        suppressed = 0;
      } else {
        suppressed++;
      }
    }
    return result;
  }

  return async (url: URL): Promise<Response> => {
    const deep = deepParameter.safeParse(url.searchParams.get('deep'));
    if (!deep.success) return json({ status: 'invalid_request' }, 400);
    if (deep.data === null) return json({ status: 'ok' });

    const age = last ? now() - last.completedAt : Infinity;
    if (last && age < 30_000) {
      return json({ ...last.result, cached: true, ageSeconds: Math.floor(age / 1000) },
        last.result.db === 'ok' ? 200 : 503);
    }
    pending ??= refresh().finally(() => { pending = undefined; });
    const result = await pending;
    return json({ ...result, cached: false, ageSeconds: 0 }, result.db === 'ok' ? 200 : 503);
  };
}
