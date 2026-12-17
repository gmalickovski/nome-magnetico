-- Draft for local rehearsal; no remote migration.
BEGIN;
ALTER TABLE public.subscriptions ADD COLUMN refund_blocked boolean;
CREATE TABLE public.refund_state (
  contract_id uuid PRIMARY KEY REFERENCES public.subscriptions(id) ON DELETE CASCADE,
  intent text UNIQUE NOT NULL, charge_id text UNIQUE,
  revision bigint NOT NULL DEFAULT 0, full_refunds text[] NOT NULL DEFAULT '{}',
  state text NOT NULL DEFAULT 'none' CHECK (state IN ('none','partial','pending','full','failed'))
);
CREATE TABLE public.refund_status_notice (
  contract_id uuid NOT NULL REFERENCES public.refund_state(contract_id) ON DELETE CASCADE,
  revision bigint NOT NULL,
  failure_revision bigint CHECK (failure_revision > revision),
  superseded boolean NOT NULL DEFAULT false,
  confirmation text NOT NULL DEFAULT 'queued',
  correction text NOT NULL DEFAULT 'waiting',
  CHECK (correction IN ('waiting','suppressed') OR
         (failure_revision IS NOT NULL AND confirmation IN ('sent','delivered'))),
  PRIMARY KEY (contract_id, revision)
);
-- One row per full-refund episode. Both the financial writer and the
-- transport update this row, so the failure/dispatch decision is serialized.
CREATE FUNCTION public.guard_refund_notice() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  channel text;
  previous text;
  requested text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.confirmation <> 'queued' OR NEW.correction <> 'waiting'
       OR NEW.failure_revision IS NOT NULL OR NEW.superseded THEN
      RAISE EXCEPTION 'invalid initial refund notice';
    END IF;
    RETURN NEW;
  END IF;
  IF (OLD.contract_id,OLD.revision) IS DISTINCT FROM (NEW.contract_id,NEW.revision)
     OR (OLD.superseded AND NOT NEW.superseded)
     OR (OLD.failure_revision IS NOT NULL AND OLD.failure_revision IS DISTINCT FROM NEW.failure_revision) THEN
    RAISE EXCEPTION 'immutable refund episode';
  END IF;
  FOREACH channel IN ARRAY ARRAY['confirmation','correction'] LOOP
    previous := to_jsonb(OLD)->>channel;
    requested := to_jsonb(NEW)->>channel;
    IF previous = requested THEN CONTINUE; END IF;
    IF previous = 'queued' AND requested = 'in_flight' AND NOT NEW.superseded
       AND (channel = 'correction' OR NEW.failure_revision IS NULL) THEN CONTINUE; END IF;
    -- Never retry an uncertain handoff on a timer. Resolve by the same key.
    IF previous = 'in_flight' AND requested IN ('unknown','accepted','sent','delivered','not_sent') THEN CONTINUE; END IF;
    IF previous = 'unknown' AND requested IN ('accepted','sent','delivered','not_sent') THEN CONTINUE; END IF;
    IF previous = 'accepted' AND requested IN ('sent','delivered','not_sent') THEN CONTINUE; END IF;
    IF previous = 'sent' AND requested = 'delivered' THEN CONTINUE; END IF;
    RAISE EXCEPTION 'invalid refund transport transition';
  END LOOP;
  IF NEW.superseded OR NEW.failure_revision IS NOT NULL THEN
    IF NEW.confirmation = 'queued' THEN NEW.confirmation := 'suppressed'; END IF;
    IF NEW.correction IN ('waiting','queued') THEN
      IF NEW.superseded OR NEW.confirmation IN ('suppressed','not_sent') THEN
        NEW.correction := 'suppressed';
      ELSIF NEW.confirmation IN ('sent','delivered') THEN
        NEW.correction := 'queued';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_refund_notice() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER refund_notice_transition BEFORE INSERT OR UPDATE ON public.refund_status_notice
FOR EACH ROW EXECUTE FUNCTION public.guard_refund_notice();

