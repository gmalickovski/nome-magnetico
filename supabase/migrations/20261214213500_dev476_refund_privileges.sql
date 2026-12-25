-- PG17. Clear inherited Supabase defaults, including MAINTAIN.
BEGIN;
REVOKE ALL ON TABLE public.refund_state, public.refund_status_notice FROM service_role;
REVOKE EXECUTE ON FUNCTION public.track_new_refund_contract() FROM service_role;
-- Only the SECURITY DEFINER insert trigger creates a contract.
GRANT SELECT, UPDATE (charge_id, revision, state, full_refunds)
  ON public.refund_state TO service_role;
-- The invoker RPC opens an episode. Its key cannot be rewritten.
GRANT SELECT, INSERT (contract_id, revision),
  UPDATE (failure_revision, superseded, confirmation, correction)
  ON public.refund_status_notice TO service_role;
COMMIT;
