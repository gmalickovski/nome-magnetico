-- Proposta, não migration. Uma janela de no máximo 31 dias civis em São Paulo.
begin;
create or replace function public.ops_ai_usage_by_day(p_first_day date, p_last_day_exclusive date)
returns table (
  dia date, provedor text, modelo text, chamadas bigint, sem_tokens bigint, tokens_parciais bigint,
  entrada_registrados bigint, saida_registrados bigint, chamadas_precificaveis bigint,
  entrada_precificaveis bigint, saida_precificaveis bigint
) language sql stable security invoker set search_path = ''
as $$
  with base as (
    select (u.created_at at time zone 'America/Sao_Paulo')::date dia,
      case lower(btrim(u.provider))
        when 'groq-structured' then 'groq'
        when 'openai-structured' then 'openai'
        else trim(lower(u.provider))
      end provedor,
      trim(lower(u.model)) modelo,
      greatest(u.tokens_input, 0) entrada,
      greatest(u.tokens_output, 0) saida
    from public.ai_usage u
    where p_last_day_exclusive - p_first_day between 1 and 31
      and u.created_at >= (p_first_day::timestamp at time zone 'America/Sao_Paulo')
      and u.created_at < (p_last_day_exclusive::timestamp at time zone 'America/Sao_Paulo')
      and u.created_at <= statement_timestamp()
  )
  select dia, provedor, modelo, count(*),
    count(*) filter (where entrada = 0 and saida = 0),
    count(*) filter (where (entrada = 0) <> (saida = 0)),
    sum(entrada), sum(saida),
    count(*) filter (where entrada > 0 and saida > 0),
    coalesce(sum(entrada) filter (where entrada > 0 and saida > 0), 0),
    coalesce(sum(saida) filter (where entrada > 0 and saida > 0), 0)
  from base group by dia, provedor, modelo order by dia, provedor, modelo
$$;
revoke all on function public.ops_ai_usage_by_day(date, date) from public, anon, authenticated;
grant execute on function public.ops_ai_usage_by_day(date, date) to service_role;
commit;
