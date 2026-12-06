-- DEV-367: Correlaciona e grava entradas Gmail em uma transação.
ALTER TABLE public.support_tickets
  ADD COLUMN previous_ticket_id uuid REFERENCES public.support_tickets(id) ON DELETE SET NULL;
CREATE INDEX support_tickets_previous_ticket_idx
  ON public.support_tickets (previous_ticket_id) WHERE previous_ticket_id IS NOT NULL;
CREATE INDEX support_messages_mime_message_idx
  ON public.support_messages (mime_message_id) WHERE mime_message_id IS NOT NULL;
CREATE INDEX support_tickets_mime_message_idx
  ON public.support_tickets (mime_message_id) WHERE mime_message_id IS NOT NULL;

CREATE TABLE public.support_gmail_intake_events (
  mailbox text NOT NULL,
  event_id text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('abertura', 'continuidade', 'abertura_apos_encerramento', 'revisao')),
  reason text,
  ticket_id uuid REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  message_id uuid REFERENCES public.support_messages(id) ON DELETE CASCADE,
  previous_status text,
  PRIMARY KEY (mailbox, event_id)
);
CREATE INDEX support_gmail_intake_events_ticket_idx
  ON public.support_gmail_intake_events (ticket_id) WHERE ticket_id IS NOT NULL;
CREATE INDEX support_gmail_intake_events_message_idx
  ON public.support_gmail_intake_events (message_id) WHERE message_id IS NOT NULL;
ALTER TABLE public.support_gmail_intake_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.support_gmail_intake_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.support_gmail_intake_events TO service_role;
CREATE POLICY support_gmail_intake_events_service_read ON public.support_gmail_intake_events
  FOR SELECT TO service_role USING (true);
CREATE POLICY support_gmail_intake_events_service_write ON public.support_gmail_intake_events
  FOR INSERT TO service_role WITH CHECK (true);

