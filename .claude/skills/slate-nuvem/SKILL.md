---
name: slate-nuvem
description: >
  Versão do Slate para o Claude Code na nuvem (claude.ai/code, CLAUDE_CODE_REMOTE=true).
  Mesmo fluxo do Slate: issue no Linear, branch linear/, PR em rascunho, sincronização
  e fechamento sem merge. Troca o que a nuvem não tem: o GitHub entra pelo app Claude e
  pelo `gh api` (REST), sem MCP do forge; não há worktree nem `npm run env:1p`; os
  segredos vêm do ambiente `nome-magnetico`. Use no lugar do Slate quando
  CLAUDE_CODE_REMOTE=true. Gatilhos: /slate na nuvem, /slate-nuvem.
---

> **Agentes:** leia primeiro [`AGENTS.md`](../../../AGENTS.md) na raiz do repositório.

# Slate na nuvem

O fluxo é o do [Slate](../slate/SKILL.md). Esta skill lista só as trocas para o Claude Code na nuvem. Fora daqui, siga o Slate.

Confirme antes: `echo $CLAUDE_CODE_REMOTE` deve dar `true`. Se não der, use o Slate.

## O que muda na nuvem

| Slate | Na nuvem |
|---|---|
| MCP do GitHub obrigatório | Não se usa. O GitHub entra pelo app Claude instalado no repositório e pelo `gh api` (REST), já autenticados pela sessão. |
| `gh search`, `gh repo view`, `gh pr create/list/ready` | Recusados na nuvem. Use os equivalentes `gh api` abaixo. |
| Push de tag, criar referência | Bloqueados no GitHub nativo da nuvem (bug do proxy). Segunda opção: GitHub pelo Composio, só para a tag do deploy. Ver a skill `deploy-nome-magnetico`, passo 5. |
| Procurar e clonar o repositório | O repositório já está clonado na pasta de trabalho. Confirme com `git remote get-url origin`. |
| Worktree em `~/.agents/worktrees` | Não crie. O container já é isolado e descartável; trabalhe no próprio checkout. |
| `npm run env:1p` | Não rode: não há login do 1Password. Variáveis e segredos vêm do ambiente `nome-magnetico` (cofre TESTE), e o proxy injeta as chaves por host. |
| Commit vazio para abrir o draft | Abra o PR em rascunho junto com o primeiro commit da tarefa. |

## Conexões

1. **Linear:** o MCP do Linear responde nesta sessão (ex.: listar os times). Sem ele, pare.
2. **GitHub:** `gh api repos/<owner>/<repo> --jq '.permissions.push'` deve dar `true`. Se falhar, a correção é conectar o GitHub e instalar o app Claude no repositório em https://claude.ai/connect-github. Não instale MCP nem grave token.

## Início

1. Repositório: `git remote get-url origin`. Branch padrão: `gh api repos/<owner>/<repo> --jq .default_branch`.
2. `git fetch origin <branch-padrão>`. A base é `origin/<branch-padrão>`.
3. **Uma pergunta só**, com duas partes:
   - issue nova ou em andamento (como no Slate, passo 7);
   - confirmação de que a sessão pode publicar a branch `linear/<prefixo>-<numero>-<slug>`. A nuvem dá a cada sessão uma branch `claude/*` e só publica em outra com permissão explícita. Se a pessoa preferir, use a branch `claude/*` da sessão e cite a issue no título do PR.
4. Branch:

```shell
git checkout -b <branch> origin/<branch-padrão>
```

   Se a branch já existe no remoto (issue em andamento): `git fetch origin <branch> && git checkout -B <branch> FETCH_HEAD`.

5. PR existente da issue:

```shell
gh api "repos/<owner>/<repo>/pulls?state=open&head=<owner>:<branch>" --jq '.[] | "\(.number) \(.html_url)"'
gh api -X GET search/issues -f q='repo:<owner>/<repo> is:pr is:open <IDENTIFICADOR>' --jq '.items[] | "\(.number) \(.html_url)"'
```

   Se já houver PR aberto, não crie outro.

6. Sincronização: igual ao Slate (`git rev-list --left-right --count ...` e relato ao usuário).
7. Ambiente: o script do ambiente já rodou `npm ci`. Comandos Node que chamam APIs externas (`npm run dev`, `npm test`, scripts) precisam de `NODE_USE_ENV_PROXY=1`. A variável já está no ambiente; confira com `echo $NODE_USE_ENV_PROXY` e só passe na frente do comando se vier vazia. Sem ela, o `fetch` do Node ignora o proxy e as chaves não são injetadas. Detalhe em `docs/devops/ambiente-claude-nuvem.md`.

## Primeiro commit e PR em rascunho

```shell
git push -u origin <branch>
gh api repos/<owner>/<repo>/pulls \
  -f title="<IDENTIFICADOR> <título curto da issue>" \
  -f head="<branch>" -f base="<branch-padrão>" -F draft=true \
  -f body="Linear: <URL da issue>

Rascunho aberto pelo Slate. Commits de implementação virão nesta branch."
```

Em erro de rede no push, tente de novo até 4 vezes, com espera crescente. No Linear: anexe o link do PR e mova para **In Progress**.

O container é descartável: faça push antes de encerrar a sessão.

## Fechamento

1. Validação do repositório: `npm test`, `npx astro check`, `npm run build`.
2. Commit só dos arquivos da tarefa e push da mesma branch.
3. Tirar do rascunho:

```shell
gh api -X POST repos/<owner>/<repo>/pulls/<numero>/ccr/ready_for_review
```

   Título e corpo: `gh api -X PATCH repos/<owner>/<repo>/pulls/<numero> -f title=... -f body=...` com **Causa**, **Mudança**, **Testes rodados**, **Rollback** e link da issue.
4. Linear: igual ao Slate.
5. Sem merge e sem tag, salvo pedido explícito.
