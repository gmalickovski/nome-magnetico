-- Snapshots editoriais privados. Nenhuma escrita em blog_posts.
BEGIN;
CREATE TABLE public.blog_reviewers (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);
CREATE TABLE public.blog_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  snapshot jsonb NOT NULL,
  submitted_by uuid NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, version)
);
CREATE TABLE public.blog_revision_approvals (
  revision_id uuid PRIMARY KEY REFERENCES public.blog_revisions(id),
  approved_by uuid NOT NULL,
  approved_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.blog_reviewers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_revision_approvals ENABLE ROW LEVEL SECURITY;
-- Sem policies para anon/authenticated. O servidor só lê; as duas escritas
-- passam exclusivamente pelas funções abaixo. O cadastro de revisores é humano.
REVOKE ALL ON public.blog_reviewers, public.blog_revisions, public.blog_revision_approvals
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.blog_reviewers, public.blog_revisions, public.blog_revision_approvals TO service_role;

-- Campo calculado do PostgREST, selecionado na mesma consulta que leu/salvou
-- o editor. Inclui capa, autoria editorial e campos alterados por outros fluxos.
CREATE FUNCTION public.blog_review_token(public.blog_posts)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' SET TimeZone = 'UTC'
AS $$ SELECT encode(sha256(convert_to(to_jsonb($1)::text, 'UTF8')), 'hex') $$;
REVOKE ALL ON FUNCTION public.blog_review_token(public.blog_posts) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.blog_review_token(public.blog_posts) TO service_role;

CREATE FUNCTION public.submit_blog_revision(p_post uuid, p_expected text, p_actor uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET TimeZone = 'UTC' AS $$
DECLARE
  draft public.blog_posts%ROWTYPE;
  last_revision public.blog_revisions%ROWTYPE;
  new_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_actor AND role = 'admin') THEN
    RAISE insufficient_privilege;
  END IF;
  SELECT * INTO draft FROM public.blog_posts WHERE id = p_post AND NOT is_published FOR UPDATE;
  IF NOT FOUND OR public.blog_review_token(draft) IS DISTINCT FROM p_expected THEN
    RAISE EXCEPTION 'draft changed' USING ERRCODE = '40001';
  END IF;
  SELECT * INTO last_revision FROM public.blog_revisions WHERE post_id = p_post ORDER BY version DESC LIMIT 1;
  IF FOUND AND last_revision.snapshot = to_jsonb(draft) THEN RETURN last_revision.id; END IF;
  INSERT INTO public.blog_revisions(post_id, version, snapshot, submitted_by)
    VALUES (p_post, coalesce(last_revision.version, 0) + 1, to_jsonb(draft), p_actor) RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;

CREATE FUNCTION public.approve_blog_revision(p_post uuid, p_revision uuid, p_actor uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET TimeZone = 'UTC' AS $$
DECLARE
  draft public.blog_posts%ROWTYPE;
  latest public.blog_revisions%ROWTYPE;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.blog_reviewers r JOIN public.profiles p ON p.id = r.user_id
    WHERE r.user_id = p_actor AND p.role = 'admin'
  ) THEN RAISE insufficient_privilege; END IF;
  SELECT * INTO draft FROM public.blog_posts WHERE id = p_post AND NOT is_published FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'draft changed' USING ERRCODE = '40001'; END IF;
  SELECT * INTO latest FROM public.blog_revisions WHERE post_id = p_post ORDER BY version DESC LIMIT 1;
  IF latest.id IS DISTINCT FROM p_revision OR latest.snapshot IS DISTINCT FROM to_jsonb(draft) THEN
    RAISE EXCEPTION 'revision changed' USING ERRCODE = '40001';
  END IF;
  -- Até a definição da política editorial, quem enviou não aprova a própria revisão.
  IF latest.submitted_by = p_actor THEN RAISE insufficient_privilege; END IF;
  INSERT INTO public.blog_revision_approvals(revision_id, approved_by)
    VALUES (p_revision, p_actor) ON CONFLICT (revision_id) DO NOTHING;
  RETURN p_revision;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_blog_revision(uuid,text,uuid),
  public.approve_blog_revision(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_blog_revision(uuid,text,uuid),
  public.approve_blog_revision(uuid,uuid,uuid) TO service_role;
-- A fila só oferece a versão mais recente que ainda coincide com o rascunho.
CREATE FUNCTION public.pending_blog_revisions()
RETURNS TABLE(post_id uuid, revision_id uuid, version integer, title text, submitted_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' SET TimeZone = 'UTC' AS $$
  SELECT p.id, r.id, r.version, p.title, r.submitted_at
  FROM public.blog_posts p
  CROSS JOIN LATERAL (
    SELECT v.* FROM public.blog_revisions v WHERE v.post_id = p.id ORDER BY v.version DESC LIMIT 1
  ) r
  WHERE NOT p.is_published AND r.snapshot = to_jsonb(p)
    AND NOT EXISTS (SELECT 1 FROM public.blog_revision_approvals a WHERE a.revision_id = r.id)
  ORDER BY r.submitted_at, r.id LIMIT 100
$$;
REVOKE ALL ON FUNCTION public.pending_blog_revisions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pending_blog_revisions() TO service_role;
COMMIT;
