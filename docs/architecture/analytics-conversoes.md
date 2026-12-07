# Analytics e Conversões de Pagamento

Última atualização: 2026-11-28 · DEV-356

Este documento descreve a arquitetura de analytics do Nome Magnético para eventos de marketing, checkout, visualização do blog, testes gratuitos e conversões canônicas de pagamento confirmado.

---

## Objetivo

Medir as conversões com a maior precisão possível sem depender apenas do navegador do usuário. O evento canônico de receita (`purchase`) nasce no backend, após a confirmação real do pagamento pelo provedor (Stripe ou Asaas).

---

## Funil Principal (desde jun/2026 — fluxo email-first)

```
sessão
  → analise_gratis_submit   (form /analise-gratuita: nome + data + email → envia PDF por e-mail, sem cadastro)
  → [usuário lê análise no e-mail]
  → [opcional] cadastro na plataforma → área gratuita com score + PDF
  → begin_checkout           (padrão GA4 e-commerce — alimenta Smart Bidding)
  → purchase                 (server-side Measurement Protocol — fonte de verdade de receita)
```

### Mudança em relação ao fluxo anterior

Antes de jun/2026, o fluxo exigia criação de conta para acessar o PDF. O evento `preliminary_analysis_submit` era o topo de funil planejado (nunca chegou a ser implementado) e `analise_gratis_submit` disparava ao criar conta. Com o novo fluxo email-first:

- `analise_gratis_submit` passa a ser o **evento de captura de lead**: dispara quando o formulário nome+data+email é submetido com sucesso, sem necessidade de cadastro.
- `preliminary_analysis_submit` está **depreciado** — não há mais etapa de "preview" separada.
- A tabela `free_analyses_leads` no Supabase registra cada lead e o PDF gerado/enviado.

---

## Camadas de Medição

### 1. GA4 no Navegador
- **Layout Base:** `src/layouts/BaseLayout.astro`
- O script do Google Analytics 4 é carregado apenas após o consentimento de cookies (`nm-cookie-consent=all`). O ID público é injetado a partir da variável `PUBLIC_GA4_MEASUREMENT_ID`.
- Eventos client-side são gerenciados centralizadamente por: `src/frontend/lib/analytics.ts`
- O GA4 permanece ativo. O PostHog não substitui nem desliga esses eventos.

### 1b. PostHog (analytics de produto)

Fonte de funil para Growth. O GA4 continua para Ads, Search Console e remarketing.

- **Snippet:** `src/components/posthog.astro`, incluído no `BaseLayout` (não há layout separado).
- **Liga só com** `PUBLIC_POSTHOG_KEY`. Host: `PUBLIC_POSTHOG_HOST` (padrão `https://us.i.posthog.com`). As duas variáveis são lidas em runtime (`process.env`), no mesmo padrão do GA4, para a VPS injetar o `.env` sem rebuild.
- **Servidor:** `src/backend/analytics/posthog-server.ts` (`posthog-node`). Chave `POSTHOG_API_KEY` ou, se vazia, `PUBLIC_POSTHOG_KEY`. Host `POSTHOG_HOST` ou `PUBLIC_POSTHOG_HOST`. Sem chave, o capture não envia e não lança.
- **Consentimento:** o mesmo banner (`nm-cookie-consent=all`). Sem aceite, o SDK não inicializa.
- **Projeto:** `639826` (US Cloud). `defaults: '2026-05-30'`.
- **Pessoa:** no login, no cadastro bem-sucedido e na sessão das páginas `/app` de quem não é admin, `posthog.identify(user.id, undefined, setOnce)` usa apenas o id do Supabase como identificador. O logout limpa o identificador e qualquer identificação pendente.
- **UTM first-touch:** `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` e `utm_term` da primeira URL ficam em `localStorage` (`nm-utm-first-touch`) só se a chave ainda não existir. No `identify`, os cinco parâmetros vão em `$set_once` com os prefixos `initial_` e `$initial_`. O envio continua atrás do consentimento.
- **Pathname e origem:** `before_send` agrupa `/app/resultado/<id>`, remove referrers do próprio domínio e retira os parâmetros pessoais das URLs de autenticação. Referrers externos são preservados.
- **Session replay:** `disable_session_recording` fica `false`. Depois de `nm-cookie-consent=all`, o init chama `posthog.startSessionRecording()` com `session_recording.maskAllInputs: true`. Sem consentimento o SDK não sobe.
- **Checkout:** após o aceite, o browser envia `ph_distinct_id`, `ph_session_id` e `ph_analytics_consent`. O servidor grava esses dados na metadata do Stripe. O webhook usa o mesmo `distinct_id` e repassa `ph_session_id` em `$session_id` quando presente. O Stripe mantém seu próprio identificador em `stripe_session_id` e no campo legado `session_id`. Sem consentimento registrado no checkout, os eventos PostHog desse fluxo são omitidos.

