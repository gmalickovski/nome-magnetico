-- DEV-365: Ingestão atômica de chamado novo por e-mail + claim/lease concorrente da outbox
-- Aplicar SOMENTE em TESTE (kbqrkkltjvmxomrgsrbc) antes da revisão e aprovação do PR.

-- 1. Abertura atômica por e-mail: dedupe + ticket + 1ª mensagem pública na mesma transação
CREATE OR REPLACE FUNCTION public.create_support_ticket_from_email_atomic(
  p_mailbox TEXT,
  p_gmail_message_id TEXT,
  p_gmail_thread_id TEXT,
  p_mime_message_id TEXT DEFAULT NULL,
  p_contact_email TEXT DEFAULT '',
  p_contact_name TEXT DEFAULT NULL,
  p_subject TEXT DEFAULT '',
  p_content TEXT DEFAULT '',
  p_received_at TIMESTAMPTZ DEFAULT now()
)
RETURNS TABLE (
  action TEXT,
  ticket_id UUID,
  ticket_number TEXT,
  message_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_mailbox TEXT;
  v_contact_email TEXT;
  v_contact_name TEXT;
  v_subject TEXT;
  v_occurred_at TIMESTAMPTZ;
  v_existing_ticket_id UUID;
  v_existing_ticket_number TEXT;
  v_existing_message_id UUID;
  v_ticket_id UUID;
  v_ticket_number TEXT;
  v_message_id UUID;
BEGIN
  v_mailbox := LOWER(TRIM(COALESCE(p_mailbox, '')));
  v_contact_email := LOWER(TRIM(COALESCE(p_contact_email, '')));
  v_contact_name := NULLIF(TRIM(COALESCE(p_contact_name, '')), '');
  v_subject := TRIM(COALESCE(p_subject, ''));
  v_occurred_at := COALESCE(p_received_at, now());

  IF v_mailbox = '' OR NULLIF(TRIM(COALESCE(p_gmail_message_id, '')), '') IS NULL THEN
    RAISE EXCEPTION 'support_email_ingest_invalid_input';
  END IF;

  IF p_content IS NULL THEN
    RAISE EXCEPTION 'support_email_ingest_null_content';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('support_email_ingest:' || v_mailbox || ':' || p_gmail_message_id));

  SELECT m.id, m.ticket_id INTO v_existing_message_id, v_existing_ticket_id
  FROM public.support_messages m
  WHERE m.gmail_message_id = p_gmail_message_id
  LIMIT 1;

  IF v_existing_ticket_id IS NOT NULL THEN
    SELECT t.ticket_number INTO v_existing_ticket_number
    FROM public.support_tickets t
    WHERE t.id = v_existing_ticket_id
    LIMIT 1;

    RETURN QUERY SELECT 'duplicate'::text, v_existing_ticket_id, v_existing_ticket_number, v_existing_message_id;
    RETURN;
  END IF;

  SELECT t.id, t.ticket_number INTO v_existing_ticket_id, v_existing_ticket_number
  FROM public.support_tickets t
  WHERE t.gmail_mailbox = v_mailbox
    AND t.gmail_message_id = p_gmail_message_id
  LIMIT 1;

  IF v_existing_ticket_id IS NOT NULL THEN
    SELECT m.id INTO v_existing_message_id
    FROM public.support_messages m
    WHERE m.ticket_id = v_existing_ticket_id
    ORDER BY m.created_at ASC, m.id ASC
    LIMIT 1;

    RETURN QUERY SELECT 'duplicate'::text, v_existing_ticket_id, v_existing_ticket_number, v_existing_message_id;
    RETURN;
  END IF;

  INSERT INTO public.support_tickets (
    subject,
    contact_email,
    contact_name,
    user_id,
    source,
    status,
    gmail_mailbox,
    gmail_message_id,
    gmail_thread_id,
    mime_message_id,
    last_message_at
  )
  VALUES (
    v_subject,
    v_contact_email,
    v_contact_name,
    NULL,
    'email',
    'open',
    v_mailbox,
    p_gmail_message_id,
    NULLIF(TRIM(COALESCE(p_gmail_thread_id, '')), ''),
    NULLIF(TRIM(COALESCE(p_mime_message_id, '')), ''),
    v_occurred_at
  )
  RETURNING public.support_tickets.id, public.support_tickets.ticket_number
  INTO v_ticket_id, v_ticket_number;

  INSERT INTO public.support_messages (
    ticket_id,
    author_id,
    is_admin,
    visibility,
    channel,
    sender_type,
    delivery_status,
    gmail_message_id,
    gmail_thread_id,
    mime_message_id,
    content,
    created_at
  )
  VALUES (
    v_ticket_id,
    NULL,
    false,
    'public',
    'email',
    'customer',
    'sent',
    p_gmail_message_id,
    NULLIF(TRIM(COALESCE(p_gmail_thread_id, '')), ''),
    NULLIF(TRIM(COALESCE(p_mime_message_id, '')), ''),
    p_content,
    v_occurred_at
  )
  RETURNING public.support_messages.id INTO v_message_id;

  RETURN QUERY SELECT 'created'::text, v_ticket_id, v_ticket_number, v_message_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_support_ticket_from_email_atomic(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_support_ticket_from_email_atomic(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ) TO service_role;

-- 2. Lease e claim atômico (FOR UPDATE SKIP LOCKED) para fila support_outbox_events
DO $$
DECLARE
  v_conname TEXT;
BEGIN
  FOR v_conname IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class r ON r.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = r.relnamespace
    WHERE n.nspname = 'public'
      AND r.relname = 'support_outbox_events'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.support_outbox_events DROP CONSTRAINT IF EXISTS %I', v_conname);
  END LOOP;
END $$;

ALTER TABLE public.support_outbox_events
  ADD CONSTRAINT support_outbox_events_status_check
  CHECK (status IN ('pending', 'processing', 'sent', 'uncertain', 'failed', 'dead_letter'));

ALTER TABLE public.support_outbox_events
  ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS locked_by TEXT,
  ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS support_outbox_events_processing_lease_idx
  ON public.support_outbox_events (lease_expires_at)
  WHERE status = 'processing';

CREATE OR REPLACE FUNCTION public.claim_support_outbox_events_atomic(
  p_limit INTEGER DEFAULT 25,
  p_event_id TEXT DEFAULT NULL,
  p_include_uncertain BOOLEAN DEFAULT false,
  p_worker_id TEXT DEFAULT 'outbox-replay',
  p_lease_seconds INTEGER DEFAULT 120
)
RETURNS SETOF public.support_outbox_events
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now TIMESTAMPTZ := now();
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 25), 1), 100);
  v_lease_secs INTEGER := LEAST(GREATEST(COALESCE(p_lease_seconds, 120), 5), 3600);
  v_worker TEXT := COALESCE(NULLIF(TRIM(COALESCE(p_worker_id, '')), ''), 'outbox-replay');
