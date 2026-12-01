-- DEV-365 + DEV-366: RPCs transacionais atômicas para abertura, correlação Gmail e resposta pelo painel
-- Aplicar SOMENTE em TESTE (kbqrkkltjvmxomrgsrbc) antes da revisão e aprovação dos PRs.

-- 1. Abertura atômica pelo formulário: ticket + 1ª mensagem pública + evento durável na outbox
CREATE OR REPLACE FUNCTION public.create_support_ticket_atomic(
  p_subject TEXT,
  p_contact_email TEXT,
  p_contact_name TEXT,
  p_user_id UUID,
  p_source TEXT,
  p_content TEXT,
  p_event_id TEXT DEFAULT NULL,
  p_event_data JSONB DEFAULT '{}'::jsonb
)
RETURNS TABLE (
  ticket_id UUID,
  ticket_number TEXT,
  message_id UUID,
  event_id TEXT,
  outbox_row_id UUID,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_ticket_id UUID;
  v_ticket_number TEXT;
  v_message_id UUID;
  v_created_at TIMESTAMPTZ;
  v_event_id TEXT;
  v_outbox_id UUID;
  v_payload JSONB;
  v_channel TEXT;
BEGIN
  v_channel := CASE WHEN p_source IN ('form', 'email', 'panel', 'system') THEN p_source ELSE 'form' END;

  INSERT INTO public.support_tickets (
    subject,
    contact_email,
    contact_name,
    user_id,
    source,
    status,
    last_message_at
  )
  VALUES (
    p_subject,
    LOWER(TRIM(COALESCE(p_contact_email, ''))),
    NULLIF(TRIM(COALESCE(p_contact_name, '')), ''),
    p_user_id,
    COALESCE(NULLIF(TRIM(COALESCE(p_source, '')), ''), 'form'),
    'open',
    now()
  )
  RETURNING public.support_tickets.id, public.support_tickets.ticket_number, public.support_tickets.created_at
  INTO v_ticket_id, v_ticket_number, v_created_at;

  INSERT INTO public.support_messages (
    ticket_id,
    author_id,
    is_admin,
    visibility,
    channel,
    sender_type,
    delivery_status,
    content,
    created_at
  )
  VALUES (
    v_ticket_id,
    p_user_id,
    false,
    'public',
    v_channel,
    'customer',
    'sent',
    p_content,
    v_created_at
  )
  RETURNING public.support_messages.id INTO v_message_id;

  v_event_id := COALESCE(NULLIF(TRIM(COALESCE(p_event_id, '')), ''), 'ticket_created:' || v_ticket_id::text);
  v_payload := jsonb_build_object(
    'eventVersion', 1,
    'eventId', v_event_id,
    'eventType', 'support.ticket_created',
    'ticketId', v_ticket_id,
    'messageId', v_message_id,
    'occurredAt', to_jsonb(v_created_at),
    'data', COALESCE(p_event_data, '{}'::jsonb) || jsonb_build_object('ticketNumber', COALESCE(v_ticket_number, ''))
  );

  INSERT INTO public.support_outbox_events (
    event_id,
    event_version,
    event_type,
    ticket_id,
    message_id,
    payload,
    status,
    attempts,
    max_attempts,
    next_retry_at
  )
  VALUES (
    v_event_id,
    1,
    'support.ticket_created',
    v_ticket_id,
    v_message_id,
    v_payload,
    'pending',
    0,
    5,
    v_created_at
  )
  ON CONFLICT ON CONSTRAINT support_outbox_events_event_id_key DO NOTHING
  RETURNING public.support_outbox_events.id INTO v_outbox_id;

  IF v_outbox_id IS NULL THEN
    SELECT o.id INTO v_outbox_id
    FROM public.support_outbox_events o
    WHERE o.event_id = v_event_id
    LIMIT 1;
  END IF;

  RETURN QUERY SELECT v_ticket_id, v_ticket_number, v_message_id, v_event_id, v_outbox_id, v_created_at;
END;
$$;

REVOKE ALL ON FUNCTION public.create_support_ticket_atomic(TEXT, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_support_ticket_atomic(TEXT, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, JSONB) TO service_role;

-- 2. Correlação atômica de retorno por e-mail: dedupe + mensagem + atualização/reabertura do ticket
CREATE OR REPLACE FUNCTION public.correlate_support_email_reply_atomic(
  p_ticket_id UUID,
  p_mailbox TEXT,
  p_gmail_message_id TEXT,
  p_gmail_thread_id TEXT,
  p_mime_message_id TEXT,
  p_in_reply_to TEXT,
  p_references_header TEXT,
  p_content TEXT,
  p_received_at TIMESTAMPTZ DEFAULT now()
)
RETURNS TABLE (
  action TEXT,
  ticket_id UUID,
  ticket_number TEXT,
  message_id UUID,
  reopened BOOLEAN,
  previous_status TEXT,
  notion_page_id TEXT,
  slack_thread_ts TEXT,
  slack_channel_id TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_ticket public.support_tickets%ROWTYPE;
  v_dup_msg_id UUID;
  v_msg_id UUID;
  v_should_reopen BOOLEAN;
  v_occurred_at TIMESTAMPTZ;
  v_now TIMESTAMPTZ := now();
BEGIN
  v_occurred_at := COALESCE(p_received_at, v_now);

  SELECT * INTO v_ticket
  FROM public.support_tickets t
  WHERE t.id = p_ticket_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'support_ticket_not_found';
  END IF;

  SELECT m.id INTO v_dup_msg_id
  FROM public.support_messages m
  WHERE m.gmail_message_id = p_gmail_message_id
  LIMIT 1;

  IF v_dup_msg_id IS NOT NULL THEN
    RETURN QUERY SELECT
      'duplicate'::text,
      v_ticket.id,
      v_ticket.ticket_number,
      v_dup_msg_id,
      false,
      v_ticket.status,
      v_ticket.notion_page_id,
      v_ticket.slack_thread_ts,
      v_ticket.slack_channel_id;
    RETURN;
  END IF;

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
    in_reply_to,
    references_header,
    content,
    created_at
  )
  VALUES (
    v_ticket.id,
    NULL,
    false,
    'public',
    'email',
    'customer',
    'sent',
    p_gmail_message_id,
    COALESCE(NULLIF(p_gmail_thread_id, ''), v_ticket.gmail_thread_id),
    NULLIF(p_mime_message_id, ''),
    NULLIF(p_in_reply_to, ''),
    NULLIF(p_references_header, ''),
    p_content,
    v_occurred_at
  )
  RETURNING public.support_messages.id INTO v_msg_id;

  v_should_reopen := v_ticket.status IN ('resolved', 'closed');

  UPDATE public.support_tickets
  SET
    last_message_at = GREATEST(COALESCE(public.support_tickets.last_message_at, v_occurred_at), v_occurred_at),
    updated_at = v_now,
    gmail_mailbox = COALESCE(public.support_tickets.gmail_mailbox, NULLIF(LOWER(TRIM(COALESCE(p_mailbox, ''))), '')),
    gmail_thread_id = COALESCE(public.support_tickets.gmail_thread_id, NULLIF(p_gmail_thread_id, '')),
    status = CASE WHEN v_should_reopen THEN 'open' ELSE public.support_tickets.status END,
    reopened_at = CASE WHEN v_should_reopen THEN v_now ELSE public.support_tickets.reopened_at END,
    reopen_count = CASE WHEN v_should_reopen THEN COALESCE(public.support_tickets.reopen_count, 0) + 1 ELSE COALESCE(public.support_tickets.reopen_count, 0) END,
    resolved_at = CASE WHEN v_should_reopen THEN NULL ELSE public.support_tickets.resolved_at END
  WHERE public.support_tickets.id = v_ticket.id;

  RETURN QUERY SELECT
    CASE WHEN v_should_reopen THEN 'reopened'::text ELSE 'appended'::text END,
    v_ticket.id,
    v_ticket.ticket_number,
    v_msg_id,
    v_should_reopen,
    v_ticket.status,
    v_ticket.notion_page_id,
    v_ticket.slack_thread_ts,
    v_ticket.slack_channel_id;
END;
$$;

REVOKE ALL ON FUNCTION public.correlate_support_email_reply_atomic(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.correlate_support_email_reply_atomic(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ) TO service_role;

-- 3. Resposta atômica pelo painel do cliente: mensagem + reabertura + outbox (com reparo idempotente)
CREATE OR REPLACE FUNCTION public.reply_customer_support_ticket_atomic(
  p_user_id UUID,
  p_ticket_id UUID,
  p_content TEXT,
  p_client_request_id TEXT
)
RETURNS TABLE (
  found BOOLEAN,
  duplicate BOOLEAN,
  reopened BOOLEAN,
  ticket_status TEXT,
  previous_status TEXT,
  message_id UUID,
  sender_type TEXT,
  channel TEXT,
  content TEXT,
  created_at TIMESTAMPTZ,
  event_id TEXT,
  outbox_row_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_ticket public.support_tickets%ROWTYPE;
  v_msg public.support_messages%ROWTYPE;
  v_duplicate BOOLEAN := false;
  v_should_reopen BOOLEAN := false;
  v_reopened BOOLEAN := false;
  v_next_status TEXT;
  v_event_id TEXT;
  v_event_type TEXT;
  v_outbox_id UUID;
  v_now TIMESTAMPTZ := now();
  v_payload JSONB;
BEGIN
  SELECT * INTO v_ticket
  FROM public.support_tickets t
  WHERE t.id = p_ticket_id AND t.user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT
      false, false, false, NULL::text, NULL::text, NULL::uuid, NULL::text, NULL::text, NULL::text, NULL::timestamptz, NULL::text, NULL::uuid;
    RETURN;
  END IF;

  SELECT * INTO v_msg
  FROM public.support_messages m
  WHERE m.ticket_id = p_ticket_id
    AND m.client_request_id = p_client_request_id
  LIMIT 1;

  IF FOUND THEN
    v_duplicate := true;
    v_should_reopen := v_ticket.status IN ('resolved', 'closed');
    v_reopened := v_should_reopen;
    v_next_status := CASE WHEN v_should_reopen THEN 'open' ELSE v_ticket.status END;

    IF v_should_reopen THEN
      UPDATE public.support_tickets
      SET
        status = 'open',
        reopened_at = COALESCE(public.support_tickets.reopened_at, v_now),
        reopen_count = COALESCE(public.support_tickets.reopen_count, 0) + 1,
        resolved_at = NULL,
        last_message_at = GREATEST(COALESCE(public.support_tickets.last_message_at, v_msg.created_at), v_msg.created_at),
        updated_at = v_now
      WHERE public.support_tickets.id = v_ticket.id;
    ELSE
      UPDATE public.support_tickets
      SET
        last_message_at = GREATEST(COALESCE(public.support_tickets.last_message_at, v_msg.created_at), v_msg.created_at),
        updated_at = v_now
      WHERE public.support_tickets.id = v_ticket.id;
    END IF;
  ELSE
    v_duplicate := false;
    v_should_reopen := v_ticket.status IN ('resolved', 'closed');
    v_reopened := v_should_reopen;
    v_next_status := CASE WHEN v_should_reopen THEN 'open' ELSE v_ticket.status END;

    INSERT INTO public.support_messages (
      ticket_id,
      author_id,
      is_admin,
      visibility,
      channel,
      sender_type,
      delivery_status,
      client_request_id,
      content,
      created_at
    )
    VALUES (
      v_ticket.id,
      p_user_id,
      false,
      'public',
      'panel',
      'customer',
      'sent',
      p_client_request_id,
      p_content,
      v_now
    )
    RETURNING * INTO v_msg;

    UPDATE public.support_tickets
    SET
      last_message_at = v_msg.created_at,
      updated_at = v_now,
      status = CASE WHEN v_should_reopen THEN 'open' ELSE public.support_tickets.status END,
      reopened_at = CASE WHEN v_should_reopen THEN v_now ELSE public.support_tickets.reopened_at END,
      reopen_count = CASE WHEN v_should_reopen THEN COALESCE(public.support_tickets.reopen_count, 0) + 1 ELSE COALESCE(public.support_tickets.reopen_count, 0) END,
      resolved_at = CASE WHEN v_should_reopen THEN NULL ELSE public.support_tickets.resolved_at END
    WHERE public.support_tickets.id = v_ticket.id;
  END IF;

  v_event_id := 'customer_reply:' || v_ticket.id::text || ':' || v_msg.id::text;
  v_event_type := CASE WHEN (v_reopened OR v_ticket.reopened_at >= v_msg.created_at) THEN 'support.ticket_reopened' ELSE 'support.customer_replied' END;

  v_payload := jsonb_build_object(
    'eventVersion', 1,
    'eventId', v_event_id,
    'eventType', v_event_type,
    'ticketId', v_ticket.id,
    'messageId', v_msg.id,
    'occurredAt', to_jsonb(v_msg.created_at),
    'data', jsonb_build_object(
      'ticketNumber', COALESCE(v_ticket.ticket_number, ''),
      'subject', v_ticket.subject,
      'channel', 'panel',
      'reopened', (v_event_type = 'support.ticket_reopened'),
      'previousStatus', v_ticket.status,
      'notionPageId', v_ticket.notion_page_id,
      'slackThreadTs', v_ticket.slack_thread_ts,
      'slackChannelId', v_ticket.slack_channel_id,
      'gmailThreadId', v_ticket.gmail_thread_id,
      'sendOpenConfirmation', false,
      'content', v_msg.content
    )
  );

  INSERT INTO public.support_outbox_events (
    event_id,
    event_version,
    event_type,
    ticket_id,
    message_id,
    payload,
    status,
    attempts,
    max_attempts,
    next_retry_at
  )
  VALUES (
    v_event_id,
    1,
    v_event_type,
    v_ticket.id,
    v_msg.id,
    v_payload,
    'pending',
    0,
    5,
    v_now
  )
  ON CONFLICT ON CONSTRAINT support_outbox_events_event_id_key DO NOTHING
  RETURNING public.support_outbox_events.id INTO v_outbox_id;

  IF v_outbox_id IS NULL THEN
    SELECT o.id INTO v_outbox_id
    FROM public.support_outbox_events o
    WHERE o.event_id = v_event_id
    LIMIT 1;
  END IF;

  RETURN QUERY SELECT
    true,
    v_duplicate,
    v_reopened,
    v_next_status,
    v_ticket.status,
    v_msg.id,
    v_msg.sender_type,
    v_msg.channel,
    v_msg.content,
    v_msg.created_at,
    v_event_id,
    v_outbox_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reply_customer_support_ticket_atomic(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reply_customer_support_ticket_atomic(UUID, UUID, TEXT, TEXT) TO service_role;