Eventos canônicos (não usar `free_analyses_leads` como nome de evento — isso continua sendo só a tabela):

| Evento | Onde | Propriedades |
| :--- | :--- | :--- |
| `$pageview` | SDK, no init (defaults `2026-05-30` usam `capture_pageview: history_change`) | automáticas |
| `analise_gratis_submit` | `track()` — lead do form público `/analise-gratuita` (`PublicAnalysisForm`) e o mesmo evento já existente na análise gratuita logada (`FreeAnalysisForm`) | — |
| `begin_checkout` | PostHog: `captureBeginCheckout` no POST `/api/create-checkout` (landing, preços, comprar e dashboard). GA4: `trackBeginCheckout` no mesmo POST | PostHog: `product_type`, `payment_method`, `value`, `currency=BRL`, `$session_id` quando disponível. GA4: `value`, `currency=BRL`, `payment_method` |
| `cta_click` | listener delegado em `posthog.astro` nos elementos com `data-cta-id` | `cta_id`, `position` (`data-cta-position`) |
| `scroll_depth` | `posthog.astro`, só `/` e `/nome-social`, cada marco uma vez por pageview | `percent` (`25` \| `50` \| `75` \| `100`), `path` |
| `resultado_view` | `/app/resultado/[id]` quando a análise completa é exibida | `analise_id`, `score` |
| `view_offer` | preço no checkout (`CheckoutFlow` / `CheckoutModal`) e upsell do resultado | — |
| `purchase` | PostHog: webhook Stripe, depois da subscription — `checkout.session.completed` com `payment_status=paid` (cartão) e `checkout.session.async_payment_succeeded` (Pix). GA4: `sendGa4Purchase` no mesmo ponto. Nenhum dos dois passa por `trackPurchaseConfirmed` | PostHog: `value` (`amount_total/100`), `currency`, `payment_method` (`card` \| `pix`), `stripe_session_id`, `session_id` legado, `$session_id` quando disponível, `product`, `plan`. GA4: `transaction_id` (session id Stripe), `value`, `currency`, `items` |
| `checkout_error` | `checkout.session.async_payment_failed` | as mesmas props, `payment_method=pix` |
| `checkout_abandoned` | `checkout.session.expired` | `value`, `currency`, `session_id`, `product`, `plan` |

Cada evento sai uma vez por destino. O uuid do PostHog é v5 de `evento + session_id` (e o mesmo valor vai em `$insert_id`). Cartão e Pix da mesma sessão, ou retry do Stripe, não geram dois `purchase`. O GA4 usa `transaction_id` = id da sessão em `sendGa4Purchase`. `trackPurchaseConfirmed` não envia PostHog nem um segundo purchase ao GA4, para não contar a receita duas vezes.

O GA4 mantém os eventos e os pontos de emissão existentes. No PostHog, `begin_checkout` sai uma vez, após a resposta bem-sucedida que cria a sessão Stripe. Se o preço mudar, a tentativa que pede confirmação não emite o evento.

Durante 30 dias após a publicação, `checkout_start`, `checkout_redirect_start` e `checkout_started` mantêm a série histórica com `deprecated: true` e `replaced_by: begin_checkout`. `payment_confirmed` usa os mesmos marcadores com `replaced_by: purchase`. Growth pode migrar os relatórios para os eventos canônicos antes da remoção.

A confirmação de sessão compartilhada, pessoa única e origem no painel depende da validação integrada em TESTE com eventos sintéticos. O PostHog fica desativado para o checkout antes do aceite.

### 2. Eventos Client-side Implementados

