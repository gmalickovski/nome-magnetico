-- DEV-362 · Banco de textos da numerologia (fase 1: estrutura).
-- Guarda só texto: cálculo e regras continuam no código. Uma linha por categoria + chave + público.
-- Acesso só pelo servidor (service_role). A carga é feita por `scripts/textos-sync.mts`.
-- Desenho: docs/architecture/dev-362-banco-de-textos.md

CREATE TABLE IF NOT EXISTS public.textos_numerologia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  categoria text NOT NULL,
  chave text NOT NULL,
  publico text NOT NULL,
  titulo text NOT NULL DEFAULT '',
  resumo text NOT NULL DEFAULT '',
  texto text NOT NULL DEFAULT '',
  blocos jsonb NOT NULL DEFAULT '{}'::jsonb,
  publicado boolean NOT NULL DEFAULT false,
  rascunho jsonb,
  versao integer NOT NULL DEFAULT 1,
  origem text NOT NULL DEFAULT 'novo',
  atualizado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT textos_numerologia_unico UNIQUE (categoria, chave, publico),
  CONSTRAINT textos_numerologia_categoria_check CHECK (categoria IN (
    'numero','destino','expressao','motivacao','impressao','missao','arquetipo','arcano','bloqueio',
    'licao_carmica','tendencia_oculta','debito_carmico','fases_crescimento','cores','triangulo')),
  CONSTRAINT textos_numerologia_publico_check CHECK (publico IN ('geral','bebe','artistico')),
  CONSTRAINT textos_numerologia_chave_check CHECK (chave ~ '^[a-z0-9_]{1,40}$'),
  CONSTRAINT textos_numerologia_origem_check CHECK (origem IN ('codigo','novo','base_vibraweb')),
  CONSTRAINT textos_numerologia_blocos_check CHECK (jsonb_typeof(blocos) = 'object'),
  CONSTRAINT textos_numerologia_rascunho_check CHECK (rascunho IS NULL OR jsonb_typeof(rascunho) = 'object')
);

CREATE INDEX IF NOT EXISTS textos_numerologia_atualizado_por_idx
  ON public.textos_numerologia (atualizado_por);

COMMENT ON TABLE public.textos_numerologia IS 'DEV-362: textos de significado por categoria, chave e público';
COMMENT ON COLUMN public.textos_numerologia.resumo IS 'Versão curta: cards, painel e legenda';
COMMENT ON COLUMN public.textos_numerologia.texto IS 'Versão completa: PDF';
COMMENT ON COLUMN public.textos_numerologia.blocos IS 'Partes com nome, quando o card tem mais de um trecho';
COMMENT ON COLUMN public.textos_numerologia.rascunho IS 'Edição ainda não publicada; não aparece no produto';
COMMENT ON COLUMN public.textos_numerologia.origem IS 'Controle interno; nunca vai para o cliente';

-- Histórico das versões publicadas, para voltar um texto.
CREATE TABLE IF NOT EXISTS public.textos_numerologia_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  texto_id uuid NOT NULL REFERENCES public.textos_numerologia(id) ON DELETE CASCADE,
  versao integer NOT NULL,
  conteudo jsonb NOT NULL,
  publicado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  publicado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT textos_numerologia_historico_unico UNIQUE (texto_id, versao)
);

-- A restrição única começa por texto_id e cobre essa FK.
CREATE INDEX IF NOT EXISTS textos_numerologia_historico_publicado_por_idx
  ON public.textos_numerologia_historico (publicado_por);

-- Versão e data: o conteúdo mudou, a versão sobe.
CREATE OR REPLACE FUNCTION public.textos_numerologia_antes_de_atualizar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF (NEW.titulo, NEW.resumo, NEW.texto, NEW.blocos) IS DISTINCT FROM (OLD.titulo, OLD.resumo, OLD.texto, OLD.blocos) THEN
    NEW.versao := OLD.versao + 1;
  ELSE
    NEW.versao := OLD.versao;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.textos_numerologia_guardar_historico()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.publicado THEN
    INSERT INTO public.textos_numerologia_historico (texto_id, versao, conteudo, publicado_por)
    VALUES (
      NEW.id,
      NEW.versao,
      jsonb_build_object('titulo', NEW.titulo, 'resumo', NEW.resumo, 'texto', NEW.texto, 'blocos', NEW.blocos),
      NEW.atualizado_por
    )
    ON CONFLICT (texto_id, versao) DO NOTHING;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS textos_numerologia_versao ON public.textos_numerologia;
CREATE TRIGGER textos_numerologia_versao
  BEFORE UPDATE ON public.textos_numerologia
  FOR EACH ROW EXECUTE FUNCTION public.textos_numerologia_antes_de_atualizar();

DROP TRIGGER IF EXISTS textos_numerologia_historico_registro ON public.textos_numerologia;
CREATE TRIGGER textos_numerologia_historico_registro
  AFTER INSERT OR UPDATE ON public.textos_numerologia
  FOR EACH ROW EXECUTE FUNCTION public.textos_numerologia_guardar_historico();

REVOKE ALL ON FUNCTION public.textos_numerologia_antes_de_atualizar() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.textos_numerologia_guardar_historico() FROM PUBLIC, anon, authenticated;

-- RLS obrigatório; sem política para anon e authenticated.
ALTER TABLE public.textos_numerologia ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.textos_numerologia_historico ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.textos_numerologia FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON public.textos_numerologia_historico FROM PUBLIC, anon, authenticated, service_role;

-- Sem DELETE: para tirar um texto do ar, despublicar. O histórico não se altera.
GRANT SELECT, INSERT, UPDATE ON public.textos_numerologia TO service_role;
GRANT SELECT, INSERT ON public.textos_numerologia_historico TO service_role;

DROP POLICY IF EXISTS textos_numerologia_service_all ON public.textos_numerologia;
CREATE POLICY textos_numerologia_service_all
  ON public.textos_numerologia FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS textos_numerologia_historico_service_all ON public.textos_numerologia_historico;
CREATE POLICY textos_numerologia_historico_service_all
  ON public.textos_numerologia_historico FOR ALL TO service_role USING (true) WITH CHECK (true);
