# Nome Magnético — Contexto do Projeto para Agentes IA (Gemini / Antigravity)

> **Ambiente TESTE obrigatório:** siga [Ambientes no AGENTS.md](./AGENTS.md#ambientes). Somente cofre `Nome Magnético Teste`, em worktree isolada.

> **Agentes:** leia primeiro [`AGENTS.md`](./AGENTS.md) na raiz.

## Identidade

**Produto:** Nome Magnético
**Promessa:** "Seu nome pode estar travando seu potencial. Harmonize e atraia coisas boas."
**O que é:** SaaS de numerologia cabalística. Produto público vigente: Harmonização Magnética (Meu nome atual, Nome artístico, Nome do bebê), sobre o tipo interno `nome_social`. Arquitetura aprovada no Notion soma Análise gratuita (diagnóstico), Mapa Magnético, Meu Ciclo e Nome Magnético Pro, ainda não implementados. Leia `AGENTS.md` e a skill de inicialização antes de trabalhar.
**Stack:** Astro 5 SSR + React islands + Tailwind CSS + Supabase Cloud + Stripe
**Nota:** "Astro" é APENAS o framework técnico. Nunca aparece na interface, copy ou branding do produto.

## Segredos e Variáveis de Ambiente (1Password CLI `op`)

Ver [AGENTS.md — Ambientes](./AGENTS.md#ambientes). Sem segredos no Git; `npm run dev:1p` / `npm run env:1p` somente na worktree com referências ao cofre **Nome Magnético Teste**.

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
- `/app/*` → requer session + subscription ativa
- `/admin/*` → requer session + `role='admin'` na tabela profiles
- `/api/teste-bloqueio` → público, rate limit por IP (3/hora)
- Todo o resto → público

---

## IA — Regras de Ouro

### Provedores
- **development** (APP_ENV=development): Groq por padrão (gratuito)
- **production** (APP_ENV=production): Claude ou Gemini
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
D M T X   = 4
E H N     = 5
U V W Ç   = 6
O Z       = 7
F P       = 8
```

### Tratamento de acentos
- Agudo (´): +2 ao valor base
- Til (~): +3 ao valor base
- Grave (`): ×3 do valor base

### Números preservados (masters)
- 11 e 22 NÃO são reduzidos (em contextos que usam masters)

### 5 números principais
1. **Expressão**: todas as letras do nome completo
2. **Destino**: soma dígitos da data de nascimento
3. **Motivação/Alma**: apenas vogais
4. **Missão/Impressão**: apenas consoantes
5. **Personalidade**: primeiro nome apenas

### Triângulo da Vida (cálculo principal) e leituras complementares
**Regra de copy e marketing (decisão de 24/11/2026):** o texto público fala só do **Triângulo da Vida**. Nunca escrever "4 triângulos" em landing, anúncios, e-mails, FAQ, glossário ou blog. Os triângulos Pessoal, Social e Destino aparecem apenas como **leitura complementar, informação extra no PDF**. Detalhe em `docs/sops/copy-triangulos.md`.

> **Estado do código (24/11/2026):** `calcularTodosTriangulos` ainda calcula os 4 e `detectarBloqueios(todos)` ainda barra sugestões com bloqueio em qualquer um deles; a nota v3 desconta sequências só do Triângulo da Vida. Alinhar o motor à regra é a DEV-352.

Os 4 triângulos (referência técnica):

| Triângulo | Modificador da linha base | Dimensão revelada |
|-----------|--------------------------|-------------------|
| **Vida** (básico) | valor da letra apenas | Aspectos gerais |
| **Pessoal** | letra + dia de nascimento (reduzido) | Vida íntima, reações internas |
| **Social** | letra + mês de nascimento (reduzido) | Influências externas, percepção do mundo |
| **Destino** | letra + (dia+mês reduzidos) | Resultados, missão, previsões |

Para copy e para a nota, valem os bloqueios do **Triângulo da Vida**. Hoje o motor ainda consolida os 4 (ver DEV-352). Cada bloqueio inclui `aspectoSaude`.

### Bloqueios (sequências repetidas ≥3 em qualquer triângulo)
111=Iniciação, 222=Associação, 333=Expressão, 444=Estruturação,
555=Liberdade, 666=Harmonia, 777=Conexão Espiritual,
888=Poder e Abundância, 999=Compaixão Universal

Cada bloqueio tem: `codigo`, `titulo`, `descricao`, `aspectoSaude`, `triangulos[]`

### Lições Kármics e Tendências Ocultas
- **Lições Kármics**: números 1–8 **ausentes** no nome → qualidades a desenvolver nesta encarnação
- **Tendências Ocultas**: número que aparece **≥4 vezes** no nome → excesso daquela qualidade
- Funções: `detectarLicoesCarmicas(nome)`, `detectarTendenciasOcultas(nome)`, `mapearFrequencias(nome)`
- Módulo: `src/backend/numerology/karmic.ts`

### Harmonização de Nomes
Compatibilidade Expressão × Destino:
- `total`: mesma vibração após redução
- `complementar`: somam 9, 11 ou 22
- `aceitavel`: diferença de 1
- `incompativel`: demais casos
- Critérios da assinatura: legibilidade, inclinação levemente ascendente, sem traços cortantes, estética equilibrada
- **SEM radiestesia/pêndulo** — apenas critérios objetivos formais
- Módulo: `src/backend/numerology/harmonization.ts`

---

## Produtos

Publicamente: **Harmonização Magnética** — Meu nome atual, Nome artístico e Nome do bebê — sobre o tipo interno `nome_social`, com motor, painel e PDF próprios por caminho. "Nome Social" é só termo interno/legado. Nome da empresa não existe como produto e não se anuncia; `nome_bebe`/`nome_empresa` antigos ficam só para análises legadas.

Arquitetura aprovada no Notion, ainda não implementada neste código: Análise gratuita (diagnóstico), Mapa Magnético (avulso R$ 147 avulso com acesso permanente ao PDF/biblioteca, sem renovação (combo com Harmonização R$ 197 só proposta), em breve), Meu Ciclo (assinatura em piloto só mensal, R$ 24,90/mês é hipótese; anual só na produção R$ 249/ano (equiv. R$ 20,75/mês), "2 meses grátis" (paga 10, usa 12)) e Nome Magnético Pro (B2B, plano único R$ 119/mês cheio, fundador R$ 97/mês travado enquanto mantiver, clientes ilimitados, white-label completo (logo/capa/cores/textos), harmonização + mapa; créditos 20/mês em proposta (mapa 2, harmonização 1, extra avulso com valor a definir), anual "2 meses grátis" (paga 10, usa 12) R$ 1.190/ano (equiv. R$ 99,17/mês), fundador R$ 970/ano (equiv. R$ 80,83/mês), teste 7 dias com cartão e limite/marca d'água, MCP adicional futuro fora do base). Harmonização registrada: R$ 98. Detalhe e fronteiras: página de arquitetura no Notion, linkada no `AGENTS.md`. Referência técnica dos motores atuais: `CLAUDE.md`, seção Produtos.

### Modelo de negócio atual
Pagamento único por ciclo de 30 dias (não recorrente)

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
- `baby_name_inputs` — dados específicos do produto nome_bebe (sobrenome_familia, data_nascimento_bebe, nomes_candidatos[])
- `company_name_inputs` — dados específicos do produto nome_empresa (nome_socio_principal, data_fundacao, nomes_candidatos[])
- `ai_config` — configuração de IA editável em runtime
- `ai_usage` — log de uso (loop guard)
- `support_tickets` + `support_messages` — suporte
- `faq_categories` + `faq_items` — FAQ editável

### Migrations aplicadas
- `001_nome_magnetico.sql` — schema base completo (schema public no Supabase Cloud)
- `002_expand_analyses.sql` — expansão para 4 triângulos, lições kármics, tendências ocultas, produtos nome_bebe e nome_empresa
- `020_test_users.sql` — campos `is_test` + `test_ends_at` na tabela `profiles`, tabela `trial_redemptions` para rastreabilidade do HQ
- `024_payment_provider.sql` — colunas `payment_provider` (stripe/asaas) e `asaas_payment_id` na tabela `subscriptions`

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

## Comandos Disponíveis / Workflows

- `/criar-projeto` — ordem de criação dos arquivos do zero
- `/criar-pagina` — criar nova página seguindo design system
- `/criar-componente` — criar novo componente React seguindo padrões
- `/criar-api` — criar novo endpoint Astro API
- `/salvar-doc` — documenta feature ou correção no Changelog do Notion

---

## Componentes App Disponíveis (src/frontend/components/app/)

- `TriangleVisualization` — visualiza os triângulos com abas e bloqueios expandíveis (resumo web: só o Triângulo da Vida)
- `KarmicLessons` — exibe lições kármics com cards expansíveis por número
- `HiddenTendencies` — exibe tendências ocultas + barra de frequências 1–8
- `SignatureEvaluation` — critérios objetivos da assinatura (sem radiestesia)
- `BabyNameForm` / `CompanyNameForm` — legado, só análises antigas
- `CompatibilityBadge` — badge de compatibilidade Expressão × Destino com tooltip CSS; props: `compatibilidade`, `size`, `showTooltip`

---

## Pagamentos (Stripe & Asaas)

- Provider ativo de cobrança: Stripe (`payment_provider` pode ainda conter `asaas` em registros históricos).
- Webhook Stripe: `src/pages/api/stripe-webhook.ts`. Endpoint Asaas legado responde 410.
- Detalhe: `docs/architecture/pagamentos-stripe-pix.md`.
- O MCP Stripe atua diretamente conectando-se ao seu ambiente local
- **SEMPRE** usar a chave da conta **Nome Magnético** (não Sincro): `STRIPE_SECRET_KEY` do arquivo `.env` do projeto
- Nunca registrar valor ou prefixo de chave neste arquivo; chaves só via 1Password/ambiente.
- Se visualizar integrações de produtos como "Sincro Sinergia" ou "Sincro Desperta", a chave está errada — trocar pela do `.env`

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
12. Copy e marketing falam só do Triângulo da Vida; Pessoal, Social e Destino são leitura complementar no PDF (24/11/2026, `docs/sops/copy-triangulos.md`). O motor ainda usa `calcularTodosTriangulos` de `triangle.ts` (alinhamento na DEV-352)
13. Ideia/plano fica no Notion; Linear só quando dividido em implementação. Antes de implementar, leia a arquitetura vigente no Notion e a issue do Linear.
14. **DOCUMENTAÇÃO OBRIGATÓRIA**: Todo novo processo, componente reutilizável ou decisão de arquitetura deve ser documentada na pasta `docs/` seguindo a estrutura exata: `architecture/`, `sops/`, `snippets/` ou `devops/`. Nunca crie arquivos `.md` soltos na raiz do `docs/`.

15. **Regras de acesso ao banco no front**: proibido `location.reload()` dentro de `setTimeout`/`setInterval`; proibido `setInterval` chamando API ou Supabase; polling só com endpoint leve (uma query), backoff (5,10,20,40,60 s), limite total de tempo e pausa em `visibilitychange`; preferir Supabase Realtime quando possível.
