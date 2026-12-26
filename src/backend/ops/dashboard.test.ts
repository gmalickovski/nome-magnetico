import assert from 'node:assert/strict';
import { it, mock } from 'node:test';
import { createClient } from '@supabase/supabase-js';

const received: URL[] = [];
const client = createClient('http://127.0.0.1:54321', 'fixture-key', {
  auth: { autoRefreshToken: false, persistSession: false },
  global: {
    fetch: async (input) => {
      const url = new URL(String(input));
      received.push(url);
      if (url.pathname.endsWith('/rpc/ops_dashboard_sales')) {
        return Response.json({ sales: 1, revenue_cents: 9800 });
      }
      return new Response(null, { status: 200, headers: { 'content-range': '*/1' } });
    },
  },
});
mock.module('../db/supabase', { namedExports: { supabase: client } });
const { dashboardWindow, loadDashboard } = await import('./dashboard');

it('conta dias civis inclusivos em São Paulo na virada do mês', () => {
  const now = new Date('2026-03-01T02:30:00Z'); // 28/02 às 23h30
  for (const [input, expected] of [[null,'2026-02-28'],['7','2026-02-22'],['30','2026-01-30'],['999','2026-02-28']] as const) {
    const result = dashboardWindow(input, now);
    assert.equal(result.start, expected + 'T03:00:00.000Z');
    assert.equal(result.end, now.toISOString());
  }
});

it('exclui sessões sandbox da contagem de pagas ativas sem excluir sessões legadas nulas', async () => {
  received.length = 0;
  const dashboard = await loadDashboard('7', new Date('2026-12-12T21:00:00Z'));
  assert.equal(dashboard.paidActiveSubscriptions, 1);

  const paid = received.find(url => url.pathname.endsWith('/subscriptions') && url.searchParams.has('amount_paid'));
  assert.ok(paid);
  assert.deepEqual(paid.searchParams.getAll('or'), [
    '(payment_provider.is.null,payment_provider.neq.test)',
    '(stripe_session_id.is.null,stripe_session_id.not.like.trial\\_*)',
    '(stripe_session_id.is.null,stripe_session_id.not.like.cs\\_test\\_*)',
  ]);

  const allActive = received.find(url => url.pathname.endsWith('/subscriptions') && !url.searchParams.has('amount_paid'));
  assert.ok(allActive);
  assert.deepEqual(allActive.searchParams.getAll('or'), []);
});
