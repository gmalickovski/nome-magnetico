-- Requires 20261206110000_dev389_free_analysis_marketing_consent.
-- NULL also covers old opt-ins without proof of the exact address. Never infer it from email.
ALTER TABLE public.free_analyses_leads
  ADD COLUMN opt_in_email text,
  ADD CONSTRAINT free_analyses_leads_opt_in_email_check CHECK (
    opt_in_email IS NULL OR (
      opt_in IS TRUE
      AND opt_in_data IS NOT NULL AND isfinite(opt_in_data)
      AND opt_in_origem IS NOT DISTINCT FROM 'analise_gratuita_publica'
      AND nullif(btrim(opt_in_versao), '') IS NOT NULL
      AND length(opt_in_email) <= 254
      AND opt_in_email = lower(opt_in_email)
      AND opt_in_email ~ '^[^@[:space:]]+@[^@[:space:]]+$'
      -- Same key as normalizeEmailDedupKey, including multiple plus signs.
      AND email = split_part(split_part(opt_in_email, '@', 1), '+', 1)
                  || '@' || split_part(opt_in_email, '@', 2)
    )
  );

COMMENT ON COLUMN public.free_analyses_leads.opt_in_email IS
  'Endereço exato normalizado do aceite deste ID. NULL = sem prova de endereço. Não usar email como fallback.';
