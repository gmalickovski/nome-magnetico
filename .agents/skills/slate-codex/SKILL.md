---
name: slate-codex
description: >
  Inicia ou retoma o Nome Magnético no Codex local ou no Codex Cloud.
  Use para preparar issue, worktree e PR, integrar a main para testes,
  rodar npm run dev com credenciais de TESTE e abrir o sistema na máquina da conversa.
---

# Slate para Codex

Leia [AGENTS.md](../../../AGENTS.md) e siga o [Slate](../slate/SKILL.md) para conexões, issue, branch, PR e sincronização. Reaproveite decisões já confirmadas. Este guia substitui o passo de ambiente do Slate no Codex. As instruções de Claude Code remoto são exclusivas do Claude.

## Escolher a máquina

Confira o ambiente selecionado na conversa antes de iniciar processos. A ausência de `CLAUDE_CODE_REMOTE` não identifica um computador local. Nunca defina essa variável no Codex.

- **Codex local** — execute no computador conectado à conversa, em worktree separada. Use o 1Password CLI local com acesso de TESTE. Abra ou informe o endereço local confirmado pelo servidor.
- **Codex Cloud** — use o terminal da máquina Cloud selecionada. Consulte a skill `cloud-environment-runtime` e o status do ambiente. Confirme o acesso ao cofre de TESTE nessa máquina. Login local do 1Password e portas abertas no computador pessoal não se transferem para a nuvem.
- Se o usuário pedir outra máquina, confirme que ela está conectada. Explique qualquer indisponibilidade antes de substituir o ambiente solicitado.

## Integrar para teste

1. Confirme a ponta da main e do PR no GitHub. Faça `git fetch origin`. Em clone de branch única, busque também a branch do PR explicitamente e confira os SHAs. Compare quantos commits a branch está atrás e à frente.
2. Use a worktree da issue para desenvolver. Para simular integração, crie outra worktree isolada a partir de `origin/main`. Se a main já for ancestral da ponta do PR, o resultado é a árvore do próprio PR. Caso contrário, use `git merge-tree --write-tree origin/main <sha-do-pr>` e verifique conflitos antes de montar a árvore de teste. Não publique a integração. Informe se alterações locais ainda não estão no PR.
3. Rode `npm ci` na worktree de teste. Nunca copie o `.env` de outro checkout. Verifique se a porta está livre. Preserve servidores de outras tarefas.

## Executar o sistema completo

Antes da injeção, valide as referências de `.env.1password` pelo ID do cofre de TESTE e confirme em DEV-253 o destino de `nome_magnetico_teste`. Nunca imprima valores de chaves. Sem acesso de TESTE, indique a dependência ausente. Não use produção. Serviços opcionais sem configuração de teste ficam desligados.

Exemplo em Bash com 1Password autorizado e porta 4321 disponível. Ajuste a porta no endereço e no comando juntos. A opção do npm evita que o hook `predev` grave um arquivo com segredos já injetados em memória. Confira o hook ao atualizar a main.

```bash
op run --env-file=.env.1password -- bash -ec '
  unset OP_SERVICE_ACCOUNT_TOKEN OPENAI_API_KEY GROQ_API_KEY TYPESAFE_API_KEY N8N_WEBHOOK_SUPPORT
  [[ "$SUPABASE_URL" == https://kbqrkkltjvmxomrgsrbc.supabase.co &&
     "$PUBLIC_SUPABASE_URL" == "$SUPABASE_URL" &&
     -n "$SUPABASE_SERVICE_ROLE_KEY" && -n "$PUBLIC_SUPABASE_ANON_KEY" ]] || exit 42
  [[ "$STRIPE_SECRET_KEY" == sk_test_* &&
     "$STRIPE_PUBLISHABLE_KEY" == pk_test_* &&
     "$PUBLIC_STRIPE_PUBLISHABLE_KEY" == pk_test_* ]] || exit 43
  export NODE_ENV=development APP_ENV=development APP_URL=http://127.0.0.1:4321
  exec npm --ignore-scripts run dev -- --host 127.0.0.1 --port 4321
'
```

No Cloud com proxy de saída configurado, exporte `NODE_USE_ENV_PROXY=1` antes de iniciar o Node. Para variáveis de TESTE já injetadas pela plataforma, aplique as mesmas verificações dentro do processo sem o prefixo do 1Password. Não habilite chamadas pagas de IA sem autorização e teto de custo.

## Validar e entregar

- Confira a porta efetiva, `/api/health?deep=1` com banco OK, home, rota solicitada, login e proteção de `/app` sem sessão. Teste o menu no navegador e confira erros do React. Um HTTP 200 sozinho não confirma interatividade.
- Localmente, forneça o link da máquina local. No Cloud, use a prévia HTTP autenticada configurada para a porta ou o encaminhamento SSH oferecido pelo Codex. Siga as instruções do runtime para host e origem. Sem prévia, abra no Desktop da nuvem e oriente como assumir o controle. O localhost da nuvem só funciona ali.
- Informe a máquina, branch, base, rota, resultados e integrações desativadas. Deixe o servidor ativo durante o teste. Revalide ao retomar a conversa.
- Para mudanças de código rode `npm test`, `npx astro check` e `npm run build`. Simulação de integração e build não autorizam merge, tag ou deploy. Mantenha o PR em rascunho conforme AGENTS.md.
