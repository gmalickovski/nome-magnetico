-- Rows created before consent was recorded keep NULL. No historical consent is inferred.
-- Roll back the application first. Keep this evidence unless deletion is explicitly approved.
ALTER TABLE public.free_analyses_leads
  ADD COLUMN opt_in boolean,
  ADD COLUMN opt_in_data timestamptz,
  ADD COLUMN opt_in_origem text,
  ADD COLUMN opt_in_versao text,
  ADD COLUMN utm_source text,
  ADD COLUMN utm_medium text,
  ADD COLUMN utm_campaign text,
  ADD CONSTRAINT free_analyses_leads_marketing_consent_check CHECK (
    (
      opt_in IS NULL
      AND opt_in_data IS NULL
      AND opt_in_origem IS NULL
      AND opt_in_versao IS NULL
    )
    OR (
      opt_in IS NOT NULL
      AND opt_in_origem IS NOT NULL
      AND opt_in_versao IS NOT NULL
      AND (opt_in = (opt_in_data IS NOT NULL))
    )
  );
