# Rascunhos no painel do blog

No host admin, entre com uma sessão de staff e abra **Blog** pelo menu. Use **Novo rascunho** para preencher título, slug, resumo e conteúdo em Markdown. **Salvar rascunho** grava a versão que **Abrir prévia salva** mostra em outra aba. Depois de editar, salve novamente para abrir a nova prévia. A lista tem busca por título e filtro por situação. Publicações aparecem para consulta na lista.

Quando duas pessoas editam a mesma versão, quem salvar depois recebe uma mensagem de conflito. Copie as alterações que deseja preservar, descarte a edição local e reabra o rascunho para conferir a versão salva.

A primeira etapa da DEV-394 termina na prévia privada. O fluxo de revisão com autoria, a aprovação da versão exata, publicação e agendamento dependem da próxima etapa. O endpoint legado tem consumidores e permissões anteriores. A introdução de identidades de agentes depende do inventário dessa via.

## Reproduzir com fixtures locais

Use uma worktree limpa, Node 22+, Python com Playwright e Chromium. O serviço de fixture em memória começa com 13 artigos e atende apenas em loopback. Use as três sessões de terminal abaixo a partir da raiz do repositório.

1. Inicie a fixture com `python scripts/blog/teste-admin/fixture.py`.
2. Construa e inicie o servidor com as variáveis fictícias deste bloco. A URL pública é incorporada no build.

   ```sh
   export PUBLIC_SUPABASE_URL=http://127.0.0.1:4395
   export SUPABASE_URL=$PUBLIC_SUPABASE_URL
   export PUBLIC_SUPABASE_ANON_KEY=fixture-anon
   export SUPABASE_SERVICE_ROLE_KEY=fixture-server
   npm ci
   npm run build
   HOST=127.0.0.1 PORT=4394 node dist/server/entry.mjs
   ```

3. Rode `python scripts/blog/teste-admin/smoke.py`. Se necessário, indique o executável do Chromium em `CHROMIUM_BIN`. O teste percorre o editor e a prévia em 390 e 1440 px, verifica acessos negados e consulta as URLs públicas. As quatro capturas ficam em `/tmp/dev394-*.png`. Encerre os dois servidores ao terminar.

Para reverter o código, reverta o commit da DEV-394. Esta etapa usa o esquema existente.

## Revisão editorial · segunda etapa empilhada sobre o PR #279

Esta etapa está em rascunho para revisão técnica. A migration versionada foi preparada para bancos descartáveis. A lista de revisores nasce vazia. Uma implantação futura depende de autorização separada para o banco e da designação de contas humanas de staff. A interface não cadastra revisores.

1. No editor, salve o rascunho e escolha **Enviar versão salva para revisão**. Um novo envio do mesmo conteúdo salvo reutiliza a revisão. Se a linha tiver mudado desde a leitura, reabra o rascunho antes de enviar.
2. Na tela **Blog**, escolha **Ver fila de revisão**. Ela traz até 100 versões atuais aguardando aprovação, começando pela mais antiga. Um rascunho editado sai da fila até o envio da nova versão.
3. Abra a versão, confira a prévia e os campos salvos. **Aprovar esta versão** só aparece para outro revisor humano designado, com sessão de staff e identidade distinta de quem enviou a revisão. A aprovação registra a conta e a data. O artigo continua privado.
4. O histórico do editor conserva as versões anteriores, com autoria de envio e aprovação. A autoria editorial do artigo fica no conteúdo da versão. Uma alteração posterior exige novo envio e nova aprovação.

A submissão compara o SHA-256 da linha completa lida pelo editor. Submissão e aprovação bloqueiam a linha do rascunho na transação. A aprovação compara a versão enviada, a última revisão e o conteúdo atual, inclusive capa e metadados. O histórico guarda snapshots e aprovações em tabelas separadas. Para conservar a trilha mesmo após remoção pelo CMS legado, o identificador de origem no histórico não tem exclusão em cascata.

### Reproduzir a segunda etapa

`npm test` inclui o teste da migration em PostgreSQL isolado com PGlite. Para o fluxo de navegador, siga a configuração de build e as portas da primeira etapa, trocando a fixture por `node scripts/blog/teste-revisoes/fixture.mjs` e o smoke por `python scripts/blog/teste-revisoes/smoke.py`. A fixture simula Auth e o transporte HTTP em loopback e executa as funções SQL reais em memória. O navegador usa sessões separadas para editor e revisor em 390 e 1440 px.

**Rollback de aplicação:** voltar ao código do #279. Manter as tabelas privadas preserva a trilha. Para descartar uma fixture, encerre o processo. A remoção de histórico em banco persistente exigiria decisão e backup próprios.