| Evento | Tipo | Descrição | Parâmetros |
| :--- | :--- | :--- | :--- |
| `analise_gratis_submit` | Custom | **Lead capturado**: formulário email-first submetido com sucesso em `/analise-gratuita`. PDF enviado por e-mail sem cadastro. | — |
| `pdf_downloaded` | Custom | Disparado após o download de um PDF ser bem-sucedido na plataforma (área logada). | `produto`: `'analise_gratuita' \| 'nome_social' \| 'nome_bebe' \| 'nome_empresa'` |
| `begin_checkout` | Padrão GA4 | `trackBeginCheckout` no POST `/api/create-checkout` (cartão ou PIX no Stripe). Smart Bidding. O `checkout_start` continua no clique que abre o modal. | `value`, `currency=BRL`, `payment_method` |
| `checkout_start` | Custom | Evento interno de início de checkout (mantido para série histórica). Use `begin_checkout` para relatórios GA4. | `produto`, `preco`, `promocao`, `origem` |
| `blog_view` | Custom | Disparado ao acessar a home do blog `/blog`. | `categoria`: `'todos' \| slug_da_categoria` |
| `blog_article_view` | Custom | Disparado ao ler um artigo individual `/blog/slug`. | `article_title`, `article_slug` |
| `blog_cta_click` | Custom | Disparado quando o usuário clica em um link de CTA no box do artigo. | `destination_url`, `origin_article` |
| `purchase_complete` | Custom | Indica retorno visual ao app após o checkout. Usado apenas para diagnóstico e UX (não para receita oficial). | `produto` |
| `calculadora_submit` | Custom | Widget calculadora auxiliar em landing pages. Não é o evento principal de funil. | `origem` |
| `preliminary_analysis_submit` | **DEPRECATED** | Removido do fluxo em jun/2026. Nunca chegou a ser implementado no código de produção. | — |

> **Nota sobre eventos de blog:** `blog_view`, `blog_article_view` e `blog_cta_click` são disparados via `window.gtag` diretamente nos arquivos `.astro` (não via wrapper `track()`). Todos possuem guard de consentimento (`nm-cookie-consent=all`) e filtro anti-admin (`nm-user-role !== 'admin'`) desde jun/2026.

---

## Exclusão de Tráfego de Administradores (Filtro Anti-Ruído)

Para evitar poluir os dados do Google Analytics com visualizações e testes feitos pela equipe interna e administradores, o sistema usa uma flag no `localStorage` do navegador:

1. Ao acessar o painel (`/app`), o sistema avalia via servidor se o perfil logado possui a role `'admin'`.
2. Se o usuário for administrador, o script grava no navegador a flag:
   `localStorage.setItem('nm-user-role', 'admin')`.
3. Se não for administrador (ou deslogar), a flag é removida.
4. O wrapper global `track()` em `src/frontend/lib/analytics.ts` verifica a existência da flag e, se ativa, **cancela o envio de qualquer evento** para o `window.gtag`.
5. Os eventos de blog (disparados via `window.gtag` direto nos arquivos `.astro`) também verificam a flag manualmente antes de disparar.

---

## Conversão Canônica Server-side (Fonte da Verdade)

Para receita e conversão de pagamento confirmado, a fonte da verdade é o backend:
```text
Webhook Stripe -> createSubscription -> sendGa4Purchase -> GA4 purchase (uma vez)
Webhook Stripe -> createSubscription -> PostHog purchase (posthog-node, uma vez por sessão)
```

1. **Captura no Checkout:** Ao iniciar o checkout, o backend lê o `client_id` do cookie `_ga` (`getGaClientIdFromRequest`) e o `distinct_id` do PostHog (body `ph_distinct_id` ou cookie `ph_*_posthog`) e grava os dois nos metadados da sessão Stripe (`ga_client_id` e `ph_distinct_id`).
2. **Confirmação no Webhook:** Com `checkout.session.completed` (`payment_status=paid`, cartão) ou `checkout.session.async_payment_succeeded` (Pix), `/api/stripe-webhook` chama `sendGa4Purchase` (`src/backend/analytics/ga4-mp.ts`) e, à parte, o `purchase` do PostHog via `posthog-node`. `checkout_error` e `checkout_abandoned` saem na falha do Pix e na sessão expirada. Nenhum `purchase` passa por `trackPurchaseConfirmed`. Sem `ga_client_id`, o client id do GA4 é um fallback derivado do session id (`resolveGaClientId`).
3. **Disparo GA4 Measurement Protocol:** POST para `https://www.google-analytics.com/mp/collect` com `transaction_id` = id da sessão Stripe. Sem `GA4_MEASUREMENT_ID` ou `GA4_API_SECRET`, o envio é no-op e não lança erro. O uuid v5 do PostHog (`evento + session_id`, também em `$insert_id`) impede um segundo `purchase` no PostHog se cartão e Pix, ou um retry do Stripe, dispararem de novo.

