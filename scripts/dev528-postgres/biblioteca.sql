-- Somente após ensaio.sql em cluster efêmero de teste.
CREATE ROLE escritor LOGIN IN ROLE mapa_geracao;
CREATE ROLE leitor LOGIN IN ROLE mapa_leitura;
CREATE ROLE terceiro LOGIN IN ROLE mapa_leitura;
INSERT INTO mapa_ensaio.sessoes VALUES
  ('escritor','demo','um'), ('leitor','demo','um'), ('terceiro','demo','dois');

CREATE POLICY pacote_local ON mapa_ensaio.pacotes FOR INSERT TO escritor
  WITH CHECK ((tenant, titular) IN (SELECT tenant, titular FROM mapa_ensaio.sessoes));
GRANT INSERT ON mapa_ensaio.pacotes TO escritor;

CREATE TABLE mapa_ensaio.biblioteca (
  tenant text NOT NULL,
  titular text NOT NULL,
  mapa text NOT NULL,
  versao bigint NOT NULL,
  snapshot jsonb NOT NULL,
  html text NOT NULL,
  pdf bytea NOT NULL,
  PRIMARY KEY (tenant, titular, mapa, versao),
  FOREIGN KEY (tenant, titular, mapa, versao) REFERENCES mapa_ensaio.retratos,
  CHECK (((snapshot->>'versao')::bigint = versao) IS TRUE)
);
ALTER TABLE mapa_ensaio.biblioteca ENABLE ROW LEVEL SECURITY;
CREATE POLICY titular ON mapa_ensaio.biblioteca FOR SELECT TO mapa_leitura
  USING ((tenant, titular) IN (SELECT tenant, titular FROM mapa_ensaio.sessoes));
CREATE POLICY confirmar ON mapa_ensaio.biblioteca FOR INSERT TO escritor
  WITH CHECK ((tenant, titular) IN (SELECT tenant, titular FROM mapa_ensaio.sessoes));
GRANT SELECT ON mapa_ensaio.biblioteca TO mapa_leitura;
GRANT INSERT ON mapa_ensaio.biblioteca TO escritor;
