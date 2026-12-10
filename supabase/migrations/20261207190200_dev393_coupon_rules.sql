-- Legacy rows keep their existing rules. No historical data is rewritten.
create table public.access_code_batches (
  id uuid primary key default gen_random_uuid(),
  prefix text not null check (prefix ~ '^[A-Z0-9-]{1,20}$'),
  quantity integer not null check (quantity between 1 and 1000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index access_code_batches_creator_idx on public.access_code_batches(created_by);
alter table public.access_code_batches enable row level security;
revoke all on public.access_code_batches from public, anon, authenticated;
grant select, insert on public.access_code_batches to service_role;
create policy access_code_batches_service on public.access_code_batches to service_role using (true) with check (true);

alter table public.access_codes
  add column coupon_type text check (coupon_type in ('campanha','presente','pessoal','lote','trial')),
  add column starts_at timestamptz,
  add column bound_email text,
  add column reason text check (reason in ('campanha','desculpas','parceiro','retencao','teste')),
  add column batch_id uuid references public.access_code_batches(id),
  add column archived_at timestamptz,
  add constraint access_codes_typed_rules check (
    coupon_type is null or (
      expires_at is not null and reason is not null and code ~ '^[A-Z0-9-]{4,32}$'
      and (starts_at is null or starts_at < expires_at)
      and ((coupon_type = 'trial') = (kind in ('trial','gift')))
      and (coupon_type <> 'campanha' or starts_at is not null)
      and (coupon_type not in ('presente','pessoal','lote') or max_uses is not distinct from 1)
      and ((coupon_type = 'lote') = (batch_id is not null))
      and ((coupon_type = 'pessoal') = (bound_email is not null))
      and (bound_email is null or (bound_email <> '' and bound_email = lower(trim(bound_email))))
    )
  );
create index access_codes_batch_idx on public.access_codes(batch_id);
alter table public.promotions add column archived_at timestamptz;

CREATE OR REPLACE FUNCTION public.reserve_access_coupon(
  p_reservation_id uuid,
  p_code_id uuid,
  p_user_id uuid,
  p_user_email text,
  p_product_type text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_coupon public.access_codes%ROWTYPE;
  v_email text := nullif(lower(btrim(p_user_email)), '');
  v_products text[];
  v_reservation_id uuid;
BEGIN
  IF p_reservation_id IS NULL OR p_user_id IS NULL OR p_product_type IS NULL
     OR p_product_type NOT IN ('nome_social', 'nome_bebe', 'nome_empresa') THEN
    RETURN NULL;
  END IF;

  -- Quem chegar depois espera o commit e conta a reserva do primeiro checkout.
  SELECT * INTO v_coupon
    FROM public.access_codes
    WHERE id = p_code_id AND kind = 'coupon'
    FOR UPDATE;

  IF NOT FOUND OR NOT v_coupon.is_active OR v_coupon.expires_at <= clock_timestamp()
     OR v_coupon.archived_at IS NOT NULL OR v_coupon.starts_at > clock_timestamp()
     OR (v_coupon.bound_email IS NOT NULL AND v_coupon.bound_email IS DISTINCT FROM v_email) THEN
    RETURN NULL;
  END IF;

  v_products := ARRAY(
    SELECT product
    FROM unnest(v_coupon.product_types) AS product
    WHERE product IN ('nome_social', 'nome_bebe', 'nome_empresa')
  );
  IF cardinality(v_products) > 0 AND NOT (p_product_type = ANY(v_products)) THEN
    RETURN NULL;
  END IF;

  IF p_user_id = ANY(v_coupon.excluded_user_ids) OR (
    v_coupon.new_customers_only AND EXISTS (
      SELECT 1 FROM public.subscriptions
      WHERE user_id = p_user_id AND refunded_at IS NULL
    )
  ) THEN
    RETURN NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.access_code_uses
    WHERE code_id = v_coupon.id
      AND (user_id = p_user_id OR (v_email IS NOT NULL AND lower(btrim(user_email)) = v_email))
  ) OR (
    v_coupon.max_uses IS NOT NULL AND (
      SELECT count(*) FROM public.access_code_uses WHERE code_id = v_coupon.id
    ) >= v_coupon.max_uses
  ) THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.access_code_uses (id, code_id, user_id, user_email, product_type, source)
  VALUES (p_reservation_id, v_coupon.id, p_user_id, v_email, p_product_type, 'reserved')
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_reservation_id;

  RETURN v_reservation_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_access_coupon(uuid, uuid, uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_access_coupon(uuid, uuid, uuid, text, text)
  TO service_role;

-- RESTRICT guards even a delete racing a webhook or an in-flight reservation.
alter table public.access_code_uses drop constraint access_code_uses_code_id_fkey,
  add constraint access_code_uses_code_id_fkey foreign key (code_id)
  references public.access_codes(id) on delete restrict;

create function public.guard_coupon_history() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.expires_at is null then
    raise exception 'Validade obrigatória' using errcode='23514';
  end if;
  if tg_op = 'UPDATE' and (new.code,new.kind,new.coupon_type,new.discount_type,new.discount_value)
    is distinct from (old.code,old.kind,old.coupon_type,old.discount_type,old.discount_value)
    and exists(select 1 from public.access_code_uses where code_id=old.id) then
    raise exception 'Duplique o código para mudar regras após o uso' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_coupon_history() from public, anon, authenticated;
grant execute on function public.guard_coupon_history() to service_role;
create trigger guard_coupon_history before insert or update on public.access_codes
for each row execute function public.guard_coupon_history();

create view public.access_codes_status with (security_invoker=true) as
select c.*, u.redemptions, case
  when archived_at is not null then 'archived'
  when expires_at <= now() then 'expired'
  when max_uses is not null and u.redemptions >= max_uses then 'exhausted'
  when not is_active then 'inactive'
  when starts_at > now() then 'scheduled'
  else 'active' end as state
from public.access_codes c cross join lateral (
  select count(*) as redemptions from public.access_code_uses where code_id=c.id and source <> 'reserved'
) u;
revoke all on public.access_codes_status from public, anon, authenticated;
grant select on public.access_codes_status to service_role;

create function public.create_coupon_batch(
  p_prefix text, p_quantity integer, p_actor uuid, p_products text[],
  p_discount_type text, p_discount_value integer, p_expires_at timestamptz,
  p_reason text, p_note text, p_starts_at timestamptz,
  p_excluded uuid[], p_new_only boolean
) returns setof public.access_codes language plpgsql security invoker set search_path='' as $$
declare
  v_batch uuid;
begin
  if p_expires_at <= now() or p_prefix !~ '^[A-HJ-NP-Z2-9-]{1,18}$' then
    raise exception 'Prefixo ou validade inválidos' using errcode='23514';
  end if;
  insert into public.access_code_batches(prefix,quantity,created_by)
    values(p_prefix,p_quantity,p_actor) returning id into v_batch;
  return query insert into public.access_codes(code,kind,coupon_type,reason,note,
    product_types,discount_type,discount_value,starts_at,expires_at,max_uses,
    created_by,batch_id,excluded_user_ids,new_customers_only)
  select p_prefix||'-'||translate(upper(left(replace(gen_random_uuid()::text,'-',''),12)),'01','XY'),
    'coupon','lote',p_reason,p_note,p_products,p_discount_type,p_discount_value,
    p_starts_at,p_expires_at,1,p_actor,v_batch,p_excluded,p_new_only from generate_series(1,p_quantity)
  returning *;
end;
$$;
revoke all on function public.create_coupon_batch(text,integer,uuid,text[],text,integer,timestamptz,text,text,timestamptz,uuid[],boolean) from public,anon,authenticated;
grant execute on function public.create_coupon_batch(text,integer,uuid,text[],text,integer,timestamptz,text,text,timestamptz,uuid[],boolean) to service_role;
