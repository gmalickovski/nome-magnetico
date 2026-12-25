-- PostgreSQL descartável, após as duas migrations DEV-389. Só usa linhas sintéticas.
BEGIN;
CREATE TEMP TABLE dev389_leads (
  LIKE public.free_analyses_leads INCLUDING DEFAULTS INCLUDING CONSTRAINTS
) ON COMMIT DROP;

DO $$
DECLARE
  lead uuid;
  instante timestamptz := '2026-12-23T02:59:00Z';
  candidato record;
BEGIN
  INSERT INTO dev389_leads (email, nome_completo, data_nascimento, opt_in,
    opt_in_data, opt_in_origem, opt_in_versao, opt_in_email)
  VALUES ('pessoa@example.test', 'Pessoa Teste', '1990-01-01', true,
    instante, 'analise_gratuita_publica', 'analise-gratuita-email-v1', 'pessoa+teste@example.test')
  RETURNING id INTO lead;

  -- A consulta de prova exige o ID e o endereço exato, independentemente da ordem de entrega.
  IF NOT EXISTS (SELECT FROM dev389_leads WHERE id = lead AND opt_in IS TRUE
    AND opt_in_data = instante AND opt_in_email = 'pessoa+teste@example.test')
    OR EXISTS (SELECT FROM dev389_leads WHERE id = lead
      AND opt_in_email IN ('pessoa@example.test', 'pessoa+outro@example.test')) THEN
    RAISE EXCEPTION 'Prova vinculada ao endereço incorreto';
  END IF;

  FOR candidato IN SELECT * FROM (VALUES
    (false, NULL::timestamptz, 'analise_gratuita_publica', 'pessoa+teste@example.test'),
    (true, NULL, 'analise_gratuita_publica', 'pessoa+teste@example.test'),
    (true, 'infinity', 'analise_gratuita_publica', 'pessoa+teste@example.test'),
    (true, instante, 'cadastro', 'pessoa+teste@example.test'),
    (true, instante, 'analise_gratuita_publica', 'outra@example.test'),
    (true, instante, 'analise_gratuita_publica', 'pessoa+teste@outro.test')
  ) AS invalidos(aceite, data_aceite, origem, endereco)
  LOOP
    BEGIN
      UPDATE dev389_leads SET opt_in = candidato.aceite, opt_in_data = candidato.data_aceite,
        opt_in_origem = candidato.origem, opt_in_email = candidato.endereco WHERE id = lead;
      RAISE EXCEPTION 'Prova inválida aceita';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
  END LOOP;
END $$;
ROLLBACK;
