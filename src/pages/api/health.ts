import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getSupabaseAdmin } from '../../backend/db/supabase';
import { captureFluxoException } from '../../sentry/fluxo';

const deepParameter = z.literal('1').nullable();
const DB_TIMEOUT_MS = 3_000;

function json(body: Record<string, string | number>, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export const GET: APIRoute = async ({ url }) => {
  const deep = deepParameter.safeParse(url.searchParams.get('deep'));
  if (!deep.success) return json({ status: 'invalid_request' }, 400);
  if (deep.data === null) return json({ status: 'ok' });

  const started = performance.now();
  const signal = AbortSignal.timeout(DB_TIMEOUT_MS);
  try {
    const { error } = await getSupabaseAdmin()
      .from('profiles')
      .select('id')
      .limit(1)
      .abortSignal(signal);
    if (!error && !signal.aborted) {
      return json({ status: 'ok', db: 'ok', ms: Math.round(performance.now() - started) });
    }
  } catch {
    // Normalize missing configuration and transport failures without exposing details.
  }

  captureFluxoException('health', new Error('Supabase health probe failed'), {
    timeout: signal.aborted,
  });
  return json({ status: 'degraded', db: 'error' }, 503);
};