CREATE FUNCTION public.track_new_refund_contract() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF TG_WHEN = 'BEFORE' THEN
    NEW.refund_blocked := CASE WHEN NEW.payment_provider = 'stripe'
      AND NEW.stripe_payment_intent_id IS NOT NULL AND NEW.refunded_at IS NULL THEN false END;
  ELSE
    IF NEW.refund_blocked IS NOT NULL THEN
      INSERT INTO public.refund_state(contract_id,intent) VALUES (NEW.id,NEW.stripe_payment_intent_id);
    END IF;
    -- A linked successor owns the term from its known start date.
    -- Future stacked renewals retain the predecessor's remaining days.
    IF NEW.renewed_from IS NOT NULL AND NEW.refunded_at IS NULL
      AND NEW.starts_at IS NOT NULL AND NEW.ends_at > NEW.starts_at THEN
      UPDATE public.subscriptions
      SET ends_at = NEW.starts_at
      WHERE id = NEW.renewed_from AND id <> NEW.id AND user_id = NEW.user_id
        AND product_type = NEW.product_type AND refund_blocked IS NOT NULL
        AND ends_at > NEW.starts_at;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER refund_contract_before BEFORE INSERT ON public.subscriptions
FOR EACH ROW EXECUTE FUNCTION public.track_new_refund_contract();
CREATE TRIGGER refund_contract_after AFTER INSERT ON public.subscriptions
FOR EACH ROW EXECUTE FUNCTION public.track_new_refund_contract();
CREATE FUNCTION public.apply_refund_observation(target uuid, intent text, charge_id text,
                                  expected_revision bigint, observed text, succeeded_ids text[], failed_ids text[])
RETURNS text LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE current_row public.refund_state%ROWTYPE;
BEGIN
  SELECT r.* INTO current_row
    FROM public.refund_state r JOIN public.subscriptions c ON c.id = r.contract_id
    WHERE c.id = target AND c.stripe_payment_intent_id = $2 AND r.intent = $2 AND (r.charge_id IS NULL OR r.charge_id = $3)
      AND c.refund_blocked IS NOT NULL FOR UPDATE OF c, r;
  IF NOT FOUND THEN RETURN 'unattributed'; END IF;
  IF expected_revision IS DISTINCT FROM current_row.revision THEN RETURN 'refetch'; END IF;
  IF charge_id IS NULL OR charge_id = '' OR succeeded_ids IS NULL OR failed_ids IS NULL OR observed IS NULL OR
     array_position(succeeded_ids, NULL) IS NOT NULL OR array_position(failed_ids, NULL) IS NOT NULL OR
     succeeded_ids && failed_ids THEN RETURN 'unattributed'; END IF;
  IF observed = 'full' AND cardinality(succeeded_ids) = 0 THEN RETURN 'unattributed'; END IF;
  IF current_row.state = 'full' AND observed <> 'full'
    AND (observed <> 'failed' OR NOT (current_row.full_refunds && failed_ids)) THEN
    RETURN 'refetch';
  END IF;
  UPDATE public.refund_state SET charge_id = $3, revision = revision + 1, state = observed,
    full_refunds = CASE WHEN observed = 'full' THEN succeeded_ids ELSE '{}' END
    WHERE contract_id = target;
  UPDATE public.subscriptions SET refund_blocked = (observed = 'full') WHERE id = target AND refund_blocked IS DISTINCT FROM (observed = 'full');
  IF observed = current_row.state THEN RETURN 'unchanged'; END IF;
  IF observed = 'full' THEN
    UPDATE public.refund_status_notice SET superseded = true
      WHERE contract_id = target AND NOT superseded;
    INSERT INTO public.refund_status_notice(contract_id, revision)
      VALUES (target, expected_revision + 1);
  ELSIF observed = 'failed' AND current_row.state = 'full' THEN
    UPDATE public.refund_status_notice SET failure_revision = expected_revision + 1
      WHERE contract_id = target AND NOT superseded AND failure_revision IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'missing full refund notice'; END IF;
  END IF;
  RETURN 'changed';
END $$;

REVOKE ALL ON FUNCTION public.track_new_refund_contract() FROM PUBLIC, anon, authenticated;
ALTER TABLE public.refund_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refund_status_notice ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.refund_state,public.refund_status_notice FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.apply_refund_observation(uuid,text,text,bigint,text,text[],text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_refund_observation(uuid,text,text,bigint,text,text[],text[]) TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.refund_state,public.refund_status_notice TO service_role;
COMMIT;
