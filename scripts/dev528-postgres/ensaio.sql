-- Exclusivo do cluster descartável. Sem funções privilegiadas ou roles do Supabase.
CREATE ROLE mapa_leitura NOLOGIN;
CREATE ROLE mapa_geracao NOLOGIN IN ROLE mapa_leitura;
CREATE SCHEMA mapa_ensaio;
REVOKE ALL ON SCHEMA mapa_ensaio FROM PUBLIC;
GRANT USAGE ON SCHEMA mapa_ensaio TO mapa_leitura;

-- Uma identidade de conexão por principal do ensaio. Só o preparador cria vínculos.
CREATE TABLE mapa_ensaio.sessoes (
  login name PRIMARY KEY,
  tenant text NOT NULL,
  titular text NOT NULL
);
ALTER TABLE mapa_ensaio.sessoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY propria ON mapa_ensaio.sessoes FOR SELECT TO mapa_leitura
  USING (login = session_user);

CREATE TABLE mapa_ensaio.pacotes (
  tenant text NOT NULL,
  titular text NOT NULL,
  mapa text NOT NULL,
  versao bigint NOT NULL CHECK (versao > 0),
  pacote jsonb NOT NULL CHECK (jsonb_typeof(pacote) = 'object'),
  PRIMARY KEY (tenant, titular, mapa, versao)
);
CREATE TABLE mapa_ensaio.reservas (
  tenant text NOT NULL,
  titular text NOT NULL,
  mapa text NOT NULL,
  versao bigint NOT NULL,
  criada_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant, titular, mapa, versao),
  FOREIGN KEY (tenant, titular, mapa, versao) REFERENCES mapa_ensaio.pacotes
);
CREATE TABLE mapa_ensaio.retratos (
  tenant text NOT NULL,
  titular text NOT NULL,
  mapa text NOT NULL,
  versao bigint NOT NULL,
  retrato jsonb NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant, titular, mapa, versao),
  FOREIGN KEY (tenant, titular, mapa, versao) REFERENCES mapa_ensaio.reservas,
  CHECK ((jsonb_typeof(retrato->'versao') = 'number'
    AND (retrato->>'versao')::bigint = versao
    AND retrato->>'origem' IN ('simulado', 'fallback')
    AND jsonb_array_length(retrato->'paragrafos') = 4) IS TRUE)
);

ALTER TABLE mapa_ensaio.pacotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE mapa_ensaio.reservas ENABLE ROW LEVEL SECURITY;
ALTER TABLE mapa_ensaio.retratos ENABLE ROW LEVEL SECURITY;
CREATE POLICY proprio ON mapa_ensaio.pacotes FOR SELECT TO mapa_geracao
  USING ((tenant, titular) IN (SELECT tenant, titular FROM mapa_ensaio.sessoes));
CREATE POLICY propria ON mapa_ensaio.reservas TO mapa_geracao
  USING ((tenant, titular) IN (SELECT tenant, titular FROM mapa_ensaio.sessoes));
CREATE POLICY proprio ON mapa_ensaio.retratos FOR SELECT TO mapa_leitura
  USING ((tenant, titular) IN (SELECT tenant, titular FROM mapa_ensaio.sessoes));
CREATE POLICY gravar ON mapa_ensaio.retratos FOR INSERT TO mapa_geracao
  WITH CHECK ((tenant, titular) IN (SELECT tenant, titular FROM mapa_ensaio.sessoes));

GRANT SELECT ON mapa_ensaio.sessoes, mapa_ensaio.retratos TO mapa_leitura;
GRANT SELECT ON mapa_ensaio.pacotes, mapa_ensaio.reservas TO mapa_geracao;
GRANT INSERT (tenant, titular, mapa, versao) ON mapa_ensaio.reservas TO mapa_geracao;
GRANT INSERT (tenant, titular, mapa, versao, retrato) ON mapa_ensaio.retratos TO mapa_geracao;
