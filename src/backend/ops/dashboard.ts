import { supabase } from '../db/supabase';
import { addCalendarDays, saoPauloDayBounds, saoPauloISODate } from '../lifecycle/access-lifecycle';

export function dashboardWindow(period: string | null, now = new Date()) {
  const days = period === '7' ? 7 : period === '30' ? 30 : 1;
  const firstDay = addCalendarDays(saoPauloISODate(now), 1 - days);
  return { days, start: saoPauloDayBounds(firstDay).start.toISOString(), end: now.toISOString() };
}

type CountResponse = { count: number | null; error: unknown };

async function readCount(query: PromiseLike<CountResponse>) {
  try {
    const { count, error } = await query;
    return error ? null : count;
  } catch {
    return null;
  }
}

async function readSales(start: string, end: string) {
  try {
    const { data, error } = await supabase.rpc('ops_dashboard_sales', { p_start: start, p_end: end }).single();
    if (error || !data) return null;
    return data as { sales: number; revenue_cents: number | null };
  } catch {
    return null;
  }
}

export async function loadDashboard(period: string | null, now = new Date()) {
  const { days, start, end } = dashboardWindow(period, now);
  const options = { count: 'exact', head: true } as const;
  const [sales, freeAnalyses, registrations, activeSubscriptions, paidActiveSubscriptions, aiCalls] = await Promise.all([
    readSales(start, end),
    readCount(supabase.from('free_analyses_leads').select('id', options)
      .eq('status', 'complete').gte('completed_at', start).lte('completed_at', end)),
    readCount(supabase.from('profiles').select('id', options).gte('created_at', start).lte('created_at', end)),
    readCount(supabase.from('subscriptions').select('id', options)
      .is('refunded_at', null).not('refund_blocked', 'is', true).lte('starts_at', end).gt('ends_at', end)),
    readCount(supabase.from('subscriptions').select('id', options)
      .is('refunded_at', null).not('refund_blocked', 'is', true).lte('starts_at', end).gt('ends_at', end).gt('amount_paid', 0)
      // Provedor e sessão podem faltar nas compras legadas com valor pago registrado.
      .or('payment_provider.is.null,payment_provider.neq.test')
      .or('stripe_session_id.is.null,stripe_session_id.not.like.trial\\_*')
      .or('stripe_session_id.is.null,stripe_session_id.not.like.cs\\_test\\_*')),
    readCount(supabase.from('ai_usage').select('id', options).gte('created_at', start).lte('created_at', end)),
  ]);
  return { days, sales: sales?.sales ?? null, revenueCents: sales?.revenue_cents ?? null,
    freeAnalyses, registrations, activeSubscriptions, paidActiveSubscriptions, aiCalls };
}