BEGIN
  IF p_event_id IS NOT NULL THEN
    RETURN QUERY
    WITH picked AS (
      SELECT o.id
      FROM public.support_outbox_events o
      WHERE o.event_id = p_event_id
        AND (
          o.status IN ('pending', 'failed')
          OR (COALESCE(p_include_uncertain, false) AND o.status = 'uncertain')
          OR (o.status = 'processing' AND (o.lease_expires_at IS NULL OR o.lease_expires_at <= v_now))
        )
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    UPDATE public.support_outbox_events o
    SET
      status = 'processing',
      locked_at = v_now,
      locked_by = v_worker,
      lease_expires_at = v_now + make_interval(secs => v_lease_secs),
      updated_at = v_now
    FROM picked
    WHERE o.id = picked.id
    RETURNING o.*;
    RETURN;
  END IF;

  RETURN QUERY
  WITH picked AS (
    SELECT o.id
    FROM public.support_outbox_events o
    WHERE (
      (o.status IN ('pending', 'failed') AND o.next_retry_at <= v_now)
      OR (o.status = 'processing' AND (o.lease_expires_at IS NULL OR o.lease_expires_at <= v_now))
    )
    ORDER BY o.created_at ASC, o.id ASC
    FOR UPDATE SKIP LOCKED
    LIMIT v_limit
  )
  UPDATE public.support_outbox_events o
  SET
    status = 'processing',
    locked_at = v_now,
    locked_by = v_worker,
    lease_expires_at = v_now + make_interval(secs => v_lease_secs),
    updated_at = v_now
  FROM picked
  WHERE o.id = picked.id
  RETURNING o.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_support_outbox_events_atomic(INTEGER, TEXT, BOOLEAN, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_support_outbox_events_atomic(INTEGER, TEXT, BOOLEAN, TEXT, INTEGER) TO service_role;
