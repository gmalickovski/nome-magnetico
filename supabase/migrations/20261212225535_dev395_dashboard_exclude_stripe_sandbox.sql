-- DEV-395: excluir sessões Stripe sandbox dos totais, sem alterar assinaturas nem o RPC anterior no histórico.
-- O chamador mantém as permissões e RLS da tabela.
create or replace function public.ops_dashboard_sales(p_start timestamptz, p_end timestamptz)
returns table (sales bigint, revenue_cents bigint)
language sql stable security invoker set search_path = ''
as $$
  select count(*),
         case when count(*) filter (where lower(currency) is distinct from 'brl') = 0
              then coalesce(sum(amount_paid), 0) end
  from public.subscriptions
  where created_at >= p_start and created_at <= p_end
    and refunded_at is null and amount_paid > 0
    -- Provedor nulo é aceito para pagamentos legados de valor positivo.
    and payment_provider is distinct from 'test'
    and not starts_with(coalesce(stripe_session_id, ''), 'trial_')
    and not starts_with(coalesce(stripe_session_id, ''), 'cs_test_')
$$;
revoke all on function public.ops_dashboard_sales(timestamptz,timestamptz) from public, anon, authenticated;
grant execute on function public.ops_dashboard_sales(timestamptz,timestamptz) to service_role;
