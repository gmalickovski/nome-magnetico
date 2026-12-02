-- DEV-365 + DEV-366: Suporte unificado (outbox durável, ledger de efeitos, threading Gmail/MIME, visibilidade e histórico do cliente)
-- Migration estritamente aditiva e idempotente. Aplicar primeiro em TESTE (kbqrkkltjvmxomrgsrbc).

-- 1. Evolução de public.support_tickets
ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS notion_page_id TEXT,
  ADD COLUMN IF NOT EXISTS slack_thread_ts TEXT,
  ADD COLUMN IF NOT EXISTS slack_channel_id TEXT,
  ADD COLUMN IF NOT EXISTS gmail_mailbox TEXT,
  ADD COLUMN IF NOT EXISTS mime_message_id TEXT,
  ADD COLUMN IF NOT EXISTS reopened_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reopen_count INTEGER NOT NULL DEFAULT 0;

UPDATE public.support_tickets t
SET last_message_at = COALESCE(
  (SELECT MAX(m.created_at) FROM public.support_messages m WHERE m.ticket_id = t.id),
  t.updated_at,
  t.created_at,
  now()
);

CREATE UNIQUE INDEX IF NOT EXISTS support_tickets_notion_page_id_uidx
  ON public.support_tickets (notion_page_id)
  WHERE notion_page_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS support_tickets_gmail_mailbox_msg_uidx
  ON public.support_tickets (gmail_mailbox, gmail_message_id)
  WHERE gmail_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS support_tickets_gmail_mailbox_thread_idx
  ON public.support_tickets (gmail_mailbox, gmail_thread_id)
  WHERE gmail_thread_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS support_tickets_user_last_msg_idx
  ON public.support_tickets (user_id, last_message_at DESC, id DESC)
  WHERE user_id IS NOT NULL;

-- 2. Evolução de public.support_messages
ALTER TABLE public.support_messages
  ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'public',
  ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'form',
  ADD COLUMN IF NOT EXISTS sender_type TEXT NOT NULL DEFAULT 'customer',
  ADD COLUMN IF NOT EXISTS delivery_status TEXT NOT NULL DEFAULT 'sent',
  ADD COLUMN IF NOT EXISTS gmail_message_id TEXT,
  ADD COLUMN IF NOT EXISTS gmail_thread_id TEXT,
  ADD COLUMN IF NOT EXISTS mime_message_id TEXT,
  ADD COLUMN IF NOT EXISTS in_reply_to TEXT,
  ADD COLUMN IF NOT EXISTS references_header TEXT,
  ADD COLUMN IF NOT EXISTS client_request_id TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'support_messages_visibility_check'
  ) THEN
    ALTER TABLE public.support_messages
      ADD CONSTRAINT support_messages_visibility_check
      CHECK (visibility IN ('public', 'internal'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'support_messages_channel_check'
  ) THEN
    ALTER TABLE public.support_messages
      ADD CONSTRAINT support_messages_channel_check
      CHECK (channel IN ('form', 'email', 'panel', 'system'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'support_messages_sender_type_check'
  ) THEN
    ALTER TABLE public.support_messages
      ADD CONSTRAINT support_messages_sender_type_check
      CHECK (sender_type IN ('customer', 'team', 'system'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'support_messages_delivery_status_check'
  ) THEN
    ALTER TABLE public.support_messages
      ADD CONSTRAINT support_messages_delivery_status_check
      CHECK (delivery_status IN ('pending', 'sent', 'uncertain', 'failed'));
  END IF;
END $$;

UPDATE public.support_messages
SET sender_type = 'team'
WHERE is_admin = true AND sender_type = 'customer';

CREATE UNIQUE INDEX IF NOT EXISTS support_messages_ticket_client_req_uidx
  ON public.support_messages (ticket_id, client_request_id)
  WHERE client_request_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS support_messages_gmail_message_id_uidx
  ON public.support_messages (gmail_message_id)
  WHERE gmail_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS support_messages_ticket_vis_created_idx
  ON public.support_messages (ticket_id, visibility, created_at DESC, id DESC);

-- Reforça RLS de leitura para garantir que mensagens internas nunca sejam visíveis ao cliente final
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'support_messages' AND policyname = 'messages_select'
  ) THEN
    ALTER POLICY "messages_select" ON public.support_messages
      USING (
        private.is_admin()
        OR (
          visibility = 'public'
          AND EXISTS (
            SELECT 1
            FROM public.support_tickets t
            WHERE t.id = support_messages.ticket_id
              AND t.user_id = (SELECT auth.uid())
          )
        )
      );
  ELSE
    CREATE POLICY "messages_select"
      ON public.support_messages FOR SELECT
      TO authenticated
      USING (
        private.is_admin()
        OR (
          visibility = 'public'
          AND EXISTS (
            SELECT 1
            FROM public.support_tickets t
            WHERE t.id = support_messages.ticket_id
              AND t.user_id = (SELECT auth.uid())
          )
        )
      );
  END IF;
END $$;

-- 3. Outbox durável para eventos do suporte -> n8n
CREATE TABLE IF NOT EXISTS public.support_outbox_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  event_version INTEGER NOT NULL DEFAULT 1,
  event_type TEXT NOT NULL CHECK (event_type IN ('support.ticket_created', 'support.customer_replied', 'support.ticket_reopened')),
  ticket_id UUID NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  message_id UUID REFERENCES public.support_messages(id) ON DELETE SET NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'uncertain', 'failed', 'dead_letter')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_retry_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_error TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS support_outbox_events_ticket_id_idx
  ON public.support_outbox_events (ticket_id);

CREATE INDEX IF NOT EXISTS support_outbox_events_message_id_idx
  ON public.support_outbox_events (message_id)
  WHERE message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS support_outbox_events_status_retry_idx
  ON public.support_outbox_events (status, next_retry_at)
  WHERE status IN ('pending', 'failed');

ALTER TABLE public.support_outbox_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.support_outbox_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.support_outbox_events TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'support_outbox_events' AND policyname = 'support_outbox_events_service_all'
  ) THEN
    CREATE POLICY "support_outbox_events_service_all"
      ON public.support_outbox_events FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

-- 4. Ledger atômico de efeitos externos (Notion, confirmação Gmail, Slack)
CREATE TABLE IF NOT EXISTS public.support_effect_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  effect_key TEXT NOT NULL UNIQUE,
  ticket_id UUID NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  effect_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'uncertain', 'failed')),
  provider_ref TEXT,
  destination TEXT,
  attempts INTEGER NOT NULL DEFAULT 1,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS support_effect_ledger_ticket_id_idx
  ON public.support_effect_ledger (ticket_id);

CREATE INDEX IF NOT EXISTS support_effect_ledger_ticket_type_idx
  ON public.support_effect_ledger (ticket_id, effect_type);

ALTER TABLE public.support_effect_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.support_effect_ledger FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.support_effect_ledger TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'support_effect_ledger' AND policyname = 'support_effect_ledger_service_all'
  ) THEN
    CREATE POLICY "support_effect_ledger_service_all"
      ON public.support_effect_ledger FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;
