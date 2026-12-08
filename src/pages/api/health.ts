import type { APIRoute } from 'astro';
import { getSupabaseAdmin } from '../../backend/db/supabase';
import { createHealthProbe } from '../../backend/health/probe';
import { reportRouteError } from '../../sentry/fluxo';

const probe = createHealthProbe({
  async readDatabase(signal) {
    const { error } = await getSupabaseAdmin().from('profiles').select('id').limit(1).abortSignal(signal);
    return !error;
  },
  reportFailure(timeout, suppressed) {
    reportRouteError('health', new Error('Supabase health probe failed'), { timeout, suppressed });
  },
});

export const GET: APIRoute = ({ url }) => probe(url);