O `begin_checkout` de e-commerce no GA4 (`value`, `currency=BRL`, `payment_method`) sai de `trackBeginCheckout` no clique que chama `POST /api/create-checkout`, com o mesmo consentimento do GA4 (`nm-cookie-consent=all`) e o filtro de admin. No PostHog, o mesmo POST chama `captureBeginCheckout` uma vez, com `payment_method`.

---

## Atribuição paga e fila de compra (DEV-353 · DEV-356)

Liga com `PAID_ATTRIBUTION_ENABLED=1`. Sem a flag vale o caminho legado acima.

```
entrada com utm_source/utm_medium pagos + utm_id numérico (gclid/fbclid opcionais)
  → banner: analytics + anúncios → POST /api/analytics/paid-preferences
      → nm_paid_visitors (cookie httpOnly nm-paid-visitor; primeiro clique vale 7 dias)
  → POST /api/create-checkout → nm_paid_checkout_snapshot → metadata.paid_attribution_ref
  → webhook pago (cartão, ou Pix em completed/async_payment_succeeded)
      → nm_enqueue_purchase: 1 linha por pedido (stripe session id) e destino (posthog, ga4)
      → drainPurchaseDeliveries → outcome sent | skipped | failed (retry com backoff)
```

| Situação | Resultado esperado |
| :--- | :--- |
| UTM interna (`utm_source=app_chat`), autorreferência ou segundo clique dentro de 7 dias | primeiro clique preservado |
| Recusa ou revogação do consentimento | visitante perde `click`/`ga`; snapshots perdem o clique; checkout sem `paid_attribution_ref` nem `ph_distinct_id`; nada na fila |
| Consentimento trocado depois do checkout (`consent_epoch` diferente) | PostHog e GA4 `skipped` |
| Pix pendente ou expirado | sem assinatura e sem linha na fila |
| Pix pago com o cliente na página | chega em `checkout.session.completed` já `paid`; o método vem do PaymentIntent (`resolvePaidCheckoutMethod`), não é `card` |
| Reentrega do mesmo evento Stripe | `createSubscription` não recria; fila `on conflict do nothing`; mesma contagem |
| Destino sem configuração (PostHog sem chave, GA4 sem `GA4_API_SECRET` ou sem `client_id`) | `skipped`, nunca `failed` |
| Meta | Pixel `PageView` no navegador. `Purchase` via CAPI não implementado: a fila não grava `meta` |

### Diagnóstico (Supabase, só leitura)

Conciliação por pedido pago nos últimos 7 dias: assinatura, valor, método e resultado por destino.

```sql
select s.stripe_session_id as pedido, s.amount_paid, s.created_at,
       max(d.payload->>'paymentMethod') as metodo,
       max(d.outcome) filter (where d.destination = 'posthog') as posthog,
       max(d.outcome) filter (where d.destination = 'ga4') as ga4,
       max(d.attempts) as tentativas,
       count(d.*) filter (where d.finished_at is null) as abertas
from public.subscriptions s
left join public.nm_purchase_deliveries d on d.order_id = s.stripe_session_id
where s.payment_provider = 'stripe' and s.created_at > now() - interval '7 days'
group by 1, 2, 3 order by 3 desc;
```

Pedido sem linha na fila = compra sem atribuição consentida (caminho legado). Duplicata impossível por chave primária `(order_id, destination)`; para conferir: `select order_id, destination, count(*) from public.nm_purchase_deliveries group by 1, 2 having count(*) > 1;`.

Métricas de relatório: **volume** = contagem de eventos; **conversão observada** = funil ordenado por pessoa no PostHog; **compra atribuída** = linha `sent` com `paid_campaign_id` conciliada a uma assinatura Stripe paga. Não somar as três.

### Homologação em TESTE (28/11/2026)

Local com Supabase TESTE, Stripe sandbox e `stripe listen`, `PAID_ATTRIBUTION_ENABLED=1` e `APP_URL=http://localhost:4321`. Origem sintética rotulada (`utm_id=356001`, `utm_campaign=dev356_sintetico`), sem alegar conversão de anúncio real. PostHog e GA4 sem chave no TESTE: a prova é a fila, não o painel. Evidência e IDs na DEV-356.

---

## Planilha Google Sheets — Relatório Semanal

**Arquivo:** "Relatório Semanal Google Analytics - Nome Magnético"  
**Drive:** `1Que6Gxb_THVOQmUZVQhmjuYpxl3Xx_St`  
**Atualização:** semanal (extensão nativa Google Analytics for Sheets)

