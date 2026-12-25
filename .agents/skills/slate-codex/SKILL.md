---
name: slate-codex
description: >
  Inicia ou retoma o Nome Magnético no Codex local ou no Codex Cloud.
  Use para preparar issue, worktree e PR, integrar a main para testes,
  revisar páginas por prints na nuvem e executar npm run dev no PC para navegação local.
---

# Slate para Codex

Leia [AGENTS.md](../../../AGENTS.md) e siga o [Slate](../slate/SKILL.md) para conexões, issue, branch, PR e sincronização. Reaproveite decisões já confirmadas. Este guia substitui o passo de ambiente do Slate no Codex. As instruções de Claude Code remoto são exclusivas do Claude.

## Escolher a máquina

Confira o ambiente selecionado na conversa antes de iniciar processos. A ausência de `CLAUDE_CODE_REMOTE` não identifica um computador local. Nunca defina essa variável no Codex.

- **Codex local** — execute no computador conectado à conversa, em worktree separada. Use o 1Password CLI local com acesso de TESTE. Abra ou informe o endereço local confirmado pelo servidor.
- **Codex Cloud** — use o terminal da máquina Cloud selecionada. Para revisão visual, siga o fluxo de prints abaixo. Confirme o acesso ao cofre de TESTE nessa máquina. Login local do 1Password e portas abertas no computador pessoal não se transferem para a nuvem.
- Se o usuário pedir outra máquina, confirme que ela está conectada. Explique qualquer indisponibilidade antes de substituir o ambiente solicitado.

## Integrar para teste

1. Confirme a ponta da main e do PR no GitHub. Faça `git fetch origin`. Em clone de branch única, busque também a branch do PR explicitamente e confira os SHAs. Compare quantos commits a branch está atrás e à frente.
2. Use a worktree da issue para desenvolver. Para simular integração, crie outra worktree isolada a partir de `origin/main`. Se a main já for ancestral da ponta do PR, o resultado é a árvore do próprio PR. Caso contrário, use `git merge-tree --write-tree origin/main <sha-do-pr>` e verifique conflitos antes de montar a árvore de teste. Não publique a integração. Informe se alterações locais ainda não estão no PR.
3. Rode `npm ci` na worktree de teste. Nunca copie o `.env` de outro checkout. Verifique se a porta está livre. Preserve servidores de outras tarefas.

## Executar o sistema completo

Antes da injeção, valide as referências de `.env.1password` pelo ID do cofre de TESTE e confirme em DEV-253 o destino de `nome_magnetico_teste`. Nunca imprima valores de chaves. Sem acesso de TESTE, indique a dependência ausente. Não use produção. Serviços opcionais sem configuração de teste ficam desligados.

### Fluxo padrão de revisão

1. **Na nuvem**, implemente na branch da issue. A cada página ou conjunto relacionado pronto, envie na conversa prints reais da versão em execução para aprovação. Inclua celular (390 px) e desktop (1440 px), a página completa e detalhes dos estados relevantes. Role até o fim antes de capturar para carregar conteúdo e animações. Confira se há cortes ou áreas vazias. Use exemplos fictícios e guarde os arquivos fora do repositório.
2. Identifique as páginas e o que mudou. Peça aprovação ou ajustes e recapture as partes alteradas. Continue as implementações independentes. Não peça ao usuário que configure portas, acesse um portal ou assuma o Desktop para aprovar o visual.
3. **Após concluir as implementações e obter aprovação visual**, valide e envie os commits pendentes ao GitHub. Reaproveite o PR em rascunho da issue, atualize os testes e informe branch, SHA, PR e rotas para a conversa local. Se já existir um rascunho, preserve-o. A aprovação visual não autoriza merge, tag ou deploy.
4. **Em outra conversa, no Codex local**, quando o usuário pedir para navegar, abra o projeto em `C:\Dev\nome-magnetico`, busque a branch do PR e confira o SHA aprovado. Crie ou reutilize uma worktree isolada em `C:\Dev\worktrees\nome-magnetico\<issue>`. Preserve o checkout principal e alterações locais. Inicie o sistema completo no Windows e abra a rota solicitada no navegador do próprio PC. Uma conversa Cloud não tem acesso automático ao disco do PC.

### Iniciar na máquina da conversa

Reutilize um servidor saudável da mesma worktree e versão com TESTE confirmado. Caso contrário, na raiz da worktree use o [iniciador](scripts/sandbox.mjs), que executa `npm run dev` com uma porta livre, preferindo 4329 em loopback. Preserve os demais processos.

```sh
op run --env-file=.env.1password -- node .agents/skills/slate-codex/scripts/sandbox.mjs local
```

Na nuvem, troque `local` por `desktop` para capturar as telas internamente. Se houver proxy de saída, defina `NODE_USE_ENV_PROXY=1`. O iniciador valida Supabase e Stripe e evita que o hook predev grave segredos em disco. Não guarde credenciais em comandos de reinício.

Somente se o usuário solicitar prévia hospedada, consulte o runtime do Cloud e o status do ambiente. Use o modo `cloud` seguido da lista JSON de portais HTTP autorizados como argumento único. Verifique porta, host e origem antes de entregar a URL fornecida pela plataforma.

## Validar e entregar

- Compare o número informado pelo iniciador com a porta efetiva do servidor. Apenas para prévia hospedada, confirme escuta em 0.0.0.0 e teste pelo IP não loopback com o Host do portal. Compartilhe somente a URL exata desse portal após confirmar o app. Diferencie a autenticação do portal do login da aplicação.
- Confira `/api/health?deep=1` com banco OK, home, rota solicitada, login e proteção de `/app` sem sessão. Teste o menu no navegador e confira erros do React. Um HTTP 200 sozinho não confirma interatividade.
- Na nuvem entregue os prints. No PC, forneça o link local validado e mantenha o servidor ativo para navegação.
- Informe a máquina, branch, base, rota, resultados e integrações desativadas. Deixe o servidor ativo durante o teste. Revalide ao retomar a conversa.
- Para mudanças de código rode `npm test`, `npx astro check` e `npm run build`. Simulação de integração e build não autorizam merge, tag ou deploy. Mantenha o PR em rascunho conforme AGENTS.md.
