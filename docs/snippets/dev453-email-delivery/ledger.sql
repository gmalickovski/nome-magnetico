-- Descartável. Não instalar como migration e não conectar a nenhum banco do produto.
begin;
create schema nm_dev453_fixture;
revoke all on schema nm_dev453_fixture from public;

create table nm_dev453_fixture.message (
  id bigint generated always as identity primary key,
  provider text not null check (provider in ('ses', 'brevo')),
  account_scope uuid not null,
  message_key text not null check (message_key ~ '^[0-9a-f]{64}$'),
  accepted_at timestamptz check (isfinite(accepted_at)),
  notification text check (notification in ('payment.confirmed', 'access.lifecycle')),
  unique (provider, account_scope, message_key),
  check ((accepted_at is null) = (notification is null))
);

create table nm_dev453_fixture.fact (
  message_id bigint not null references nm_dev453_fixture.message(id),
  kind text not null check (kind in ('delivered', 'deferred', 'hard_bounce', 'blocked', 'soft_failure', 'unknown_failure')),
  at timestamptz not null check (isfinite(at)),
  primary key (message_id, kind, at)
);

create table nm_dev453_fixture.alert_intent (
  message_id bigint primary key references nm_dev453_fixture.message(id),
  claimed_at timestamptz,
  queued_at timestamptz not null default now()
);

alter table nm_dev453_fixture.message enable row level security;
alter table nm_dev453_fixture.fact enable row level security;
alter table nm_dev453_fixture.alert_intent enable row level security;

-- Use apenas depois de autenticar e normalizar a origem. Recebe identificador
-- opaco, nunca endereço, cabeçalhos, link de compra ou payload original.
create function nm_dev453_fixture.record(
  p_provider text, p_scope uuid, p_key text, p_kind text,
  p_at timestamptz, p_notification text default null
) returns void
language plpgsql security invoker set search_path = pg_catalog
as $$
declare message_row nm_dev453_fixture.message%rowtype;
begin
  if p_kind is null or p_at is null or not isfinite(p_at) or
     ((p_kind = 'accepted') <> (p_notification is not null)) then
    raise exception 'observação de entrega inválida' using errcode = '22023';
  end if;

  -- O upsert toma o mesmo lock para recibo e callback, inclusive callback
  -- anterior ao recibo. Fato e intenção de alerta comitam juntos.
  insert into nm_dev453_fixture.message (provider, account_scope, message_key)
    values (p_provider, p_scope, p_key)
  on conflict (provider, account_scope, message_key) do update
    set message_key = excluded.message_key
  returning * into message_row;

  if p_kind = 'accepted' then
    if message_row.notification is not null and message_row.notification <> p_notification then
      raise exception 'recibos discordam sobre o tipo da notificação' using errcode = '22023';
    end if;
    update nm_dev453_fixture.message
      set accepted_at = least(accepted_at, p_at), notification = p_notification
      where id = message_row.id and
        (accepted_at is null or p_at < accepted_at);
  else
    insert into nm_dev453_fixture.fact (message_id, kind, at)
      values (message_row.id, p_kind, p_at)
      on conflict (message_id, kind, at) do nothing;
  end if;

  insert into nm_dev453_fixture.alert_intent (message_id)
    select m.id from nm_dev453_fixture.message m
    where m.id = message_row.id and m.accepted_at is not null
      and exists (
        select 1 from nm_dev453_fixture.fact f
        where f.message_id = m.id and f.kind in ('hard_bounce', 'blocked')
      )
    on conflict (message_id) do nothing;
end
$$;
revoke all on function nm_dev453_fixture.record(text, uuid, text, text, timestamptz, text) from public;

-- A reserva só vê intenções confirmadas por outras transações. O consumidor
-- deve confirmar a transação antes de tentar qualquer efeito externo.
create function nm_dev453_fixture.claim_alert() returns setof bigint
language sql security invoker set search_path = pg_catalog
as $$
  with candidate as (
    select message_id from nm_dev453_fixture.alert_intent
    where claimed_at is null
    order by queued_at, message_id
    limit 1 for update skip locked
  )
  update nm_dev453_fixture.alert_intent a set claimed_at = clock_timestamp()
  from candidate c where a.message_id = c.message_id
  returning a.message_id;
$$;
revoke all on function nm_dev453_fixture.claim_alert() from public;

create view nm_dev453_fixture.status with (security_invoker = true) as
select m.id, m.provider, m.account_scope, m.message_key, m.notification,
  case
    when m.accepted_at is null then 'unknown'
    when coalesce(bool_or(f.kind in ('hard_bounce', 'blocked')), false) then 'failed'
    when coalesce(bool_or(f.kind = 'delivered'), false) then 'delivered'
    when coalesce(bool_or(f.kind = 'soft_failure'), false) then 'soft_failed'
    when coalesce(bool_or(f.kind = 'unknown_failure'), false) then 'unknown_failure'
    when coalesce(bool_or(f.kind = 'deferred'), false) then 'deferred'
    else 'awaiting_provider'
  end as outcome
from nm_dev453_fixture.message m
left join nm_dev453_fixture.fact f on f.message_id = m.id
group by m.id;

commit;