### Abas configuradas

| Aba | Métricas | Filtro de eventos |
|---|---|---|
| `nm_dados_trafego` | sessions, pageViews por source/page | — |
| `nm_dados_vendas_produtos` | itemsPurchased, itemRevenue | `purchase` (implícito) |
| `nm_eventos_conversao` | eventCount por data+eventName | `analise_gratis_submit`, `pdf_downloaded` *(ver nota abaixo)* |
| `nm_blog_geral` (CTA) | eventCount por artigo origem/destino | `blog_view`, `blog_cta_click` |
| `nm_blog_geral` (artigos) | eventCount por título/slug | `blog_article_view` |
| `nm_blog_geral` (geral) | eventCount + purchaseRevenue | todos |

> **⚠️ Atenção (jun/2026):** A aba `nm_eventos_conversao` ainda contém `preliminary_analysis_submit` no filtro. Este evento nunca disparou e está depreciado no novo fluxo. Recomenda-se remover do filtro e substituir por `begin_checkout` para acompanhar o funil completo: `analise_gratis_submit → begin_checkout → purchase`.

### Filtro atualizado recomendado para `nm_eventos_conversao`

```json
{
  "filter": {
    "fieldName": "eventName",
    "inListFilter": {
      "values": [
        "analise_gratis_submit",
        "begin_checkout",
        "pdf_downloaded"
      ]
    }
  }
}
```

---

## Guia de Configuração Manual do Google Analytics 4 (GA4)

### Passo 1: Configurar a Exclusão de Acessos Administrativos por IP (Complementar)
Embora tenhamos o bloqueio de administradores logados via `localStorage`, é recomendável bloquear visualizações na Landing Page pública (antes do login) usando seu endereço de IP:
1. No GA4, vá em **Administrador** → **Fluxos de dados** → selecione o fluxo → **Definir as configurações da tag** → **Definir tráfego interno**.
2. Crie uma regra com seu IP público. Ative o filtro em **Filtros de dados**.

### Passo 2: Criar as Dimensões Personalizadas (Custom Dimensions)
Para ver os parâmetros dos eventos de blog nos relatórios:

| Nome da Dimensão | Parâmetro do Evento | Escopo |
| :--- | :--- | :--- |
| `Categoria do Blog` | `categoria` | Evento |
| `Título do Artigo` | `article_title` | Evento |
| `Slug do Artigo` | `article_slug` | Evento |
| `URL de Destino do CTA` | `destination_url` | Evento |
| `Artigo de Origem do CTA` | `origin_article` | Evento |
| `Produto` | `produto` | Evento |
| `Valor` | `valor` | Evento |

### Passo 3: Marcar os Eventos Principais como Conversão (Key Events)
1. Vá em **Administrador** → **Exibição de dados** → **Eventos**.
2. Marque como evento de conversão:
   - `analise_gratis_submit` — captura de lead via formulário email-first
   - `begin_checkout` — intenção de compra (Smart Bidding)
   - `purchase` — venda confirmada server-side

---

## Estratégia de Tráfego Pago: Facebook Conversions API (CAPI)

*(Não implementado — planejado para quando campanhas pagas forem ativadas)*

Fluxo via n8n (`N8N_WEBHOOK_TRANSACIONAL`):
1. Após confirmação de pagamento Stripe, n8n envia evento `Purchase` para a Graph API do Facebook.
2. Usar `event_id = transaction_id` para deduplicação automática com o pixel do browser.
3. Hash SHA-256 de `email` e `telefone` no campo `user_data`.
4. Endpoint: `POST https://graph.facebook.com/v19.0/{PIXEL_ID}/events`

---

## Integração com Planilhas (Google Sheets) via GA4 API

Tabela de referência para queries na extensão:

| Métrica | Métricas na API | Dimensões | Filtro de Evento |
| :--- | :--- | :--- | :--- |
| Leads capturados (email-first) | `eventCount` | `date`, `eventName` | `eventName == analise_gratis_submit` |
| Entrada no checkout | `eventCount` | `date`, `eventName` | `eventName == begin_checkout` |
| Vendas (receita) | `eventCount`, `purchaseRevenue` | `date`, `eventName` | `eventName == purchase` |
| Downloads de PDF | `eventCount` | `date`, `eventName`, `customEvent:produto` | `eventName == pdf_downloaded` |
| Blog — acessos home | `eventCount` | `date`, `eventName` | `eventName == blog_view` |
| Blog — leituras de artigos | `eventCount` | `date`, `customEvent:article_title`, `customEvent:article_slug` | `eventName == blog_article_view` |
| Blog — cliques CTA | `eventCount` | `date`, `customEvent:origin_article`, `customEvent:destination_url` | `eventName == blog_cta_click` |

