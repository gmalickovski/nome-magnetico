# AGENTS.md

Fonte única para agentes IA (**Cursor**, **Antigravity**, Codex e similares) neste repositório.

- Arquitetura e regras detalhadas: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Referência canônica extendida: [`CLAUDE.md`](CLAUDE.md)
- Antigravity / Gemini: [`GEMINI.md`](GEMINI.md)

## Fonte vigente e inicialização (18/12/2026)

O **Notion é a porta de entrada e a fonte vigente** de produto, marca e workflow. Este repositório guarda o resumo operacional para o agente trabalhar offline; em conflito, vale o Notion:

- Arquitetura do produto e da marca: https://app.notion.com/p/43ae245f84b581c38a59d531c422188c
- Copy e direção visual das páginas: https://app.notion.com/p/43ae245f84b5817fb46eea74ecc3913c
- Design system mesclado (fonte visual única): https://app.notion.com/p/423e245f84b581df9664c5f2ae1d0759
- Skill de inicialização: `.agents/skills/studio-mlk-nome-magnetico-inicializacao/SKILL.md` (cópia idêntica em `.claude/skills/`)

Promessa: **"Seu nome pode estar travando seu potencial. Harmonize e atraia coisas boas."** Uma promessa em quatro momentos, sem canibalização: **Análise da Essência** (Descobrir, diagnóstico; tag "gratuita" em pílula dourada na página, CTAs mantêm "Análise gratuita"), **Harmonização Magnética** (Agir: Meu nome atual, Nome artístico, Nome do bebê; R$ 98 registrado), **Mapa Magnético** (Conhecer, avulso R$ 147 avulso com acesso permanente ao PDF/biblioteca, sem renovação (combo com Harmonização R$ 197 só proposta), em breve/lista de espera), **Meu Ciclo** (Acompanhar, assinatura em piloto, só mensal; R$ 24,90/mês é hipótese; anual só na produção R$ 249/ano (equiv. R$ 20,75/mês), "2 meses grátis" (paga 10, usa 12)) e **Nome Magnético Pro** (Atender, B2B, plano único R$ 119/mês cheio, fundador R$ 97/mês travado enquanto mantiver, clientes ilimitados, white-label completo (logo/capa/cores/textos), harmonização + mapa; créditos 20/mês em proposta (mapa 2, harmonização 1, extra avulso com valor a definir), anual "2 meses grátis" (paga 10, usa 12) R$ 1.190/ano (equiv. R$ 99,17/mês), fundador R$ 970/ano (equiv. R$ 80,83/mês), teste 7 dias com cartão e limite/marca d'água, MCP adicional futuro fora do base). "Nome Social" está aposentado como rótulo público e continua só como termo interno/código legado (`nome_social`); Nome da empresa é futuro e **não se anuncia nem vende** enquanto não existir. Mapa/Meu Ciclo/Pro ainda não estão implementados neste código: não descrever como disponíveis.

Ambientes da conta (arquitetura aprovada, a implementar): **Minha área** (pessoal) × **Área profissional** (Pro), uma conta só. A cada login o sistema analisa os acessos ativos: só Pro abre direto a Área profissional; só produto pessoal abre direto a Minha área; os dois lados abrem tela com cards para escolher o ambiente; nenhum lado cai na Minha área em descoberta. Botão de trocar de ambiente só aparece com os dois lados ativos. A Minha área é um hub de cards grandes por produto (aprovado em 20/12/2026), com dock mobile e sidebar desktop dinâmicos por contexto, dados-base de uma pessoa por conta e ligação entre produtos: [`docs/architecture/area-do-cliente-navegacao.md`](docs/architecture/area-do-cliente-navegacao.md) e seção correspondente na arquitetura do Notion (fonte vigente).

Workflow: **ideia/plano no Notion; Linear só quando dividido em implementação**.

Mapa Magnético (conclusão híbrida aprovada em 20/12/2026, a implementar): pacote fechado determinístico + IA só costurando 4–5 parágrafos, snapshot versionado e fallback de template: [`docs/architecture/mapa-magnetico.md`](docs/architecture/mapa-magnetico.md) e arquitetura do Notion (fonte vigente).

Estrutura de páginas fechada (19/12/2026): Home `/` como resumo da marca-mãe em dourado/escuro (cor de produto só contida no card/seção dele); Harmonização em **página única** `/harmonizacao` com âncoras `#meu-nome-atual`, `#nome-artistico`, `#nome-do-bebe`; landings `/mapa-magnetico`, `/meu-ciclo`, `/pro` e `/analise-gratuita`. Logos por produto (finais em 20/12/2026, linguagem dos círculos vazados dourados): Análise da Essência = onda em "A" coral `#FF7A66` (cor padrão de destaque da página dela) com círculo vazado no fim; Harmonização = assinatura dourada com círculo vazado; Mapa = onda em degradê com 3 círculos vazados; Meu Ciclo = anel roxo engrossando até a seta, um único círculo vazado dourado maior no começo da linha com recorte côncavo na ponta inicial (forma nova aprovada em 20/12/2026); Pro = bússola petróleo com traços tipo relógio e círculo vazado no Norte. **Aprovado por Guilherme em 19/12/2026** (símbolos, cor petróleo do Pro, rotas/estrutura, copy Parte 2B e hero da Home recomendado no Notion); pendente só metodologia da Cláudia (preços do Mapa e do Pro fechados em 20/12/2026; Meu Ciclo hipótese do piloto). Blueprint, dashboards, cards e handoff: [`docs/architecture/paginas-produtos-simbolos.md`](docs/architecture/paginas-produtos-simbolos.md) e Notion (Parte 2A do copy/visual, seção 6A do design system, handoff na arquitetura). **Regra de aplicação dos logos (19/12/2026, atualizada em 20/12/2026):** cada um dos cinco produtos é identificado pelo seu logo em página, card, dock, post e peça; nome ao lado é o padrão, nome abaixo para espaços estreitos, só símbolo em dock/avatar; cor do produto sobre fundo escuro, dourado monocromático na Home/uso neutro, preto sobre fundo claro, branco/cinza só onde a aplicação pedir; o logo geral continua o oficial da marca. SVGs finais em [`docs/assets/logos-produtos/`](docs/assets/logos-produtos/README.md); regra completa no `DESIGN.md` seção 8. Papéis: Guilherme decide, Cláudia valida metodologia, Farofa (Muse) marketing/UX/operação, Cleiton (GPT) implementação. Bots antigos encerrados não recebem tarefa nem entram em registro novo.

## Projeto

**Nome Magnético** — SaaS de numerologia cabalística (análise de nome, bloqueios, harmonização).  
**Stack:** Astro 5 SSR, React islands, Tailwind CSS, Supabase Cloud, Stripe.  
**Marca:** “Astro” é só o framework; nunca na UI, copy ou nomes de produto.

## Comandos

```bash
npm ci
npm run dev
npm test
npm run build
npm run preview
npx astro check
```

Validação mínima quando a mudança tocar TS/Astro/frontend/backend/build: `npm test`, `npx astro check` e `npm run build`.

## Segredos e Variáveis de Ambiente (1Password CLI `op`)

- **Nunca** criar ou versionar segredos reais em `.env` (ignorado pelo Git) ou no código-fonte.
- **Local / worktree:** subir o dev server com segredos injetados em runtime: `npm run dev:1p` (`op run --env-file=.env.1password -- npm run dev`). Ou gerar `.env` local com `npm run env:1p` (`op inject -i .env.1password -o .env --force`).
- **Stripe (dev/local):** `.env.1password` aponta só para o item de chaves de **teste** do Stripe (`[NM]-[STRIPE]-Chaves de TESTE`). Produção na VPS usa `.env` fixo, não este arquivo. Webhook local: `stripe listen --forward-to localhost:4321/api/stripe-webhook` e atualizar `STRIPE_WEBHOOK_SECRET` no item de teste.
- **Nova variável de ambiente:** cadastrar ou atualizar somente no cofre **Nome Magnético Teste**, em item `NM-TESTE-*`, via CLI `op`. Adicionar a referência `NOVA_CHAVE="op://Nome Magnético Teste/<Item>/NOVA_CHAVE" # pragma: allowlist secret` em `.env.1password`. Configuração de produção deve ser solicitada ao Infra.
- **Cursor Cloud Agents:** com `OP_SERVICE_ACCOUNT_TOKEN` no ambiente, o `install` em `.cursor/environment.json` tenta instalar o `op` e rodar `npm run env:1p`; sem token ou se a injeção falhar, o install continua (variáveis já definidas no ambiente).

## Ambientes

- **Cofres:** `Nome Magnético Teste` é o único permitido para agentes. `Studio MLK` é produção, reservado aos bots/VPS; agentes nunca usam.
- **Banco:** usar somente `nome_magnetico_teste` (ref e checklist na DEV-253). Proibido usar o ref de produção `bhxneaeuhybtucmbmpvg`. Confirmar o destino antes de injetar credenciais ou executar qualquer acesso.
- **Isolamento:** trabalhar em worktree fora do checkout original, baseada na última `origin/main` obtida com `git fetch`. Nunca copiar o `.env` do checkout original. Serviços sem configuração TESTE ficam desabilitados; nunca recorrer às credenciais de produção.
- **Claude Code na nuvem (`CLAUDE_CODE_REMOTE=true`):** não há worktree, 1Password nem `.env`. As variáveis e as chaves TESTE vêm do ambiente `nome-magnetico` (proxy injeta as chaves); `npm run dev`, `npm test`, `npx astro check` e `npm run build` rodam direto. Fluxo: skill `slate-nuvem`. Regras e diagnóstico: [`docs/devops/ambiente-claude-nuvem.md`](./docs/devops/ambiente-claude-nuvem.md).
- **Variável nova:** cadastrar no cofre TESTE; pedir configuração de produção ao Infra. Credencial TESTE de IA não garante consumo gratuito: chamadas reais exigem autorização e teto de custo.
- **Fluxo teste → produção:** reaproveitar issue DEV- existente ou criar → branch `linear/dev-XXX-slug` e worktree → `npm ci` e `npm run env:1p` → código e migrations somente quando explicitamente autorizadas, aplicadas só no TESTE → `npm test`, `npx astro check`, `npm run build` → PR draft com Causa/Mudança/Testes rodados/Rollback → Linear In Review → revisão do Dev → OK explícito do Guilherme → backup pelo Infra → merge → tag `vX.Y.Z` → deploy → smoke test → rollback se necessário. Merge, tag e deploy são humanos salvo autorização explícita; deploy segue a skill `deploy-nome-magnetico`.

## Regras essenciais

- **Camadas:** React em `src/frontend/` nunca importa `src/backend/`. Só `fetch` para `/api/*`. Endpoints validam com Zod.
- **Segurança:** sem service key Supabase no cliente; sem segredos commitados no código.
- **Regras de acesso ao banco no front:** proibido `location.reload()` dentro de `setTimeout`/`setInterval`; proibido `setInterval` chamando API ou Supabase; polling só com endpoint leve (uma query), backoff (5,10,20,40,60 s), limite total de tempo e pausa em `visibilitychange`; preferir Supabase Realtime quando possível.
- **Banco:** sem mutação de banco no front; sem migrations/schema sem pedido explícito do humano. Toda `CREATE TABLE public.*` (a partir de 30/10/2026) traz na mesma migration: `ENABLE ROW LEVEL SECURITY`, políticas, e GRANT explícito e mínimo por role (`anon`, `authenticated`, `service_role`) conforme o uso. Sem GRANT a tabela não aparece no Data API. Nunca `GRANT ALL ... TO anon`. Views e funções novas: GRANT também explícito. FKs sempre com índice e RLS usando `(select auth.uid())`.
- **Acesso:** checar subscription ativa, usuário teste válido ou admin antes de processar análise.
- **IA:** toda chamada passa pelo LoopGuard; config só em `src/backend/ai/config/` e `prompts/`.
- **Numerologia:** o cálculo principal é o **Triângulo da Vida**. Copy e marketing falam só dele e **nunca** em “4 triângulos”; Pessoal, Social e Destino são leitura complementar, informação extra no PDF (decisão de 24/11/2026, ver `docs/sops/copy-triangulos.md`). O motor calcula e filtra nos 4, o que equivale a filtrar pelo Triângulo da Vida; toda sugestão sai livre nos 4 (DEV-352, não mexer no filtro). Copy “Tensão Vibracional”, não “incompatível”; sem radiestesia/pêndulo.
- **Sugestões de nomes (todos os caminhos):** nenhum nome sugerido tem bloqueio. Nomes novos, que não partem do nome de nascimento (artístico "totalmente novos" e sugestões do bebê), só com nota 80 ou mais, do mais próximo de 100 para baixo; nomes derivados do nome de nascimento seguem a regra de pontuação do motor (mínimo 70). Cada caminho tem motor próprio (Nome Social, `products/nome-artistico/`, `products/nome-bebe-chat/`); mudar um não pode alterar o outro. No bebê, quando um sobrenome sozinho já forma sequência (nenhum primeiro nome desfaz), **não há exceção**: as sugestões usam combinações menores dos sobrenomes, com as mesmas regras, avisando os pais; se não houver combinação possível, não sugere nada e explica (DEV-359). Nome digitado pelo usuário (nomes dos pais, nome já registrado) não é sugestão: usa só o cálculo padrão, sem IA, e mostra o bloqueio se houver, igual em todos os caminhos.
- **Bebê já registrado (DEV-359):** segue a lógica do Nome Social (nome de nascimento x nome harmonizado escolhido). O registro não muda; o manual (PDF) lê o nome registrado (essência, arcano, cores e família) e a harmonização é uma parte própria. Já o **painel** (chat e Minhas análises, decisão de 29/11/2026) junta a harmonização do Nome Social (notas lado a lado e estrela dupla) com os cartões do bebê, que leem a forma harmonizada e dizem o que mudou em relação ao registro. A análise do bebê é gravada como `nome_social`: toda tela que lista análises usa `perfilBebeSalvo` para nunca mostrar leitura de adulto, e o bebê não vira destaque do dashboard. Não usar nesse caminho texto de quem ainda vai escolher o nome.
- **Nada interno na tela do cliente (DEV-359):** PDFs e telas de resultado nunca citam curso, aula, apostila, "método padrão" nem alternativas de cálculo. Quando houver mais de um método, o produto usa um só. A lógica do cálculo e a origem das leituras ficam em `/como-funciona-o-score`; as fontes, em `docs/architecture/`.
- **Landing pública:** não alterar layout, design system nem animações — **apenas texto/copy**, salvo pedido explícito.
- **Análise gratuita:** é um documento útil por si só, feito apenas com o nome de nascimento. Proibido prévia borrada ou escondida de sugestões e conteúdo apelativo (já testado: tira a qualidade). O incentivo para a harmonização é o CTA com a pontuação que o nome pode alcançar ("seu nome pode chegar a X").
- **PDF:** as seções pai Essência, Harmonização, Nome Harmonizado e Anexos sempre começam em página nova, mesmo com espaço na anterior. Preservar essa separação em `<Page>` independentes e no sumário/bookmarks.
- **Documentação nova:** em `docs/architecture/`, `docs/sops/`, `docs/snippets/` ou `docs/devops/` — nunca `.md` solto na raiz de `docs/`.

## Playbooks Studio MLK (obrigatório) <!-- pragma: allowlist secret -->

Time **Desenvolvimento** (`DEV-*`). Labels `area:frontend` / `area:backend`.

- UI/layout/mobile/fold/tipografia/SVG: [Playbook Frontend](https://linear.app/studio-mlk/document/playbook-frontend-layout-tipografia-mobilefold-4ad2081fba87) <!-- pragma: allowlist secret -->
- API/auth/DB/LGPD/segurança: [Playbook Backend](https://linear.app/studio-mlk/document/playbook-backend-seguranca-api-lgpd-400dc095d4f4) <!-- pragma: allowlist secret -->
- Guia: https://linear.app/studio-mlk/document/guia-linear-regras-e-suporte-b9d5bfb39654 <!-- pragma: allowlist secret -->

## Fluxo de trabalho (agentes)

- Trabalhar em **branch** (ex.: `linear/dev-XXX-slug` ou conforme a issue), nunca commit direto na `main`.
- Abrir **PR em draft** com título `DEV-### …` referenciando a issue Linear.
- **Não** fazer merge nem criar tag de deploy — isso é ação humana, salvo pedido explícito.
- Labels na issue: seguir o padrão vigente do Linear/`LINEAR.md`; responsáveis nomeados hoje são só Cleiton (implementação) e Farofa (marketing/UX/operação).

Detalhes de branches/PRs: [`LINEAR.md`](LINEAR.md).

## Template de issue (copiar)

```markdown
## Objetivo (1 frase)
## Repo, branch e arquivos prováveis
## Critério de aceite (checklist)
## Como testar (comando)
## Não pode mudar
## Risco: produção | banco | pagamentos | auth | nenhum
```

## Resumo de arquitetura

```text
React island → fetch /api/* → Astro API route → src/backend/* → Supabase / IA
```

- `/app/*` — sessão + acesso ativo  
- Admin: `admin.nomemagnetico.com.br` (rotas `src/pages/ops/*`, Cloudflare Access + staff). O HQ não existe mais. Ver `docs/architecture/admin-ops.md`  
- Glossário: textos só na tabela `glossary_terms`; editar pelo admin ou via Supabase (`docs/sops/glossario-edicao.md`)  
- Produto implementado hoje: só `nome_social` no código, com três caminhos no chat (`dia_a_dia`, `artistico`, `bebe` em duas versões: não nasceu e registrado), cada um com motor, painel e PDF próprios. Publicamente isso é a **Harmonização Magnética** (Meu nome atual, Nome artístico, Nome do bebê); "Nome Social" é só termo interno/legado. Pagamento único por ciclo de 30 dias, self-service ("Acesso imediato"). **Nome da empresa não existe como produto** e não se anuncia; `nome_bebe`/`nome_empresa` ficam só para análises antigas. Mapa Magnético, Meu Ciclo e Nome Magnético Pro são arquitetura aprovada no Notion, ainda não implementados. Textos de significado vêm do banco (`textos_numerologia`). Ver "Produtos" no `CLAUDE.md`.

## Links úteis

| Documento | Uso |
|-----------|-----|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Playbooks, design, IA, pagamentos, Sentry, deploy |
| [`DESIGN.md`](DESIGN.md) | The Celestial Alchemist |
| [`DEPLOY.md`](DEPLOY.md) | Tag semver `v*.*.*` |
| [Skill deploy-nome-magnetico](.agents/skills/deploy-nome-magnetico/SKILL.md) | Release com comparação TESTE → produção e GitHub Actions |
| [`.agents/workflows/`](.agents/workflows/) | Workflows criar-* , Stripe, docs |
| [`.claude/commands/`](.claude/commands/) | Comandos Claude espelhados |
| [Skill de inicialização](.agents/skills/studio-mlk-nome-magnetico-inicializacao/SKILL.md) | Abertura de sessão do Nome Magnético (idêntica em `.claude/skills/`) |
| [Skills externas adotadas](docs/skills-externas.md) | Hallmark, Ponytail, subconjunto Matt Pocock e security-audit (Cloudflare) vendorizadas em `.agents/skills/` = `.claude/skills/`; mapa de uso na seção 7 da skill de inicialização |


## Cursor Cloud specific instructions
- Responda em pt-BR, curto.
- Você só tem acesso ao repositório. Sem VPS, PM2, n8n, banco de produção ou Stripe real.
- NUNCA altere `supabase/migrations/**`, código de Stripe/pagamentos, auth/assinaturas (`subscriptions.ts`) ou arquivos de env/secrets sem pedido explícito na mensagem. Se o bug exigir isso, pare e explique.
- Nunca faça merge, tag, deploy, force-push ou commit na `main`. Sempre abra PR em draft.
- Branch: `fix/nm-<resumo-curto>` ou `gmalickovski/dev-<n>-<slug>` quando houver issue DEV-.
- PR deve ter: causa, mudança, testes rodados (`npm run lint`, `npm test`, `npm run build`) e plano de rollback (tag anterior).
- Use apenas chaves de TESTE (`.env.1password` / `scripts/ensure-env-1p.mjs`). Nunca use item 1Password `NM-PROD`.
- Se a causa parecer infra (DB fora, Disk IO, 5xx/504 da VPS), não altere código: responda "provável infra" e pare.
- Mudança mínima; sem refatoração fora do escopo. Respeite a regra anti-polling da DEV-251.
