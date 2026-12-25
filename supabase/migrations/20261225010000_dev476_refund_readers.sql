-- DEV-476. Requires 033, 046, 053, DEV-121, DEV-253 and DEV-478.
-- Keep owners, ACL, function settings and unrelated financial/marketing fields.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog;

-- Patch only the specified fragments of existing functions. Never create a
-- missing SECURITY DEFINER function with the installer's default privileges.
DO $readers$
DECLARE
  patch record;
  target regprocedure;
  definition text;
BEGIN
  IF NOT EXISTS (
    SELECT FROM pg_class WHERE oid = 'public.user_status'::regclass
      AND relkind = 'v' AND reloptions && ARRAY['security_invoker=true','security_invoker=on']
  ) THEN
    RAISE EXCEPTION 'DEV-253 user_status invoker required';
  END IF;
  definition := pg_get_functiondef('client_mcp.verify_client_access(text,integer)'::regprocedure);
  IF strpos(definition, 'FOR UPDATE;') = 0 OR strpos(definition, 'FOR SHARE;') = 0
    OR strpos(definition, 'v_sub.refund_blocked IS TRUE') = 0 THEN
    RAISE EXCEPTION 'DEV-478 quota reader required';
  END IF;

  FOR patch IN SELECT * FROM (VALUES
    ('public.subscription_is_active(public.subscriptions)',
     'RETURN sub.ends_at > NOW();',
     'RETURN sub.refund_blocked IS NOT TRUE AND sub.refunded_at IS NULL
      AND sub.starts_at <= now() AND sub.ends_at > now();', 1),
    ('public.redeem_access_trial(text,uuid,text)',
     'AND product_type = ANY(v_products) AND ends_at > v_now;',
     'AND product_type = ANY(v_products)
    AND refund_blocked IS NOT TRUE AND refunded_at IS NULL
    AND starts_at <= v_now AND ends_at > v_now;', 1),
    ('support_faq.support_lookup_contact(text)',
     'JOIN matched_profiles mp ON mp.id = s.user_id',
     'JOIN canonical mp ON mp.id = s.user_id', 1),
    ('mcp_admin.get_lead_status(text)',
     'JOIN matched_profiles mp ON mp.id = s.user_id',
     'JOIN canonical_profile mp ON mp.id = s.user_id', 1),
    ('support_faq.support_lookup_contact(text)',
     'WHERE s.refunded_at IS NULL',
     'WHERE s.refunded_at IS NULL AND s.refund_blocked IS NOT TRUE AND s.starts_at <= now()', 1),
    ('mcp_admin.get_lead_status(text)',
     'WHERE s.refunded_at IS NULL',
     'WHERE s.refunded_at IS NULL AND s.refund_blocked IS NOT TRUE AND s.starts_at <= now()', 1),
    ('mcp_admin.get_lead_360(text)',
     'ORDER BY p.created_at ASC', 'ORDER BY p.created_at ASC, p.id ASC', 1),
    ('mcp_admin.get_lead_360(text)',
     's.ends_at > now() AND s.refunded_at IS NULL',
     's.starts_at <= now() AND s.ends_at > now() AND s.refunded_at IS NULL AND s.refund_blocked IS NOT TRUE', 2),
    ('client_mcp.verify_client_access(text,integer)',
     'WHERE id = v_token.subscription_id',
     'WHERE id = v_token.subscription_id AND user_id = v_token.user_id
      AND starts_at <= clock_timestamp()', 1)
  ) AS edits(signature, original, replacement, occurrences)
  LOOP
    target := patch.signature::regprocedure;
    definition := pg_get_functiondef(target);
    IF cardinality(string_to_array(definition, patch.original)) <> patch.occurrences + 1
       OR strpos(definition, patch.replacement) > 0 THEN
      RAISE EXCEPTION 'Unexpected definition of %', target;
    END IF;
    EXECUTE replace(definition, patch.original, patch.replacement);
  END LOOP;
END
$readers$;

-- 003 selected the old product name before 005 renamed it. Filter before
-- ordering, otherwise a blocked renewal can hide a valid shorter contract.
CREATE OR REPLACE VIEW public.user_status WITH (security_invoker=true) AS
SELECT p.id, p.email, p.nome, p.phone, p.avatar_url, p.role, p.app_source,
       p.last_login_at, p.created_at, p.updated_at,
       s.id AS subscription_id, s.product_type, s.starts_at AS subscription_starts_at,
       s.ends_at AS subscription_ends_at, s.amount_paid, s.id IS NOT NULL AS has_active_plan
FROM public.profiles p
LEFT JOIN LATERAL (
  SELECT sub.id, sub.product_type, sub.starts_at, sub.ends_at, sub.amount_paid
  FROM public.subscriptions sub
  WHERE sub.user_id = p.id AND sub.product_type IN ('nome_social', 'nome_magnetico')
    AND sub.refund_blocked IS NOT TRUE AND sub.refunded_at IS NULL
    AND sub.starts_at <= now() AND sub.ends_at > now()
  ORDER BY sub.ends_at DESC, sub.id
  LIMIT 1
) s ON true;
NOTIFY pgrst, 'reload schema';
COMMIT;
