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
