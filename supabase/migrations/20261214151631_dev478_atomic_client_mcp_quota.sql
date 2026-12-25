-- Draft for installations with client_mcp enabled. Apply after refund_blocked exists.
BEGIN;
CREATE OR REPLACE FUNCTION client_mcp.verify_client_access(
  p_token_hash TEXT,
  p_cost INTEGER DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, client_mcp
AS $$
DECLARE
  v_token RECORD;
  v_sub RECORD;
  v_new_used INTEGER;
BEGIN
  -- 1. Localizar o token ativo
  SELECT id, user_id, subscription_id, quota_limit, used_count, is_active, expires_at
  INTO v_token
  FROM client_mcp.client_tokens
  WHERE token_hash = lower(btrim(p_token_hash))
  FOR UPDATE;

  IF v_token.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Token não encontrado ou inválido');
  END IF;

  IF NOT v_token.is_active THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Token desativado');
  END IF;

  IF v_token.expires_at <= clock_timestamp() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Token expirado');
  END IF;

  -- 2. Verificar se a assinatura vinculada ainda é válida (se houver subscription vinculada)
  IF v_token.subscription_id IS NOT NULL THEN
    SELECT id, ends_at, refunded_at, refund_blocked, product_type
    INTO v_sub
    FROM public.subscriptions
    WHERE id = v_token.subscription_id
    FOR SHARE;

    IF v_sub.id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Assinatura vinculada não encontrada');
    END IF;

    IF v_sub.refund_blocked IS TRUE OR v_sub.refunded_at IS NOT NULL THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Compra cancelada por reembolso');
    END IF;

    IF v_sub.ends_at IS NOT NULL AND v_sub.ends_at <= clock_timestamp() THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Acesso da assinatura expirado');
    END IF;
  END IF;

  -- 3. Verificar cota disponível
  IF p_cost IS NULL OR p_cost < 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Custo inválido');
  END IF;
  IF p_cost > v_token.quota_limit - v_token.used_count THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Cota de uso excedida para este plano',
      'quota_limit', v_token.quota_limit,
      'used_count', v_token.used_count
    );
  END IF;

  -- 4. Debitar cota atomicamente
  UPDATE client_mcp.client_tokens
  SET used_count = used_count + p_cost
  WHERE id = v_token.id
  RETURNING used_count INTO v_new_used;

  RETURN jsonb_build_object(
    'ok', true,
    'user_id', v_token.user_id,
    'subscription_id', v_token.subscription_id,
    'quota_limit', v_token.quota_limit,
    'used_count', v_new_used,
    'remaining_quota', (v_token.quota_limit - v_new_used)
  );
END;
$$;
REVOKE ALL ON FUNCTION client_mcp.verify_client_access(text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION client_mcp.verify_client_access(text,integer) TO nm_client_mcp_bot;
COMMIT;
