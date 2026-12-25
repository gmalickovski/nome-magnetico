-- Disposable database only. This sink simulates an authenticated dispatch
-- receipt. It provides no evidence of final mailbox delivery.
CREATE SCHEMA dev476_local_sink;
CREATE TABLE dev476_local_sink.receipts (
  contract_id uuid NOT NULL,
  revision bigint NOT NULL,
  kind text NOT NULL,
  message text NOT NULL,
  PRIMARY KEY (contract_id, revision, kind)
);

CREATE FUNCTION dev476_local_sink.drain() RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE
  item record;
  kind_to_send text;
  total bigint := 0;
BEGIN
  FOR item IN SELECT * FROM public.refund_status_notice
      WHERE confirmation = 'queued' OR correction = 'queued'
      ORDER BY contract_id, revision FOR UPDATE SKIP LOCKED LOOP
    kind_to_send := CASE WHEN item.confirmation = 'queued' THEN 'confirmation' ELSE 'correction' END;
    EXECUTE format('UPDATE public.refund_status_notice SET %I = $1
      WHERE contract_id = $2 AND revision = $3 AND %I = $4', kind_to_send, kind_to_send)
      USING 'in_flight', item.contract_id, item.revision, 'queued';
    INSERT INTO dev476_local_sink.receipts VALUES (
      item.contract_id, item.revision, kind_to_send,
      CASE kind_to_send
        WHEN 'confirmation' THEN 'O provedor informou o processamento do reembolso integral. Confira o crédito no extrato. Se ele ainda não aparecer, fale com o suporte.'
        ELSE 'O provedor informou uma falha no reembolso comunicado anteriormente. Fale com o suporte para acompanhar a devolução.'
      END
    );
    EXECUTE format('UPDATE public.refund_status_notice SET %I = $1
      WHERE contract_id = $2 AND revision = $3', kind_to_send)
      USING 'sent', item.contract_id, item.revision;
    total := total + 1;
  END LOOP;
  RETURN total;
END $$;
