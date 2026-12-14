-- DEV-469: agregação privada de registros existentes; sem tabela de rastreamento.
-- Intervalo civil [primeiro dia, dia final exclusivo), limitado a 366 dias. Dias em São Paulo.
begin;

create or replace function public.ops_analysis_usage_by_day(p_start date, p_end date)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with concluidas_reais as (
    select
      (a.completed_at at time zone 'America/Sao_Paulo')::date as dia,
      a.product_type,
      a.is_free,
      a.frequencias_numeros #>> '{perfilChat,motivo}' as motivo
    from public.analyses a
    join public.profiles p on p.id = a.user_id
    where p_end > p_start and p_end - p_start <= 366
      and a.status = 'complete'
      and a.completed_at <= statement_timestamp()
      and a.completed_at >= (p_start::timestamp at time zone 'America/Sao_Paulo')
      and a.completed_at < (p_end::timestamp at time zone 'America/Sao_Paulo')
      and p.role = 'user' and p.is_test is false
  ), classificadas as (
    select dia,
      case
        when is_free is true or product_type = 'analise_gratuita' then 'analise_gratuita'
        when product_type = 'nome_bebe' and (motivo is null or motivo = 'bebe') then 'bebe'
        when product_type = 'nome_empresa' then 'outro'
        when product_type in ('nome_social', 'nome_magnetico') then
          case
            when motivo in ('dia_a_dia', 'carreira', 'recomeco') then 'dia_a_dia'
            when motivo in ('artistico', 'bebe') then motivo
            when product_type = 'nome_magnetico' and motivo is null then 'legado'
            else 'sem_classificacao'
          end
        else 'sem_classificacao'
      end as caminho
    from concluidas_reais
  ), grupos as (
    select dia, caminho, count(*) as concluidas
    from classificadas group by dia, caminho
  )
  select jsonb_build_object(
    'groups', count(*),
    'total', coalesce(sum(concluidas), 0),
    'rows', coalesce(jsonb_agg(to_jsonb(grupos) order by dia, caminho), '[]'::jsonb)
  ) from grupos
$$;

revoke all on function public.ops_analysis_usage_by_day(date, date) from public, anon, authenticated;
grant execute on function public.ops_analysis_usage_by_day(date, date) to service_role;

commit;
