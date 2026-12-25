# CLAUDE.md

> **Ambiente TESTE obrigatório:** siga [Ambientes no AGENTS.md](./AGENTS.md#ambientes). Somente cofre `Nome Magnético Teste`, em worktree isolada.

> **Agentes:** leia primeiro [`AGENTS.md`](./AGENTS.md) na raiz e a skill `.agents/skills/studio-mlk-nome-magnetico-inicializacao/SKILL.md`. Produto, marca e workflow vigentes vivem no Notion (links no `AGENTS.md`); este arquivo é a referência técnica do código atual.

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Nome Magnético — Contexto do Projeto para Agentes IA

## Comandos

```bash
npm run dev      # servidor local (porta 4321 por padrão)
npm run build    # build de produção
npm run preview  # preview do build
npx astro check  # type-check TypeScript + Astro
```

Testes: `npm test` (Node test runner via tsx). Type-check: `npx astro check`.

## Subagentes (economia de tokens)

Ficam em `.claude/agents/`. Delegue pelo nome (ex.: "use o nm-executor para rodar os testes") ou com `@agent-<nome>`.

| Subagente | Modelo | Quando usar |
|---|---|---|
| `nm-planejador` | Opus | Ler a issue e planejar antes de codar; revisar o diff antes do PR. Não edita. |
| `nm-implementador` | Sonnet | Escrever código e testes a partir do plano. |
| `nm-executor` | Haiku | Rodar `npm test`, `npx astro check`, `npm run build`, `npm run lint:polling` e buscas. Não edita. |

Fluxo padrão de uma issue: planejador → implementador → executor → planejador (revisão) → PR em rascunho.
A sessão principal pode rodar em Sonnet; o Opus entra só pelo planejador. Alternativa documentada: `/model opusplan` (Opus no modo plano, Sonnet na execução).

## Segredos e Variáveis de Ambiente (1Password CLI `op`)

Regras completas em [`AGENTS.md`](./AGENTS.md#segredos-e-variáveis-de-ambiente-1password-cli-op). Resumo:

- Nunca commitar segredos reais em `.env` ou no código.
- Dev local: `npm run dev:1p` ou `npm run env:1p` (gera `.env` com `op inject ... --force`).
- Nova chave: cadastrar no cofre **Nome Magnético Teste** (`NM-TESTE-*`), seguindo [AGENTS.md#ambientes](./AGENTS.md#ambientes). Produção é responsabilidade do Infra.

## Identidade

**Produto:** Nome Magnético
**Promessa:** "Seu nome pode estar travando seu potencial. Harmonize e atraia coisas boas."
**O que é:** SaaS de numerologia cabalística. Hoje o código vende a Harmonização Magnética (Meu nome atual, Nome artístico, Nome do bebê) sobre o tipo interno `nome_social`; a arquitetura aprovada soma Análise gratuita como diagnóstico, Mapa Magnético, Meu Ciclo e Nome Magnético Pro, ainda não implementados. Detalhe no Notion, linkado no `AGENTS.md`.
**Stack:** Astro 5 SSR + React islands + Tailwind CSS + Supabase Cloud + Stripe
**Nota:** "Astro" é APENAS o framework técnico. Nunca aparece na interface, copy ou branding do produto.

---

## Design System ("The Celestial Alchemist")

### Cores & Estilo Visual (Rooted in DESIGN.md)
- **Base Layer (Void):** `#131313`. NUNCA usar pure whites para texto, use `#e5e2e1`.
- **Primary (Godly Gold):** `#f2ca50` e `#d4af37`.
- **Secondary (Earth):** `#76746a` (ações/dados secundários).
- **Tertiary (Mystical Purple):** `#d7c6ff` e `#bea5ff` (focus, espiritual).
- **"NO-LINE" Rule:** É ESTRITAMENTE PROIBIDO o uso de `border: 1px solid` para sectioning. Tudo é feito via stacking de fundo ou whitespace. O fallback acessibilidade é uma outline com 15% opacity.
- **Glassmorphism:** Apenas flutuantes. Opacity 60% e blur 20-40px deixando vazar cor de fundo.
- **Sombras:** fonte única (DEV-411). Card usa `shadow-card` (hover `shadow-card-hover`), modal, dropdown e tooltip usam `shadow-overlay`, sheets usam `shadow-sheet-*`. Valores nos tokens `--nm-*-shadow` do `src/styles/global.css`. Nunca `shadow-lg/xl/2xl/md` nem `shadow-[...]` escura em card. Detalhe em `docs/architecture/sombras-cards.md`.
- **Animações (Micro-animations):** Lentas (800ms) para emular um ritmo meditativo.
- **Radius:** `rounded-2xl` (cards) e `rounded-full` (botões/chips). NUNCA sharp corners.

### Fontes (Google Fonts)
- Headings/branding: **Cinzel** (serif), weights 400 e 700. Wide tracking.
- Body/UI: **Inter** (sans-serif), weights 300, 400, 500.
- Sub-headers: Inter `headline-sm` em ALL CAPS com `0.1em` tracking.

### Componentes base (src/frontend/components/ui/)
Sempre preferir estes antes de criar novos:
- `Card` — stacked deep sheets, sem dividers (usar whitespace 2rem vertical).
- `Button` — variants: primary (gold inner glow, container `primary-container`), secondary (ghost border, text primary).
- `Input` — lowest surface. Hover/Focus dispara ghost border `tertiary`.
- `Badge/Chip` — rounded-full. Seleção é sinalizada com gradient do roxo místico.
- `Modal` — floating sheet com glassmorphism (opacidade base) e deep shadow.
- `Toast` — notificações temporárias.

### Extensão de cores por produto (18/12/2026, proposta)

O design system original acima continua a base. Sobre ele, cor de produto é **destaque, nunca fundo inteiro**: Harmonização Magnética dourado `#D4AF37`; Meu Ciclo roxo `#A78BFA`/`#7C3AED` (família do roxo místico existente); Mapa Magnético multicolorido controlado por área; Nome Magnético Pro petróleo `#2A9D8F` (alternativa grafite em decisão); análise gratuita dourado claro `#E8C84A`. Fonte visual única e tokens: design system mesclado no Notion (link no `AGENTS.md`) e `DESIGN.md`.

---

## Arquitetura

### Separação Backend / Frontend
```
src/backend/   → NUNCA importado por componentes React diretamente
               → Apenas chamado via pages/api/* (endpoints Astro)
               → Contém: IA, numerologia, Supabase server-side, PDF, emails

src/frontend/  → React components (islands) + hooks + supabase-browser
               → NUNCA importa de src/backend/
               → Comunicação com backend SOMENTE via fetch para /api/*
```

### Fluxo de dados
```
React Component → fetch /api/endpoint → Astro API route → backend/service → Supabase/IA
```

### Roteamento de Auth
- `/app/*` → requer session + subscription ativa (ou is_test válido, ou admin)
- **Painel admin:** `admin.nomemagnetico.com.br` (mesmo app, rotas `src/pages/ops/*`, APIs `/api/ops/*`), protegido pelo Cloudflare Access + `profiles.role = 'admin'`. Detalhe em `docs/architecture/admin-ops.md`. **O HQ (`hq.studiomlk.com.br`) não existe mais.**
- `/admin/*` no site público → redireciona para `ADMIN_OPS_URL` (o admin)
- `/api/admin/*` → ainda protegido por `role='admin'` (endpoints legados mantidos temporariamente)
- `/acesso` → público — landing page para links trial gerados no admin (`/promocoes`, códigos de acesso)
- `/acesso/resgatar` → requer session — efetiva o resgate do trial
- `/api/redeem-trial` → requer session — endpoint para resgatar código trial via POST
- `/api/teste-bloqueio` → público, rate limit por IP (3/hora)
- `/api/textos?publico=geral|bebe|artistico` → requer session; texto completo só com assinatura ativa (DEV-362)
- Todo o resto → público

---

## IA — Regras de Ouro

### Provedores
- **development** (APP_ENV=development): Groq por padrão (gratuito)
- **production** (APP_ENV=production): Claude por padrão
- Admin pode sobrescrever via `/admin/ia` (salvo em `nome_magnetico.ai_config`)

### Arquivos de configuração de IA (SEMPRE editar aqui)
```
src/backend/ai/config/providers.ts    → qual provedor usar
src/backend/ai/config/models.ts       → qual modelo por tarefa
src/backend/ai/config/temperatures.ts → temperatura e max_tokens por tarefa
src/backend/ai/prompts/               → system prompts e user prompts
```

### Loop Guard
- OBRIGATÓRIO em toda chamada à IA
- Máx 3 tentativas por análise
- Detecta respostas similares (threshold 0.85)
- Rate limit: 50k tokens por sessão de usuário

---

## Numerologia Cabalística — Referência

### Tabela de conversão letra → número
```
A I Q J Y = 1
B K R     = 2
C G L S   = 3
D M T     = 4
E H N     = 5
U V W X Ç = 6
O Z       = 7
F P       = 8
```

### Tratamento de acentos
- Agudo (´): +2 ao valor base
- Til (~): +3 ao valor base
- Grave (`): ×2 do valor base
- Trema (¨): ×2 do valor base
- Circunflexo (^): +7 ao valor base (mantém, ex.: Antônio Araújo soma 57)
- Anel ° (Å): +7 ao valor base
- Apóstrofo (' e ’): soma +2 na letra anterior (ex.: D'Angelo = 30)

### Números preservados (masters) e Regra do 2/4
- 11 e 22 NÃO são reduzidos em Expressão, Destino, Motivação e Missão.
- Impressão NÃO preserva masters (sempre 1–9).
- Regra do 2/4 (DEV-260): Se Destino, Motivação ou Expressão reduzir a 2 ou 4, recalcula por partes mantendo 11 e 22 em cada parte (Destino: dia, mês e ano; Motivação e Expressão: palavra por palavra). Impressão e Missão não usam essa regra.
- 11 e 22 não geram dívida cármica (22 não vira 4 para gerar 13).

### 5 números principais
1. **Expressão**: todas as letras do nome completo (mantém 11/22, regra 2/4)
2. **Destino**: soma dos dígitos da data de nascimento (mantém 11/22, regra 2/4)
3. **Motivação/Alma**: apenas vogais do nome completo (mantém 11/22, regra 2/4)
4. **Impressão**: apenas consoantes do nome completo, SEMPRE 1–9 (sem 11/22)
5. **Missão**: Destino + Expressão (mantém 11/22)

### Triângulo da Vida (cálculo principal) e leituras complementares
**Regra de copy e marketing (decisão de 24/11/2026):** o texto público fala só do **Triângulo da Vida**. Nunca escrever "4 triângulos" em landing, anúncios, e-mails, FAQ, glossário ou blog. Os triângulos Pessoal, Social e Destino aparecem apenas como **leitura complementar, informação extra no PDF**. Detalhe em `docs/sops/copy-triangulos.md`.

> **Estado do código (01/12/2026, DEV-352):** o motor calcula os 4 triângulos e descarta sugestões com bloqueio em qualquer um deles. Isso equivale a filtrar só pelo Triângulo da Vida: Pessoal, Social e Destino somam a mesma constante a todas as letras, então as repetições caem nas mesmas posições (0 divergências em 100 mil nomes testados). Toda sugestão dos três caminhos sai livre nos 4; os **códigos** (111 a 999) podem diferir entre triângulos. A nota v3 desconta só as sequências do Triângulo da Vida. PDFs, telas, prompts da IA e glossário reserva já tratam Pessoal, Social e Destino como leitura complementar. **Não mexer no filtro** (decisão do Guilherme, 01/12/2026).

Os 4 triângulos (referência técnica):

| Triângulo | Modificador da linha base | Dimensão revelada |
|-----------|--------------------------|-------------------|
| **Vida** (básico) | valor da letra apenas | Aspectos gerais |
| **Pessoal** | letra + dia de nascimento (reduzido) | Vida íntima, reações internas |
| **Social** | letra + mês de nascimento (reduzido) | Influências externas, percepção do mundo |
| **Destino** | letra + (dia+mês reduzidos) | Resultados, missão, previsões |

Para copy e para a nota, valem os bloqueios do **Triângulo da Vida**. Cada bloqueio inclui `aspectoSaude` e `triangulos[]`.

### Bloqueios (sequências repetidas ≥3 em qualquer triângulo)
111=Iniciação, 222=Associação, 333=Expressão, 444=Estruturação,
555=Liberdade, 666=Harmonia, 777=Conexão Espiritual,
888=Poder e Abundância, 999=Compaixão Universal

Cada bloqueio tem: `codigo`, `titulo`, `descricao`, `aspectoSaude`, `triangulos[]`

### Lições Kármics e Tendências Ocultas
- **Lições Kármicas**: números 1–9 **ausentes** no nome → qualidades a desenvolver nesta encarnação
- **Tendências Ocultas**: número que aparece **≥4 vezes** no nome → excesso daquela qualidade (1–9)
- **Dívidas Kármicas**: 13, 14, 16, 19. Acentuadas em QUALQUER repetição (2+ fontes quaisquer, inclusive dia natalício + Destino). 11 e 22 não geram dívida.
- Funções: `detectarLicoesCarmicas(nome)`, `detectarTendenciasOcultas(nome)`, `mapearFrequencias(nome)`, `calcularDebitosCarmicos`
- Módulo: `src/backend/numerology/karmic.ts`

### Harmonização de Nomes — Score e Compatibilidade

O sistema usa **score 0–100** (calculado em `harmonization.ts`) e **4 tipos de compatibilidade** Expressão × Destino.
Esses critérios são compartilhados pelos três caminhos do chat (dia a dia, artístico e bebê).

#### Faixas de Score
| Faixa | Tier | Cor UI |
|-------|------|--------|
| 90–100 | Excelente | `emerald-500` |
| 70–89 | Bom | `emerald-500` |
| 40–69 | Aceitável | `amber-500` |
| 20–39 | Não Recomendado | `red-400` |
| 0–19 | Crítico | `red-600` |

#### 4 Tipos de Compatibilidade
| Código | Label UI | Cor | Critério |
|--------|----------|-----|----------|
| `total` | ✦ Ressonância Total | `emerald-400` (verde) | Expressão reduzida = Destino — vibrações idênticas |
| `complementar` | ◈ Vibração Complementar | `sky-400` (azul) | Expressão + Destino = 9, 11 ou 22 (números de maestria) |
| `aceitavel` | ◎ Vibração Neutra | `amber-400` (âmbar) | Diferença de 1 unidade entre Expressão e Destino |
| `incompativel` | ⚠ Tensão Vibracional | `red-400` (vermelho) | Demais casos — frequências díspares |

- Componente UI: `CompatibilityBadge` em `src/frontend/components/app/CompatibilityBadge.tsx`
- Aceita prop `showTooltip` para exibir legenda completa inline (sem botão aninhado, CSS-only)
- **NUNCA** usar a palavra "incompatível" no copy voltado ao cliente — usar "Tensão Vibracional"
- Critérios da assinatura: legibilidade, inclinação levemente ascendente, sem traços cortantes, estética equilibrada
- **SEM radiestesia/pêndulo** — apenas critérios objetivos formais
- Módulo: `src/backend/numerology/harmonization.ts`

---

## Produtos

**Produto implementado e vendido hoje: `nome_social`** (publicamente, Harmonização Magnética) (`SELLABLE_PRODUCT_TYPES` em `src/shared/product-labels.ts`). Dentro dele, o chat do Jev tem **três caminhos**, escolhidos na primeira pergunta (`onboarding_caminho`). Cada caminho tem **motor, painel e PDF próprios**; mudar um não altera os outros.

| Caminho (`caminho`) | Motor | Painel e PDF | Doc |
|---|---|---|---|
| `dia_a_dia`: harmonizar o meu nome | `products/nome-social.ts` | painel do chat + `NomeSocialPDF` | `docs/architecture/score-e-compatibilidade.md` |
| `artistico`: criar um nome artístico (próximos e totalmente novos) | `products/nome-artistico/` (`/api/artistic-names`) | painel artístico + `NomeArtisticoPDF` | `docs/architecture/dev-321-nome-artistico-motor.md` |
| `bebe`: nome do bebê, **duas versões**: ainda não nasceu (data prevista e Janela de Datas) e já registrado (lê o registro e compara com a forma harmonizada) | `products/nome-bebe-chat/` (`/api/baby-names`) | `ChatBabyMapPanel` + `NomeBebeChatPDF` | `docs/architecture/dev-326-caminho-bebe-chat.md` |

Regras comuns: sugestão sem bloqueio; nomes novos com nota 80+ e variações com 70+; nomes digitados pela pessoa seguem só o cálculo padrão.

**Textos de significado vêm do banco** (`public.textos_numerologia`, com versões por público: geral, bebê e artístico; DEV-362). O código é só reserva. Ver a seção "Textos da numerologia" abaixo.

### Produtos descontinuados (não usar em copy nem em código novo)
- **`nome_empresa` (Nome Empresarial) não existe mais.** `/nome-empresarial` e `/app/analise/nome-empresa` redirecionam para o Nome Social.
- **`nome_bebe` antigo** (formulário com lista de candidatos) foi substituído pelo caminho `bebe` do chat. `/app/analise/nome-bebe` redireciona.
- Os tipos `nome_bebe` e `nome_empresa` continuam em `PRODUCT_TYPES`, no banco (`baby_name_inputs`, `company_name_inputs`) e nos templates `NomeBebePDF` / `NomeEmpresaPDF` **só para abrir análises antigas**. Os módulos `products/nome-bebe.ts`, `products/nome-empresa.ts`, `BabyNameForm`, `CompanyNameForm` e os prompts `baby-prompt.ts` / `company-prompt.ts` são legado.

### Arquitetura aprovada, ainda não implementada

Análise gratuita (diagnóstico), Mapa Magnético (avulso, em breve), Meu Ciclo (assinatura em piloto) e Nome Magnético Pro (B2B, reaproveita estrutura do VibraWeb) estão estruturados no Notion e **não existem neste código**. Não anunciar como disponíveis. Preços só os registrados: Harmonização R$ 98; Meu Ciclo R$ 24,90/mês é hipótese do piloto (piloto só mensal; anual só na produção R$ 249/ano, equiv. R$ 20,75/mês, "2 meses grátis": paga 10, usa 12); Mapa R$ 147 avulso com acesso permanente ao PDF/biblioteca, sem renovação (combo com Harmonização R$ 197 só proposta); Pro plano único R$ 119/mês cheio, fundador R$ 97/mês travado enquanto mantiver, clientes ilimitados, white-label completo (logo/capa/cores/textos), harmonização + mapa; créditos 20/mês em proposta (mapa 2, harmonização 1, extra avulso com valor a definir), anual "2 meses grátis" (paga 10, usa 12) R$ 1.190/ano (equiv. R$ 99,17/mês), fundador R$ 970/ano (equiv. R$ 80,83/mês), teste 7 dias com cartão e limite/marca d'água, MCP adicional futuro fora do base.

### Modelo de negócio atual
Pagamento único por ciclo de 30 dias (não recorrente)

### Modelo de entrega — IMPORTANTE para copy e comunicação
- **NÃO existe "entrega"**: o produto é 100% self-service. O usuário paga, acessa o painel imediatamente e roda as análises por conta própria, na hora que quiser e quantas vezes quiser.
- **Acesso é imediato**: liberado automaticamente após confirmação do Stripe, sem etapa manual.
- **NÃO usar** nas landing pages, preços ou CTAs: "Entrega em 24h", "entregue em até X horas", "receba sua análise".
- **USAR**: "Acesso imediato", "Análise na hora", "Você mesmo faz sua análise", "self-service".
- **Suporte**: existe suporte geral por e-mail via sistema de tickets (`/suporte`), com SLA de resposta em até 24h úteis. Porém, a equipe **NÃO** faz revisão individual de análises nem oferece suporte específico por análise. No copy, usar "Suporte por e-mail" — nunca "Suporte por 30 dias sobre sua análise" ou "revisão da análise".

---

## Banco de Dados

- **Supabase Cloud:** projeto `nome_magnetico` (`bhxneaeuhybtucmbmpvg.supabase.co`)
- Schema: **`public`** (todas as tabelas estão no schema public)
- Auth: `auth.users` do Supabase (nativo)
- RLS ativo em todas as tabelas
- Admin: `profiles.role = 'admin'`

### Tabelas principais
- `profiles` — perfis (role, nome, email)
- `subscriptions` — acesso (stripe_session_id, asaas_payment_id, payment_provider, starts_at, ends_at, is_active computed); campo `metadata JSONB` para produtos específicos
- `analyses` — análises completas (status: pending/processing/complete/error); campos expandidos: `triangulo_vida`, `triangulo_pessoal`, `triangulo_social`, `triangulo_destino`, `licoes_carmicas`, `tendencias_ocultas`, `frequencias_numeros`, `nome_harmonizado`, `expressao_harmonizada`
- `magnetic_names` — nomes sugeridos com scores
- `baby_name_inputs` — legado do nome_bebe antigo (só análises antigas) (sobrenome_familia, data_nascimento_bebe, nomes_candidatos[])
- `company_name_inputs` — legado do nome_empresa descontinuado (só análises antigas) (nome_socio_principal, data_fundacao, nomes_candidatos[])
- `ai_config` — configuração de IA editável em runtime
- `ai_usage` — log de uso (loop guard)
- `support_tickets` + `support_messages` — suporte
- `faq_categories` + `faq_items` — FAQ editável
- `support_faq.support_faq_v` — FAQ ativa para o bot Suporte. Sem embeddings.
- `support_faq.support_lookup_contact(email)` — status mínimo do contato (cadastro, assinatura ativa ou só lead). Sem pagamento, PDF ou texto de análise. Role `support_bot` (`NOLOGIN`) não tem `GRANT` nas tabelas base. Ver `docs/architecture/support-bot-faq-readonly.md`

### Migrations aplicadas
- `001_nome_magnetico.sql` — schema base completo (schema public no Supabase Cloud)
- `002_expand_analyses.sql` — expansão para 4 triângulos, lições kármics, tendências ocultas, produtos nome_bebe e nome_empresa
- `020_test_users.sql` — campos `is_test` + `test_ends_at` na tabela `profiles`, tabela `trial_redemptions` para rastreabilidade dos resgates
- `024_payment_provider.sql` — colunas `payment_provider` (stripe/asaas) e `asaas_payment_id` na tabela `subscriptions`

---

## Painel Admin (`admin.nomemagnetico.com.br`)

O HQ (`hq.studiomlk.com.br`) **não existe mais**. Usuários, trials, assinaturas, promoções, códigos de acesso e o glossário são administrados no próprio Nome Magnético, em `admin.nomemagnetico.com.br`:
- Mesmo processo Astro; o middleware reescreve as URLs limpas para `src/pages/ops/*`. APIs em `/api/ops/*` (só respondem no host admin).
- Acesso: Cloudflare Access na frente + login de staff (`profiles.role = 'admin'`), conferido no middleware e em cada API (`opsGate`).
- `service_role` só no servidor (`src/backend/**`, `src/pages/api/ops/**`).
- Telas: `/users`, `/subscriptions`, `/promocoes`, `/glossario` e outras (ver `src/shared/ops-routes.ts`).
- Detalhe completo: `docs/architecture/admin-ops.md`. Credenciais (Cloudflare, Supabase) no 1Password: cofre `Studio MLK` (produção) e `Nome Magnético Teste`.

### Usuários Teste (Trial)
Dois campos foram adicionados à tabela `profiles`:
- `is_test: boolean` — marcado como true quando o admin libera um acesso teste
- `test_ends_at: timestamptz | null` — data de expiração (`null` = sem expiração)

Regra de acesso: se `is_test=true` E (`test_ends_at IS NULL` OU `test_ends_at > now()`), o usuário tem acesso completo sem subscription paga.

### Fluxo 1 — Usuário existente (via admin)
Admin → `/users/:id` → acesso teste (liga/desliga e data de fim) → `PATCH /api/ops/users/:id` atualiza `profiles`.

### Fluxo 2 — Novo usuário via link
Link com código criado no admin (`/promocoes`, aba códigos de acesso): `https://nomemagnetico.com.br/acesso?code=CODE`
1. Usuário acessa o link → `/acesso.astro` valida o código em `access_codes`
2. Se não logado: redireciona para cadastro/login com redirect para `/acesso/resgatar?code=...`
3. Após auth: `/acesso/resgatar.astro` aplica `trial_days` e `product_types` do banco (não da URL) e redireciona para `/app?trial=ativado`
4. Código inexistente, inativo ou expirado: mensagem amigável, sem conceder acesso

### Checkout com cupom
O `CheckoutFlow.tsx` possui campo de código promocional opcional.
`/api/create-checkout` e `/api/validate-coupon` leem `promotions` e `access_codes` no banco do NM (service role). O servidor calcula o preço final e envia os centavos ao Stripe. Cupons ausentes do banco são recusados. `HQ_API_URL` não é lido.

### Trial Redemptions
Tabela `trial_redemptions` registra cada resgate com `user_id`, `trial_code`, `source` ('link' | 'manual' | 'gift').
`access_code_uses` conta o uso real para limite (`max_uses`). Um mesmo código não é resgatado duas vezes pelo mesmo usuário.

## Glossário (fonte: banco)

Os textos do glossário (`/glossario` e `/app/glossario`, e os termos clicáveis do relatório) vêm **só** da tabela `public.glossary_terms` (DEV-307). O catálogo em `src/shared/glossary/canonical-terms*.ts` é reserva para quando o banco não responde.
- Editar, criar, publicar e despublicar: no admin (`/glossario`) ou por agente direto na tabela via Supabase MCP. Ver `docs/sops/glossario-edicao.md`.
- Campos: `slug`, `term`, `summary`, `definition_markdown`, `category`, `synonyms`, `exact_case_aliases`, `related_slugs`, `related_number`, `tags`, `meta_title`, `meta_description`, `sort_order`, `is_published`.
- Cache de 10 min no servidor; o admin invalida ao salvar.

---

## Textos da numerologia (fonte: banco, DEV-362)

PDFs, páginas de resultado e painéis do chat leem os textos de significado de `public.textos_numerologia`; o código é a reserva. **Onde há linha publicada, mudar só o código não muda o produto.** Antes de montar PDF, página ou e-mail, chamar `await atualizarTextos()` e usar `comTextosAtuais(analise)`. Edição: `docs/sops/textos-numerologia-edicao.md`. Painéis do bebê e artístico, a estrela e os triângulos usam `GET /api/textos`; rotas novas entram em `src/backend/textos/rotas.ts`.

---

## Emails

### Auth (Supabase + Amazon SES) — NÃO usar código para isso
- **Confirmação de cadastro** e **recuperação de senha** são gerenciadas 100% pelo Supabase Auth nativo
- Supabase está configurado com Amazon SES como provedor SMTP (sem Resend, sem n8n para auth)
- Templates HTML de confirmação e recuperação estão configurados diretamente no Supabase Dashboard
- `auth.signUp()` → dispara email de confirmação via SES automaticamente
- `auth.resetPasswordForEmail()` → dispara email de recuperação via SES automaticamente

### Emails transacionais (n8n) — pagamentos
NUNCA enviar emails de pagamento diretamente do código. Sempre usar:
```typescript
import { notify } from '@/backend/notifications/notify'
await notify('payment.confirmed', { email, firstName, accessUrl })
```

O n8n recebe o evento via webhook e processa o envio. Webhooks configurados:
- `N8N_WEBHOOK_TRANSACIONAL` — eventos de pagamento
- `N8N_WEBHOOK_MARKETING` — opt-in da análise grátis

### Aviso do formulário de contato
`POST /api/support/contact` grava `support_tickets` (`source = form`) e `support_messages` com a service role e envia o aviso interno por SMTP Amazon SES (`src/backend/notifications/smtp.ts`: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`). Se o e-mail falha, o ticket continua gravado e a pessoa recebe sucesso. O erro vai ao Sentry com a tag `fluxo=suporte_contato`.

---

## Comandos Disponíveis (Skills)

- `/criar-projeto` — ordem de criação dos arquivos do zero
- `/criar-pagina` — criar nova página seguindo design system
- `/criar-componente` — criar novo componente React seguindo padrões
- `/criar-api` — criar novo endpoint Astro API

---

## Componentes App Disponíveis (src/frontend/components/app/)

- `TriangleVisualization` — visualiza os triângulos com abas e bloqueios expandíveis (resumo web: só o Triângulo da Vida)
- `KarmicLessons` — exibe lições kármics com cards expansíveis por número
- `HiddenTendencies` — exibe tendências ocultas + barra de frequências 1–8
- `SignatureEvaluation` — critérios objetivos da assinatura (sem radiestesia)
- `BabyNameForm` / `CompanyNameForm` — legado (produtos descontinuados; o bebê agora é o caminho `bebe` do chat)
- `ChatBabyMapPanel` — painel do caminho do bebê (não nasceu e registrado)
- `CompatibilityBadge` — badge de compatibilidade Expressão × Destino com tooltip CSS; props: `compatibilidade`, `size`, `showTooltip`

---

## Sentry

Erros não tratados em produção vão para **studio-mlk / nome-magnetico** (`https://de.sentry.io`) via `@sentry/astro`. O DSN só entra por env, lido em runtime na VPS (`start.mjs`), porque o build de CI não tem o segredo.

- `SENTRY_DSN` (aliases aceitos: `PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`)
- Liga só com DSN e ambiente `production` (`SENTRY_ENABLED=true` força fora disso)
- Sem Session Replay e sem tracing (`tracesSampleRate: 0`)
- Scrubbing de e-mail, token, cookie, chave e corpo de análise/PDF
- Smoke sem link na UI: `/app/sentry-test` (admin) e `POST /api/internal/sentry-test`
- Source maps: `SENTRY_AUTH_TOKEN` no build, quando Guilherme criar o token. Sem token o build segue.

Guia: `docs/devops/sentry.md`.

---

## Pagamentos (Stripe & Asaas)

- Provider ativo de cobrança: Stripe (`payment_provider` pode ainda conter `asaas` em registros históricos).
- Webhook Stripe: `src/pages/api/stripe-webhook.ts`. Endpoint Asaas legado responde 410.
- Detalhe: `docs/architecture/pagamentos-stripe-pix.md`.
- O MCP Stripe está configurado em `C:\Users\gmali\.claude\settings.local.json`
- **SEMPRE** usar a chave da conta **Nome Magnético** (não Sincro): `STRIPE_SECRET_KEY` do arquivo `.env` do projeto
- Nunca registrar valor ou prefixo de chave neste arquivo; chaves só via 1Password/ambiente.
- Se o MCP Stripe mostrar produtos "Sincro Sinergia" ou "Sincro Desperta", a chave está errada — trocar pela do `.env`

---

## Regras Gerais para Agentes

1. **NUNCA** nomear arquivos ou variáveis com "astro" (é o framework, não o produto)
2. **SEMPRE** usar Tailwind CSS — sem CSS custom a não ser para glassmorphism
3. **SEMPRE** TypeScript — sem JS
4. **NUNCA** importar backend em componentes React
5. **SEMPRE** validar inputs com Zod nos endpoints API
6. **NUNCA** expor service key do Supabase no cliente
7. **SEMPRE** checar subscription ativa antes de processar análise
8. **NUNCA** chamar IA sem passar pelo LoopGuard
9. Ao criar página nova → consultar Paper MCP para layout antes de codar
10. Ao criar componente novo → verificar se existe em `src/frontend/components/ui/` ou `src/frontend/components/app/`
11. **NUNCA** mencionar radiestesia, pêndulo ou técnicas radiestésicas — o projeto usa APENAS critérios formais objetivos
12. Copy e marketing falam só do Triângulo da Vida; Pessoal, Social e Destino são leitura complementar no PDF (24/11/2026, `docs/sops/copy-triangulos.md`). O motor calcula os 4 (`calcularTodosTriangulos`) e isso equivale a filtrar pelo Triângulo da Vida (DEV-352); não mexer no filtro
13. **DOCUMENTAÇÃO OBRIGATÓRIA**: Todo novo processo, componente reutilizável ou decisão de arquitetura deve ser documentada na pasta `docs/` seguindo a estrutura exata: `architecture/`, `sops/`, `snippets/` ou `devops/`. Nunca crie arquivos `.md` soltos na raiz do `docs/`.
14. **Bot Suporte = FAQ + status mínimo de cliente.** A role `support_bot` só faz `SELECT` em `support_faq.support_faq_v` e `EXECUTE` em `support_faq.support_lookup_contact(text)`. Sem `GRANT` em perfis, assinaturas, leads, análises, auth ou HQ. Não expor ids de pagamento, valores, PDF ou texto de análise. Não criar senha na migration.

15. **Regras de acesso ao banco no front**: proibido `location.reload()` dentro de `setTimeout`/`setInterval`; proibido `setInterval` chamando API ou Supabase; polling só com endpoint leve (uma query), backoff (5,10,20,40,60 s), limite total de tempo e pausa em `visibilitychange`; preferir Supabase Realtime quando possível.