CREATE FUNCTION public.resolve_support_gmail_intake_atomic(
  p_event_id text,
  p_mailbox text,
  p_gmail_message_id text,
  p_gmail_thread_id text,
  p_mime_message_id text,
  p_in_reply_to text,
  p_references_header text,
  p_reference_ids text[],
  p_sender_email text,
  p_contact_name text,
  p_subject text,
  p_content text,
  p_received_at timestamptz,
  p_allow_opening boolean
)
RETURNS TABLE (
  decision text,
  reason text,
  replayed boolean,
  ticket_id uuid,
  ticket_number text,
  ticket_anterior text,
  message_id uuid,
  status text,
  previous_status text,
  user_id uuid,
  notion_page_id text,
  slack_thread_ts text,
  slack_channel_id text
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_event public.support_gmail_intake_events%ROWTYPE;
  v_ticket public.support_tickets%ROWTYPE;
  v_opening record;
  v_candidate_ids uuid[];
  v_existing_messages uuid[];
  v_replayed boolean;
  v_occurred_at timestamptz := COALESCE(p_received_at, now());
BEGIN
  -- O mesmo lock cobre chamadas com thread do Gmail ou somente referências MIME.
  PERFORM pg_advisory_xact_lock(hashtextextended('support_gmail_mailbox:' || p_mailbox, 0));
  -- O caminho legado de abertura usa o mesmo lock por ID do Gmail.
  PERFORM pg_advisory_xact_lock(hashtext('support_email_ingest:' || p_mailbox || ':' || p_gmail_message_id));

  SELECT e.* INTO v_event
  FROM public.support_gmail_intake_events e
  WHERE e.mailbox = p_mailbox AND e.event_id = p_event_id;
  v_replayed := FOUND;

  IF NOT v_replayed THEN
    -- Reconhece mensagens já gravadas pelo fluxo legado, inclusive reenvio via outra API.
    SELECT array_agg(m.id) INTO v_existing_messages
    FROM public.support_messages m
    JOIN public.support_tickets t ON t.id = m.ticket_id
    WHERE m.gmail_message_id = p_gmail_message_id
      OR (m.mime_message_id = p_mime_message_id AND t.gmail_mailbox = p_mailbox);

    IF cardinality(v_existing_messages) > 1 THEN
      v_event.reason := 'multiple_tickets_matched';
    ELSIF cardinality(v_existing_messages) = 1 THEN
      SELECT t.* INTO v_ticket
      FROM public.support_messages m
      JOIN public.support_tickets t ON t.id = m.ticket_id
      WHERE m.id = v_existing_messages[1]
        AND m.sender_type = 'customer'
        AND lower(trim(t.contact_email)) = p_sender_email
        AND t.gmail_mailbox = p_mailbox;
      IF v_ticket.id IS NULL THEN
        v_event.reason := 'unexpected_sender';
      ELSE
        v_replayed := true;
        v_event.ticket_id := v_ticket.id;
        v_event.message_id := v_existing_messages[1];
        v_event.decision := CASE
          WHEN NOT EXISTS (
            SELECT 1 FROM public.support_messages m WHERE m.id = v_event.message_id
              AND m.gmail_message_id = v_ticket.gmail_message_id
          ) THEN 'continuidade'
          WHEN v_ticket.previous_ticket_id IS NOT NULL THEN 'abertura_apos_encerramento'
          ELSE 'abertura'
        END;
      END IF;
    ELSE
      WITH RECURSIVE matches AS (
        SELECT t.id, t.previous_ticket_id
        FROM public.support_tickets t
        WHERE (t.gmail_mailbox = p_mailbox AND t.gmail_thread_id = p_gmail_thread_id)
          OR (
            (t.gmail_mailbox IS NULL OR t.gmail_mailbox = p_mailbox)
            AND (
              t.mime_message_id = ANY(p_reference_ids)
              OR t.id IN (
                SELECT m.ticket_id FROM public.support_messages m
                WHERE m.mime_message_id = ANY(p_reference_ids)
                  AND m.visibility = 'public' AND m.delivery_status = 'sent'
              )
            )
          )
      ), candidates AS (
        SELECT m.id, m.previous_ticket_id FROM matches m
        UNION
        SELECT t.id, t.previous_ticket_id
        FROM candidates c JOIN public.support_tickets t ON t.previous_ticket_id = c.id
        WHERE t.gmail_mailbox = p_mailbox
      )
      SELECT array_agg(c.id) INTO v_candidate_ids
      FROM candidates c
      WHERE NOT EXISTS (SELECT 1 FROM candidates child WHERE child.previous_ticket_id = c.id);

      IF cardinality(v_candidate_ids) > 1 THEN
        v_event.reason := 'multiple_tickets_matched';
      ELSIF cardinality(v_candidate_ids) = 1 THEN
        SELECT t.* INTO v_ticket FROM public.support_tickets t
        WHERE t.id = v_candidate_ids[1] FOR UPDATE;

        IF v_ticket.id IS NULL OR lower(trim(v_ticket.contact_email)) IS DISTINCT FROM p_sender_email THEN
          v_event.reason := 'unexpected_sender';
        ELSIF (v_ticket.gmail_mailbox IS NOT NULL AND v_ticket.gmail_mailbox <> p_mailbox)
           OR (v_ticket.gmail_thread_id IS NOT NULL AND p_gmail_thread_id IS NOT NULL
               AND v_ticket.gmail_thread_id <> p_gmail_thread_id) THEN
          v_event.reason := 'unconfirmed_reference';
        ELSE
          v_event.previous_status := v_ticket.status;
          v_event.decision := CASE WHEN v_ticket.status IN ('resolved', 'closed')
            THEN 'abertura_apos_encerramento' ELSE 'continuidade' END;
        END IF;
      ELSIF cardinality(p_reference_ids) > 0 THEN
        v_event.reason := 'unconfirmed_reference';
      ELSIF NOT p_allow_opening THEN
        RETURN QUERY SELECT 'unmatched'::text, NULL::text, false,
          NULL::uuid, NULL::text, NULL::text, NULL::uuid, NULL::text, NULL::text,
          NULL::uuid, NULL::text, NULL::text, NULL::text;
        RETURN;
      ELSE
        v_event.decision := 'abertura';
      END IF;

      IF v_event.decision IN ('abertura', 'abertura_apos_encerramento') THEN
        SELECT * INTO v_opening FROM public.create_support_ticket_from_email_atomic(
          p_mailbox, p_gmail_message_id, COALESCE(p_gmail_thread_id, v_ticket.gmail_thread_id),
          p_mime_message_id, p_sender_email, p_contact_name, COALESCE(p_subject, v_ticket.subject),
          p_content, v_occurred_at
        );
        IF v_opening.action IS DISTINCT FROM 'created' THEN
          v_event.reason := 'unconfirmed_reference';
        ELSE
          v_event.ticket_id := v_opening.ticket_id;
          v_event.message_id := v_opening.message_id;
          IF v_event.decision = 'abertura_apos_encerramento' THEN
            UPDATE public.support_tickets t SET previous_ticket_id = v_ticket.id
            WHERE t.id = v_event.ticket_id;
            UPDATE public.support_messages m
            SET in_reply_to = p_in_reply_to, references_header = p_references_header
            WHERE m.id = v_event.message_id;
          END IF;
        END IF;
      ELSIF v_event.decision = 'continuidade' THEN
        v_event.ticket_id := v_ticket.id;
        INSERT INTO public.support_messages (
          ticket_id, is_admin, visibility, channel, sender_type, delivery_status,
          gmail_message_id, gmail_thread_id, mime_message_id, in_reply_to, references_header, content, created_at
        ) VALUES (
          v_ticket.id, false, 'public', 'email', 'customer', 'sent',
          p_gmail_message_id, COALESCE(p_gmail_thread_id, v_ticket.gmail_thread_id),
          p_mime_message_id, p_in_reply_to, p_references_header, p_content, v_occurred_at
        ) RETURNING id INTO v_event.message_id;

        UPDATE public.support_tickets t SET
          gmail_mailbox = COALESCE(t.gmail_mailbox, p_mailbox),
          gmail_thread_id = COALESCE(t.gmail_thread_id, p_gmail_thread_id),
          last_message_at = GREATEST(t.last_message_at, v_occurred_at),
          updated_at = now()
        WHERE t.id = v_ticket.id;
      END IF;
    END IF;

    IF v_event.reason IS NOT NULL THEN
      v_event.decision := 'revisao';
    END IF;

    INSERT INTO public.support_gmail_intake_events (mailbox, event_id, decision, reason, ticket_id, message_id, previous_status)
    VALUES (p_mailbox, p_event_id, v_event.decision, v_event.reason,
            v_event.ticket_id, v_event.message_id, v_event.previous_status);
  END IF;

  IF v_event.ticket_id IS NOT NULL THEN
    SELECT t.* INTO v_ticket FROM public.support_tickets t WHERE t.id = v_event.ticket_id;
    IF lower(trim(v_ticket.contact_email)) IS DISTINCT FROM p_sender_email
       OR v_ticket.gmail_mailbox IS DISTINCT FROM p_mailbox THEN
      RETURN QUERY SELECT 'revisao'::text, 'unexpected_sender'::text, v_replayed,
        NULL::uuid, NULL::text, NULL::text, NULL::uuid, NULL::text, NULL::text,
        NULL::uuid, NULL::text, NULL::text, NULL::text;
      RETURN;
    END IF;
  ELSE
    v_ticket := NULL;
  END IF;

  RETURN QUERY SELECT v_event.decision, v_event.reason, v_replayed, v_ticket.id,
    v_ticket.ticket_number, (SELECT t.ticket_number FROM public.support_tickets t WHERE t.id = v_ticket.previous_ticket_id),
    v_event.message_id, v_ticket.status, v_event.previous_status, v_ticket.user_id,
    v_ticket.notion_page_id, v_ticket.slack_thread_ts, v_ticket.slack_channel_id;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_support_gmail_intake_atomic(
  text, text, text, text, text, text, text, text[], text, text, text, text, timestamptz, boolean
) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_support_gmail_intake_atomic(
  text, text, text, text, text, text, text, text[], text, text, text, text, timestamptz, boolean
) TO service_role;

-- A tentativa individual também respeita a janela de backoff, inclusive após duplo clique.
CREATE OR REPLACE FUNCTION public.claim_support_outbox_events_atomic(
  p_limit integer DEFAULT 25,
  p_event_id text DEFAULT NULL,
  p_include_uncertain boolean DEFAULT false,
  p_worker_id text DEFAULT 'outbox-replay',
  p_lease_seconds integer DEFAULT 120
)
RETURNS SETOF public.support_outbox_events
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH picked AS (
    SELECT o.id
    FROM public.support_outbox_events o
    WHERE (p_event_id IS NULL OR o.event_id = p_event_id)
      AND (
        (o.status IN ('pending', 'failed') AND o.next_retry_at <= now())
        OR (p_event_id IS NOT NULL AND p_include_uncertain AND o.status = 'uncertain')
        OR (o.status = 'processing' AND (o.lease_expires_at IS NULL OR o.lease_expires_at <= now()))
      )
    ORDER BY o.created_at, o.id
    LIMIT CASE WHEN p_event_id IS NULL THEN LEAST(GREATEST(COALESCE(p_limit, 25), 1), 100) ELSE 1 END
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.support_outbox_events o
  SET status = 'processing', locked_at = now(),
      locked_by = COALESCE(NULLIF(trim(p_worker_id), ''), 'outbox-replay'),
      lease_expires_at = now() + make_interval(secs => LEAST(GREATEST(COALESCE(p_lease_seconds, 120), 15), 3600)),
      updated_at = now()
  FROM picked
  WHERE o.id = picked.id
  RETURNING o.*;
$$;

REVOKE ALL ON FUNCTION public.claim_support_outbox_events_atomic(integer, text, boolean, text, integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_support_outbox_events_atomic(integer, text, boolean, text, integer)
  TO service_role;