> Para dimensões customizadas, o prefixo `customEvent:` é obrigatório na API do GA4.

## Lead da análise grátis no PostHog (DEV-383)

`analise_gratis_submit` sai **só do servidor**, em `POST /api/teste-bloqueio`, um evento por linha de `free_analyses_leads`. O payload é montado em `src/backend/analytics/free-analysis-submit.ts`.

| Situação | `distinct_id` | O que vai |
| --- | --- | --- |
| Consentimento total (`nm-cookie-consent=all`) | o do SDK, enviado pelo navegador em `posthog_distinct_id` | todas as propriedades, `uuid` v5 de `analise_gratis_submit:<lead.id>` (dedupe), `analytics_consent: true`, `$process_person_profile: false` |
| Sem consentimento | uuid aleatório a cada envio, sem relação com o lead | valores fixos de `product_type` e `source`; `analytics_consent: false`, `$process_person_profile: false`, `$geoip_disable: true`; horário reduzido ao meio-dia (São Paulo) do dia |

A contagem sem consentimento omite identificadores de lead, propriedades individuais e UTMs, cujos valores podem ser únicos por pessoa. Use o evento apenas no total diário. A anonimização depende da possibilidade de associação direta ou indireta, inclusive por metadados disponíveis na ingestão. [LGPD, arts. 5º, XI, e 12](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm) · [Guia de cookies da ANPD](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia_orientativo_cookies_e_protecao_de_dados_pessoais)

O navegador não manda o evento ao PostHog quando a resposta traz `posthogSubmitQueued: true` (só ao GA4, que segue o consentimento). Entre 25/11 e a DEV-383 o servidor só enviava com consentimento, e cerca de 89% dos leads não apareciam no PostHog. Conferência: contar `analise_gratis_submit` por dia (`count()`) contra `free_analyses_leads` no fuso de São Paulo.

## Navegação, checkout e caminho do chat (DEV-345)

| Evento ou propriedade | Quando | Precisa de consentimento |
| --- | --- | --- |
| `nm_pagina_anterior` em `$pageview` | toda visualização: caminho da página anterior no site, `(direto)` ou `(externo)`. Vem do navegador, sem gravar nada | não (segue a regra do `$pageview`) |
| `checkout_viewed` (`product_type`, `surface`: `pagina` ou `modal`) | entrada na página de checkout ou abertura do modal | sim |
| `begin_checkout` | sessão Stripe criada | sim |
| `purchase_complete` (`product_type`, `caminho`) | volta do Stripe com sucesso: `/app` (aviso) ou o chat (`/app/analise/nome-social`, compra feita pelo chat). Só UX | sim |
| `purchase` | webhook Stripe, fonte da receita | sim (metadata) |
| `suggestions_shown`, `gerar_mais_clicked`, `artistic_section_viewed`, `baby_window_viewed` | chat | sim |
| `caminho` (`dia_a_dia`, `artistico`, `bebe`) | eventos do funil, metadata `ph_caminho` do Stripe e `purchase` | sim |

`artistic_section_viewed` indica que a seção foi entregue na tela, não que foi rolada até ficar visível. O mesmo retorno também dispara `purchase_complete` no GA4.

**Limite:** sem consentimento total o PostHog usa memória, e cada carregamento de página abre pessoa e sessão novas. Nesse grupo, `nm_pagina_anterior` mostra as transições agregadas, mas não a jornada de uma pessoa.

Funil sugerido: `chat_caminho_escolhido` → `chat_completed` → `suggestion_selected` → `nm_paywall_cta_clicked` → `checkout_viewed` → `begin_checkout` → `purchase`, quebrado por `caminho`.

Na contagem diária da DEV-383, o servidor usa dois UUIDv4 independentes (evento e distinct_id) e envia um lote sem sent_at. O SDK 5.56.1 acrescenta a hora atual ao envelope mesmo quando recebe o UUID explícito. A hora de chegada e outros metadados gerados pelo destino precisam de verificação em TESTE. [API de captura do PostHog](https://posthog.com/docs/api/capture)
