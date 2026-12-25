-- Disposable PG17 only. Run from native-rehearsal.cjs.
BEGIN;
ALTER ROLE service_role BYPASSRLS;
DO $$
DECLARE
  relation regclass;
  privilege text;
BEGIN
  FOREACH relation IN ARRAY ARRAY['public.refund_state'::regclass,'public.refund_status_notice'::regclass] LOOP
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid=relation) THEN
      RAISE EXCEPTION 'RLS disabled on %', relation;
    END IF;
    FOREACH privilege IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] LOOP
      IF has_table_privilege('service_role',relation,privilege) <> (privilege = 'SELECT')
         OR has_table_privilege('anon',relation,privilege)
         OR has_table_privilege('authenticated',relation,privilege) THEN
        RAISE EXCEPTION 'unexpected privilege % on %', privilege, relation;
      END IF;
    END LOOP;
  END LOOP;
END $$;
SET LOCAL ROLE service_role;
DO $$ BEGIN
  IF has_function_privilege(current_user,'public.track_new_refund_contract()','EXECUTE')
     OR has_any_column_privilege(current_user,'public.refund_state','INSERT')
     OR has_column_privilege(current_user,'public.refund_state','intent','UPDATE')
     OR has_column_privilege(current_user,'public.refund_status_notice','revision','UPDATE')
     THEN RAISE EXCEPTION 'excessive privileges'; END IF;
END $$;
DO $$
DECLARE
  purchase uuid := gen_random_uuid();
BEGIN
  INSERT INTO public.subscriptions(id,payment_provider,stripe_payment_intent_id)
    VALUES(purchase,'stripe',purchase::text);
  IF public.apply_refund_observation(purchase,purchase::text,'ch-test',0,'full','{r}','{}') <> 'changed' THEN
    RAISE EXCEPTION 'full transition failed';
  END IF;
  UPDATE public.refund_status_notice SET confirmation='in_flight' WHERE contract_id=purchase;
  UPDATE public.refund_status_notice SET confirmation='sent' WHERE contract_id=purchase;
  IF public.apply_refund_observation(purchase,purchase::text,'ch-test',1,'failed','{}','{r}') <> 'changed'
     THEN RAISE EXCEPTION 'failure transition failed'; END IF;
  IF NOT EXISTS (SELECT FROM public.refund_status_notice WHERE contract_id=purchase AND correction='queued')
     OR NOT EXISTS (SELECT FROM public.subscriptions WHERE id=purchase AND refund_blocked IS FALSE)
     THEN RAISE EXCEPTION 'correction or access failed'; END IF;
  BEGIN
    DELETE FROM public.refund_status_notice WHERE contract_id=purchase;
    RAISE EXCEPTION 'unexpected DELETE';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
ROLLBACK;
