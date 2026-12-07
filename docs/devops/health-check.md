# Health check do Nome Magnético

- `GET /api/health` verifica se o processo HTTP responde. Retorna HTTP 200 sem consultar serviços externos.
- `GET /api/health?deep=1` verifica também uma leitura leve do Supabase, com limite de 3 segundos. Retorna HTTP 200 com `db: "ok"` e a latência em milissegundos, ou HTTP 503 com `status: "degraded"` e `db: "error"`.
- As respostas usam `Cache-Control: no-store`. Falhas na leitura são registradas no Sentry com `fluxo=health` e indicação de timeout. A resposta não contém detalhes da falha.

Use a verificação simples para o processo HTTP. Para um monitor que precisa detectar indisponibilidade do banco, aponte para a opção profunda depois do deploy.

O processo guarda o resultado profundo por 30 segundos após o fim da leitura, inclusive em caso de falha. Chamadas que chegam durante a mesma leitura aguardam seu resultado (`cached: false`, `ageSeconds: 0`). Respostas reutilizadas trazem `cached: true` e a idade em segundos inteiros. O cabeçalho `no-store` continua valendo para clientes e proxies. O parâmetro `deep=0` retorna HTTP 400.

Cada processo registra no máximo uma falha no Sentry a cada cinco minutos. O próximo evento informa quantas leituras falharam com registro suprimido desde o evento anterior. O arquivo `ecosystem.config.cjs` configura dois workers PM2 em cluster. Cada worker mantém seu próprio cache, leitura em andamento e intervalo de registro. Reiniciar um worker zera seu estado. Os limites são por processo.
