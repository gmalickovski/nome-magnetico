# Arquitetura e regras detalhadas — Nome Magnético

Documento técnico do código atual. Entrada rápida: [`AGENTS.md`](../AGENTS.md). Produto, marca e workflow vigentes: Notion (links no `AGENTS.md`). Referência técnica extendida: [`CLAUDE.md`](../CLAUDE.md).

---

## Playbooks Studio MLK (obrigatório) <!-- pragma: allowlist secret -->

Um time Linear: **Desenvolvimento** (`DEV-*`). FE/BE = labels `area:frontend` / `area:backend` — não criar times separados.

Antes de mudar UI/layout/mobile/fold/tipografia/SVG/containers: seguir o [Playbook Frontend](https://linear.app/studio-mlk/document/playbook-frontend-layout-tipografia-mobilefold-4ad2081fba87). <!-- pragma: allowlist secret -->
Antes de mudar API/auth/DB/migrations/LGPD/segurança: seguir o [Playbook Backend](https://linear.app/studio-mlk/document/playbook-backend-seguranca-api-lgpd-400dc095d4f4). <!-- pragma: allowlist secret -->
Guia Linear: https://linear.app/studio-mlk/document/guia-linear-regras-e-suporte-b9d5bfb39654 <!-- pragma: allowlist secret -->

## Comandos (detalhe)

```bash
npm ci
npm run dev
npm test
npm run build
npm run preview
npx astro check
```

Para mudanças em TypeScript, Astro, frontend, backend ou build: rode `npm test`, `npx astro check` e `npm run build`.

## Arquitetura Obrigatoria

- `src/backend/`: IA, numerologia, Supabase server-side, PDF, emails e servicos.
- `src/frontend/`: componentes React, hooks e cliente Supabase browser.
- Componentes React nunca importam de `src/backend/`.
- Frontend fala com backend somente via `fetch` para `/api/*`.
- Endpoints API devem validar input com Zod.
- Nunca expor Supabase service key no cliente.
- Antes de processar analise, checar acesso ativo: subscription, usuario teste valido ou admin.

Fluxo esperado:

```text
React component -> /api/* -> Astro API route -> backend/service -> Supabase/IA
```

## Design System

Seguir `DESIGN.md` e o tema "The Celestial Alchemist".

- Fundo base: `#131313` (base de marca `#111111` no Notion). Cor de produto é destaque sobre essa base, nunca fundo inteiro: Harmonização dourado, Meu Ciclo roxo, Mapa multicolorido por área, Pro petróleo, análise gratuita dourado claro. Tokens e regras: `DESIGN.md` seção 7 e design system mesclado no Notion.
- Texto claro: usar `#e5e2e1`, nunca branco puro.
- Dourado primario: `#f2ca50` e `#d4af37`.
- Roxo mistico/focus: `#d7c6ff` e `#bea5ff`.
- Regra NO-LINE: nao usar `border: 1px solid` para sectioning. Preferir profundidade, stacking de fundo, whitespace e outlines sutis.
- Tailwind sempre. CSS custom somente quando necessario para glassmorphism ou detalhes ja estabelecidos.
- Componentes base primeiro: `src/frontend/components/ui/`.
- Componentes de produto/app primeiro: `src/frontend/components/app/`.
- Radius visual do projeto: `rounded-2xl` em cards e `rounded-full` em botoes/chips.
- Fontes: Cinzel para headings/branding; Inter para body/UI.

## Numerologia

- Toda analise usa os 4 triangulos: Vida, Pessoal, Social e Destino.
- Nunca implementar apenas o Triangulo da Vida.
- Usar `calcularTodosTriangulos` de `src/backend/numerology/triangle.ts`.
- Bloqueios sao sequencias repetidas >= 3 em qualquer triangulo e devem ser consolidados.
- Cada bloqueio inclui `codigo`, `titulo`, `descricao`, `aspectoSaude` e `triangulos[]`.
- Licoes karmicas e tendencias ocultas ficam em `src/backend/numerology/karmic.ts`.
- Score e compatibilidade de harmonizacao ficam em `src/backend/numerology/harmonization.ts`.
- No copy para cliente, nao usar "incompativel"; usar "Tensao Vibracional".
- Nunca mencionar radiestesia, pendulo ou tecnicas radiestesicas. O projeto usa apenas criterios formais objetivos.

Tabelas de conversão, faixas de score e compatibilidade Expressão × Destino: ver [`CLAUDE.md`](../CLAUDE.md) (seção Numerologia Cabalística).

## IA

- Development (`APP_ENV=development`): Groq por padrao. <!-- pragma: allowlist secret -->
- Production (`APP_ENV=[REDACTED]`): Claude por padrao, salvo config runtime. <!-- pragma: allowlist secret -->
- Editar configuracoes de IA apenas em:
  - `src/backend/ai/config/providers.ts`
  - `src/backend/ai/config/models.ts`
  - `src/backend/ai/config/temperatures.ts`
  - `src/backend/ai/prompts/`
- Toda chamada de IA deve passar pelo LoopGuard.
- Maximo de 3 tentativas por analise.
- Limite de uso: 50k tokens por sessao de usuario.

## Produtos

Publicamente, o produto implementado é a **Harmonização Magnética** (Meu nome atual, Nome artístico, Nome do bebê) sobre o tipo interno `nome_social`, com motor, painel e PDF próprios por caminho. "Nome Social" é só termo interno/legado. Nome da empresa não existe como produto e não se anuncia; tipos antigos ficam só para análises legadas.

Páginas, símbolos e dashboards (19/12/2026): estrutura fechada com Home dourado/escuro, Harmonização em página única com âncoras e landing por produto; blueprint resumido, símbolos, dashboards Meu Ciclo/Pro, cards, reaproveitamento do VibraWeb e ponteiro do handoff em [`architecture/paginas-produtos-simbolos.md`](architecture/paginas-produtos-simbolos.md). Fonte vigente: Notion.

Arquitetura aprovada no Notion, ainda não implementada: Análise gratuita (diagnóstico), Mapa Magnético (avulso, em breve), Meu Ciclo (assinatura em piloto) e Nome Magnético Pro (B2B), com ambientes Minha área × Área profissional e regra de login por acessos ativos. Detalhe, fronteiras, preços registrados e ordem de implementação: página de arquitetura no Notion.

Modelo comercial atual: pagamento único por ciclo de 30 dias, self-service ("Acesso imediato"), sem promessa de entrega manual ou revisão individual.

## Bot Suporte

O bot Suporte le a FAQ ativa e o status minimo de um contato por e-mail. O resto do banco fica negado.

- View: `support_faq.support_faq_v` (categorias + itens com `is_active`; sem embeddings).
- Lookup: `support_faq.support_lookup_contact(email)` devolve uma linha com `is_registered`, `is_subscriber` e `is_lead_only`, mais perfil (id, email, nome, created_at), `product_types` e `ends_at` maximo, ou datas/status de lead. Sem ids de pagamento, valores, metadata, PDF ou texto de analise.
- Role: `support_bot` (`NOLOGIN`). `SELECT` so na view e `EXECUTE` so na funcao. Sem `GRANT` em `profiles`, `subscriptions`, `analise_leads`, `free_analyses_leads`, `analyses`, `ai_usage`, `auth.users` ou qualquer outra tabela.
- A migration nao cria senha. Guilherme autorizou o apply depois do PR alinhado; quem aplica e o Dev.
- Padrao para Simulaweb, Vibraweb e SaaS novos. Nao criar a FAQ desses produtos neste repositorio.
- Detalhe e checklist: `docs/architecture/support-bot-faq-readonly.md`. Regra curta: `LINEAR.md`.

## Banco de Dados & Migrations: GRANT explícito

A partir de 30/10/2026 o Supabase exige `GRANT` explícito em tabelas novas do schema `public` para o PostgREST / Data API funcionar. Criar a tabela e ativar RLS sem conceder `GRANT` faz com que as consultas da API respondam erro 404/403 ou fiquem invisíveis.

| Caso de Uso | Roles | Permissões | Exemplo de Política RLS |
| --- | --- | --- | --- |
| **Somente Servidor / Backend** | `service_role` | `SELECT, INSERT, UPDATE, DELETE` | Políticas de service_role ou bypass automático |
| **Leitura Pública** | `anon, authenticated` | `SELECT` | `FOR SELECT USING (is_published = true)` |
| **Dono Autenticado** | `authenticated` | `SELECT, INSERT, UPDATE` | `FOR ALL TO authenticated USING (user_id = (select auth.uid()))` |

### Regras Obrigatórias para Migrations Novas:
1. **RLS ativo:** `ALTER TABLE public.<tabela> ENABLE ROW LEVEL SECURITY;`.
2. **GRANT explícito e mínimo:** Conceder apenas os verbos necessários para as roles pretendidas (`anon`, `authenticated`, `service_role`). Nunca usar `GRANT ALL ... TO anon`.
3. **InitPlan RLS:** Expressões com auth devem sempre usar `(select auth.uid())` ou `(select auth.role())` para permitir que o otimizador do Postgres avalie uma única vez por query (initplan).
4. **Índice em Foreign Keys:** Toda coluna que faz `REFERENCES` deve possuir `CREATE INDEX IF NOT EXISTS <tabela>_<coluna>_idx`.
5. **Views e Funções:** Devem conter `GRANT SELECT` ou `GRANT EXECUTE` explícito para as roles autorizadas.
6. **Modelo canônico:** Seguir o template em `supabase/migrations/_TEMPLATE.sql`.

Referência oficial: [Supabase Database Roles Documentation](https://supabase.com/docs/guides/database/postgres/roles).

## Auth e Admin

- `/app/*`: exige session e acesso ativo.
- Admin em `admin.nomemagnetico.com.br` (`src/pages/ops/*`, `/api/ops/*`), atrás do Cloudflare Access + staff. `/admin/*` no site público redireciona para lá. O HQ não existe mais.
- `/api/admin/*`: endpoints legados ainda protegidos por `role='admin'`.
- `/acesso` e `/acesso/resgatar`: fluxo de trial com códigos criados no admin.
- Usuarios teste usam `profiles.is_test` e `profiles.test_ends_at`.

Admin, trials, checkout e glossário: ver [`CLAUDE.md`](../CLAUDE.md) (seções Painel Admin e Glossário) e [`architecture/admin-ops.md`](architecture/admin-ops.md).

## Emails e Notificacoes

- Emails de auth sao nativos do Supabase Auth com Amazon SES.
- Nao criar envio custom para confirmacao de cadastro ou reset de senha.
- Emails transacionais de pagamento continuam via n8n:

```ts
import { notify } from '@/backend/notifications/notify'

await notify('payment.confirmed', { email, firstName, accessUrl })
```

- O formulário de contato grava o ticket no Supabase e manda o aviso interno por SMTP (`src/backend/notifications/smtp.ts`). Esse aviso não passa pelo n8n. Se o e-mail falha, o ticket permanece gravado.

## Pagamentos

- Provider unico: Stripe Checkout hospedado (cartao + PIX na mesma sessao).
- Formas de pagamento vêm do Dashboard (dynamic payment methods); nao listar `payment_method_types` no codigo.
- Webhook Stripe: `src/pages/api/stripe-webhook.ts` (PIX assincrono via `checkout.session.async_payment_succeeded`).
- Endpoint legado `src/pages/api/asaas-webhook.ts` responde 410 e nao libera acesso.
- Sempre usar a conta Stripe do Nome Magnetico, a partir do `.env` do projeto.
- Se aparecerem produtos "Sincro Sinergia" ou "Sincro Desperta", a chave Stripe esta errada.
- Detalhe: `docs/architecture/pagamentos-stripe-pix.md`.
- PIX Automático (recorrente) **não** está disponível em conta Stripe BR; o produto usa PIX one-time. Ver DEV-150.

## Sentry

Erros nao tratados em producao vao para o projeto Sentry `[REDACTED] / [REDACTED]` (regiao DE) via `@sentry/astro`. O app nao e Next.js: o DSN entra em runtime (`SENTRY_DSN`, com alias `PUBLIC_SENTRY_DSN` e `NEXT_PUBLIC_SENTRY_DSN`). Sem DSN, ou fora de `[REDACTED]`, o SDK fica desligado.

Nao gravar o DSN no codigo. Nao ligar Session Replay nem tracing. Scrubbing tira e-mail, token, cookie, chave e corpo de analise/PDF.

Smoke interno (sem link no menu): `/app/sentry-test` para admin, ou `POST /api/internal/sentry-test` com `X-Internal-Secret`. Detalhe e token de source maps: `docs/devops/sentry.md`.

## Deploy

- Deploy de producao roda por tag semver `v*.*.*`, conforme `.github/workflows/deploy.yml`.
- Push normal para `main` nao deve disparar deploy.
- Push de tag dispara GitHub Actions e deploy para VPS.
- Guia completo: `DEPLOY.md`.
- Antes de deploy, validar build/type-check quando a mudanca tiver impacto tecnico.

Fluxo vigente: branch `linear/dev-XXX-slug` → PR em rascunho → revisão → OK explícito do Guilherme → merge na `main` (CI roda, **sem deploy**) → tag `vX.Y.Z` somente com autorização de release → deploy. Ver `LINEAR.md`, `DEPLOY.md` e a skill `deploy-nome-magnetico`.

## Documentacao

Todo novo processo, componente reutilizavel ou decisao de arquitetura deve ser documentado em `docs/`, sem arquivos soltos na raiz de `docs/`.

Pastas esperadas:

- `docs/architecture/`
- `docs/sops/`
- `docs/snippets/`
- `docs/devops/`

Consulte tambem:

- `CLAUDE.md`: referencia completa do projeto.
- `GEMINI.md`: contexto para Gemini/Antigravity.
- `DESIGN.md`: detalhes visuais.
- `DEPLOY.md`: deploy e VPS.
- `.agents/workflows/`: workflows reutilizaveis.
- `.claude/commands/`: comandos do Claude.

## Regras De Trabalho Para Codex

- Respeitar alteracoes existentes do usuario; nunca reverter sem pedido explicito.
- Preferir mudancas pequenas e alinhadas aos padroes existentes.
- Antes de criar componente, verificar `src/frontend/components/ui/` e `src/frontend/components/app/`.
- Antes de alterar regra de negocio numerologica, checar docs em `docs/architecture/` e referencias em `docs/PDF/` quando relevante.
- O padrao deste projeto e SEMPRE trabalhar via branch e PR (`linear/dev-XXX-...`). Nunca commitar ou dar push direto na `main`.
- Ao finalizar mudancas, relatar arquivos alterados e validacoes executadas.
