-- Minimal relations for the real reader bodies. Only on the disposable cluster.
CREATE SCHEMA auth;
CREATE SCHEMA support_faq;
CREATE SCHEMA mcp_admin;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE TABLE profiles(id uuid PRIMARY KEY, email text, nome text, phone text, avatar_url text, role text,
  app_source text, last_login_at timestamptz, created_at timestamptz DEFAULT now(), updated_at timestamptz,
  is_test boolean DEFAULT false, test_ends_at timestamptz);
CREATE TABLE subscriptions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
  product_type text NOT NULL, amount_paid int, currency text DEFAULT 'brl', starts_at timestamptz DEFAULT now(),
  ends_at timestamptz, created_at timestamptz DEFAULT now(), refunded_at timestamptz, refund_reason text,
  stripe_payment_intent_id text, payment_provider text, renewed_from uuid, stripe_session_id text, metadata jsonb);
CREATE TABLE analyses(id uuid, user_id uuid, product_type text, nome_completo text, score int, score_v3 int,
  status text, updated_at timestamptz, score_version text, parent_analysis_id uuid, opt_in boolean, opt_in_data timestamptz, created_at timestamptz);
CREATE TABLE analise_leads(email text, created_at timestamptz);
CREATE TABLE free_analyses_leads(id uuid, email text, status text, nome_completo text, pdf_path text,
  created_at timestamptz, completed_at timestamptz);
CREATE TABLE access_codes(id uuid DEFAULT gen_random_uuid(), code text, code_normalized text, kind text,
  is_active boolean, trial_days int, expires_at timestamptz, max_uses int, product_types text[], created_at timestamptz, starts_at timestamptz, archived_at timestamptz,
  bound_email text, excluded_user_ids uuid[], new_customers_only boolean);
CREATE TABLE access_code_uses(id uuid, code_id uuid, user_id uuid, user_email text, product_type text, source text);
CREATE TABLE trial_redemptions(user_id uuid, trial_code text, trial_days int, product_type text, source text);
INSERT INTO access_codes(code, code_normalized, kind, is_active, trial_days) VALUES ('DEMO','DEMO','trial',true,7);
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_profile ON profiles FOR SELECT TO authenticated
  USING (id = (current_setting('request.jwt.claims', true)::jsonb->>'sub')::uuid);
CREATE POLICY own_purchase ON subscriptions FOR SELECT TO authenticated
  USING (user_id = (current_setting('request.jwt.claims', true)::jsonb->>'sub')::uuid);
GRANT SELECT ON profiles, subscriptions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE ON SCHEMA support_faq TO support_bot;
GRANT USAGE ON SCHEMA mcp_admin TO nm_mcp_bot;
