---
name: slate-codex
description: >
  Inicia ou retoma o Nome Magnético no Codex local ou no Codex Cloud.
  Use para preparar issue, worktree e PR, integrar a main para testes,
  escolher uma porta livre, iniciar npm run dev em sandbox e entregar o link de TESTE.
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

### Selecionar e iniciar automaticamente

Ao pedir para rodar, testar ou ver o sistema, execute este fluxo sem pedir ao usuário que escolha uma porta. Use a raiz da worktree de teste. A skill é acionada pela conversa e não instala um serviço permanente.

1. No Cloud consulte `cloud_environment.environment_status({})` a cada execução. Passe somente os campos `protocol`, `port` e `url` dos portais HTTP retornados para a máquina atual. Descarte portas reservadas ou destinadas a outros projetos. Nunca deduza a URL pela porta.
2. Antes de criar um processo, confira se o servidor da mesma worktree e versão já responde na origem desejada, com TESTE confirmado. Se estiver saudável, reutilize e valide. Preserve processos de outras tarefas.
3. Use o [iniciador](scripts/sandbox.mjs). Em Cloud com prévias, defina `PORTAIS` no shell com a lista JSON obtida no passo 1. Passe o JSON como um único argumento. Se houver proxy de saída, exporte `NODE_USE_ENV_PROXY=1`.

```bash
op run --env-file=.env.1password -- node .agents/skills/slate-codex/scripts/sandbox.mjs cloud "$PORTAIS"
```

- **Cloud** — o iniciador testa a 4329 quando cadastrada e depois as outras portas HTTP autorizadas. Usa a primeira livre, fixa a origem da aplicação e permite o hostname da prévia no Vite. Se todas estiverem ocupadas ou o servidor perder a porta durante o início, consulte o status novamente e reavalie os processos. Não encerre serviços alheios.
- **Local** — troque `cloud "$PORTAIS"` por `local`. Tente 4329 e depois uma porta livre atribuída pelo sistema, limitada a 127.0.0.1.
- **Cloud sem prévia utilizável** — use `desktop` no lugar de `cloud "$PORTAIS"` para teste interno. Para acesso pelo celular, solicite o cadastro do número da porta em Pré-visualizações HTTP e a aplicação nesta conversa. Quando o portal aparecer, reinicie apenas a própria instância temporária em modo cloud se necessário. O script não cadastra portas no painel.
- Com variáveis de TESTE já injetadas pela plataforma, execute a partir de `node` sem o prefixo do 1Password. O processo valida Supabase e Stripe antes de iniciar. O npm pula o hook predev que gravaria segredos em disco. Não salve comandos com credenciais de sessão para reinício automático.

## Validar e entregar

- Compare o número informado pelo iniciador com a porta efetiva do servidor. No Cloud HTTP confirme escuta em 0.0.0.0 e teste pelo IP não loopback com o Host do portal. Compartilhe somente a URL exata desse portal após confirmar o app. Diferencie a autenticação do portal do login da aplicação.
- Confira `/api/health?deep=1` com banco OK, home, rota solicitada, login e proteção de `/app` sem sessão. Teste o menu no navegador e confira erros do React. Um HTTP 200 sozinho não confirma interatividade.
- Localmente, forneça o link da máquina local. No Cloud, use a prévia HTTP autenticada configurada para a porta ou o encaminhamento SSH oferecido pelo Codex. Siga as instruções do runtime para host e origem. Sem prévia, abra no Desktop da nuvem e oriente como assumir o controle. O localhost da nuvem só funciona ali.
- Informe a máquina, branch, base, rota, resultados e integrações desativadas. Deixe o servidor ativo durante o teste. Revalide ao retomar a conversa.
- Para mudanças de código rode `npm test`, `npx astro check` e `npm run build`. Simulação de integração e build não autorizam merge, tag ou deploy. Mantenha o PR em rascunho conforme AGENTS.md.
