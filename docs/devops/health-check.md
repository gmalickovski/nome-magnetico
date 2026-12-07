# Health check do Nome Magnético

- `GET /api/health` verifica se o processo HTTP responde. Retorna HTTP 200 sem consultar serviços externos.
- `GET /api/health?deep=1` verifica também uma leitura leve do Supabase, com limite de 3 segundos. Retorna HTTP 200 com `db: "ok"` e a latência em milissegundos, ou HTTP 503 com `status: "degraded"` e `db: "error"`.
- As respostas usam `Cache-Control: no-store`. Falhas na leitura são registradas no Sentry com `fluxo=health` e indicação de timeout. A resposta não contém detalhes da falha.

Use a verificação simples para o processo HTTP. Para um monitor que precisa detectar indisponibilidade do banco, aponte para a opção profunda depois do deploy.

O processo guarda o resultado profundo por 30 segundos após o fim da leitura, inclusive em caso de falha. Chamadas que chegam durante a mesma leitura aguardam seu resultado (`cached: false`, `ageSeconds: 0`). Respostas reutilizadas trazem `cached: true` e a idade em segundos inteiros. O cabeçalho `no-store` continua valendo para clientes e proxies. O parâmetro `deep=0` retorna HTTP 400.

Cada processo registra no máximo uma falha no Sentry a cada cinco minutos. O próximo evento informa quantas leituras falharam com registro suprimido desde o evento anterior. O arquivo `ecosystem.config.cjs` configura dois workers PM2 em cluster. Cada worker mantém seu próprio cache, leitura em andamento e intervalo de registro. Reiniciar um worker zera seu estado. Os limites são por processo.

### Ativação e recuperação no deploy (DEV-428)

O job serializa os deploys e executa `scripts/deploy/activate.mjs` no diretório do aplicativo. São necessários Node 20+, PM2, dotenv, staging no mesmo sistema de arquivos, `client/`, `server/entry.mjs` e `RELEASE` no candidato. Se o dist anterior estiver incompleto ou sem saúde, o script avisa e prossegue com o candidato, preservando o anterior como backup. Um `dist.old` já existente bloqueia a operação para inspeção pelo Infra.

Depois do restart, cada janela de health dura até 60 s, em loopback na porta 4321, com tentativas a cada 5 s. Exige HTTP 200 e JSON com `db: "ok"`. O processo PM2 tem timeout de 30 s por comando. Em falha de promoção, restart, health ou `pm2 save` do candidato, o script preserva o candidato promovido em `deploy-failed-*/dist`, repõe o backup como `dist`, reinicia e verifica a saúde novamente. Depois de confirmar a saúde da versão restaurada, tenta salvar seu estado no PM2. O job falha mesmo com recuperação bem-sucedida. Se o save da versão restaurada falhar, o log informa a saúde confirmada e a persistência pendente. Antes de repetir uma recuperação incompleta, o Infra deve inspecionar o estado do PM2, as pastas preservadas e a saúde do banco. No primeiro deploy, sem backup, preserva o único dist. Em caso de interrupção, conferir os diretórios e os processos antes de liberar uma nova troca.

Se o restart do candidato ou do rollback acusar que o processo está ausente, o ativador confirma a ausência de `nome-magnetico` no `pm2 jlist` antes de usar `pm2 start` com o ecosystem. Outros erros de restart, timeout ou listagem inconclusiva fazem a etapa falhar. Se o candidato e a versão restaurada falharem no health, os dois artefatos são preservados e a tentativa termina antes de salvar o estado no PM2. Um backup incompleto fica preservado em `dist.old` para inspeção.

O escopo do rollback é o diretório dist. Dependências, startup, configuração do PM2 e banco têm recuperação própria. O backup só é descartado após health e `pm2 save` do candidato confirmados e o smoke de telemetria executado. Indisponibilidade do Sentry gera aviso.
