-- DEV-470 — apenas agregados; nenhuma coluna de usuário ou análise. Uma janela de no máximo 31 dias civis em São Paulo.
begin;
create index if not exists ai_usage_created_at_idx on public.ai_usage (created_at);
create or replace function public.ops_ai_usage_by_day(p_first_day date, p_last_day_exclusive date)
returns jsonb language sql stable security invoker set search_path = ''
as $$
  with base as (
    select (u.created_at at time zone 'America/Sao_Paulo')::date dia,
      case lower(btrim(u.provider))
        when 'groq-structured' then 'groq'
        when 'openai-structured' then 'openai'
        when 'typesafe-jev' then 'jev'
        else trim(lower(u.provider))
      end provedor,
      trim(lower(u.model)) modelo,
      trim(lower(u.task)) tarefa,
      greatest(u.tokens_input, 0) entrada,
      greatest(u.tokens_output, 0) saida
    from public.ai_usage u
    where p_last_day_exclusive - p_first_day between 1 and 31
      and u.created_at >= (p_first_day::timestamp at time zone 'America/Sao_Paulo')
      and u.created_at < (p_last_day_exclusive::timestamp at time zone 'America/Sao_Paulo')
      and u.created_at <= statement_timestamp()
  ), buckets as (
  select dia, provedor, modelo, tarefa, count(*) chamadas,
    count(*) filter (where entrada = 0 and saida = 0) sem_tokens,
    count(*) filter (where (entrada = 0) <> (saida = 0)) tokens_parciais,
    sum(entrada) entrada_registrados, sum(saida) saida_registrados,
    count(*) filter (where entrada > 0 and saida > 0) chamadas_precificaveis,
    coalesce(sum(entrada) filter (where entrada > 0 and saida > 0), 0) entrada_precificaveis,
    coalesce(sum(saida) filter (where entrada > 0 and saida > 0), 0) saida_precificaveis
  from base group by dia, provedor, modelo, tarefa
  )
  select coalesce(jsonb_agg(to_jsonb(b) order by dia, provedor, modelo, tarefa), '[]'::jsonb) from buckets b
$$;
revoke all on function public.ops_ai_usage_by_day(date, date) from public, anon, authenticated;
grant execute on function public.ops_ai_usage_by_day(date, date) to service_role;
commit;
