# Health check do Nome Magnético

- `GET /api/health` verifica se o processo HTTP responde. Retorna HTTP 200 sem consultar serviços externos.
- `GET /api/health?deep=1` verifica também uma leitura leve do Supabase, com limite de 3 segundos. Retorna HTTP 200 com `db: "ok"` e a latência em milissegundos, ou HTTP 503 com `status: "degraded"` e `db: "error"`.
- As respostas usam `Cache-Control: no-store`. Falhas na leitura são registradas no Sentry com `fluxo=health` e indicação de timeout. A resposta não contém detalhes da falha.

Use a verificação simples para o processo HTTP. Para um monitor que precisa detectar indisponibilidade do banco, aponte para a opção profunda depois do deploy.
