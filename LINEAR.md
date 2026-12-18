# LINEAR.md

Regras de execução no Linear para o Nome Magnético.

**Workflow vigente:** ideia e plano ficam no **Notion** (porta de entrada, arquitetura do produto e da marca linkada no `AGENTS.md`); o Linear entra só quando o plano aprovado for dividido em implementação de verdade. Quem implementa lê o Notion, divide em issues aqui e linka os dois lados, sem copiar o manual inteiro para a issue. Papéis: Guilherme decide, Cláudia valida metodologia, Farofa marketing/UX/operação, Cleiton implementação.

## Playbooks Studio MLK <!-- pragma: allowlist secret -->

Um time Linear: **Desenvolvimento** (`DEV-*`). FE/BE = labels `area:frontend` / `area:backend`, sem times separados.

- UI/layout/mobile/fold/tipografia/SVG/containers: [Playbook Frontend](https://linear.app/studio-mlk/document/playbook-frontend-layout-tipografia-mobilefold-4ad2081fba87). <!-- pragma: allowlist secret -->
- API/auth/DB/migrations/LGPD/segurança: [Playbook Backend](https://linear.app/studio-mlk/document/playbook-backend-seguranca-api-lgpd-400dc095d4f4). <!-- pragma: allowlist secret -->
- Guia Linear: https://linear.app/studio-mlk/document/guia-linear-regras-e-suporte-b9d5bfb39654 <!-- pragma: allowlist secret -->

## Workflow de Branches e PRs (obrigatório)

- **Nunca trabalhar diretamente na `main` local**.
- Criar a issue correspondente no Linear antes de codificar implementação. Exceção: manutenção só de documentação/instruções autorizada explicitamente pelo Guilherme pode ir em branch `docs/...` com PR, sem issue nova, registrando a autorização no PR.
- Criar branch dedicada no padrão `linear/dev-<numero>-<slug>` (ex: `linear/dev-108-landing-hero-redesign`).
- Todo trabalho é entregue via Pull Request (PR) com referência à issue (`DEV-XXX`), descrição dos critérios atendidos e validações técnicas executadas (`npx astro check`, `npm run build`).
- Merge na `main` somente após revisão e aprovação do PR.
- Deploy de produção segue condicionado a tag semver (`v*.*.*`), nunca push direto.

## Bot Suporte — FAQ read-only

O bot Suporte de cada SaaS lê a FAQ ativa e consulta o status mínimo de um contato por e-mail. O resto do banco fica negado: conteúdo de análise, pagamentos detalhados, leads além da presença, auth e HQ.

Modelo deste repositório, para repetir em Simulaweb, Vibraweb e SaaS novos (a FAQ desses produtos não é criada aqui):

- View `support_faq.support_faq_v`: categorias e itens com `is_active = true`. Sem `faq_embeddings`.
- Função `support_faq.support_lookup_contact(email)`: uma linha com `is_registered`, `is_subscriber`, `is_lead_only` e os campos mínimos (perfil, produtos e `ends_at`, ou datas/status de lead). Sem ids Stripe/Asaas, valores, metadata, PDF ou texto de análise.
- Role `support_bot`: `NOLOGIN`, `NOINHERIT`. `SELECT` só na view e `EXECUTE` só na função. Sem `GRANT` em `profiles`, `subscriptions`, `analise_leads`, `free_analyses_leads` ou qualquer outra tabela.
- A migration não cria senha nem mexe na service role. Guilherme autorizou o apply em `nome_magnetico` depois do PR alinhado; a senha continua fora do git.

Detalhe, grants e checklist de aceite: `docs/architecture/support-bot-faq-readonly.md`.
