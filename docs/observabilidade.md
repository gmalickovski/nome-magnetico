# Observabilidade — Sentry

Complemento de [devops/sentry.md](devops/sentry.md). O SDK continua desligado sem DSN. No servidor ele só liga em `production` (ou com `SENTRY_ENABLED=true`).

## Ambientes

| Onde | Ambiente | Envia evento? |
| --- | --- | --- |
| VPS (`APP_ENV=production` ou `NODE_ENV=production`) | `production` | sim, com DSN |
| Browser com a meta `nm-sentry-environment` | o valor da meta (o mesmo do servidor) | sim, quando o SDK está ligado |
| Browser sem essa meta | `development` | a meta de DSN também não existe nesse HTML; se o SDK iniciar mesmo assim, o ambiente não cai em `production` |
| localhost, `127.0.0.1`, `::1`, `0.0.0.0` | qualquer | não. O `beforeSend` descarta o evento (hostname da página no cliente, `event.request.url` no servidor) |

`SENTRY_ENABLED=true` ainda permite um smoke fora de production. O descarte de host local continua valendo.

## Release

O release é a tag do deploy (`github.ref_name`, no formato `vX.Y.Z`).

- O build recebe `SENTRY_RELEASE`. Com `SENTRY_AUTH_TOKEN`, o plugin `@sentry/astro` usa `release.name` nesse valor para o upload de source maps. Sem o token o upload segue desligado e o build passa.
- Na VPS, o workflow exporta `SENTRY_RELEASE` antes do `pm2 restart --update-env` (o `pm2 start` de fallback herda o mesmo export). O `dotenv` do `start.mjs` não sobrescreve variável já definida.
- O servidor manda esse valor no `Sentry.init`. O browser lê a meta `nm-sentry-release`.

## Tag `fluxo`

Erros não tratados no middleware ganham a tag quando o pathname está na tabela. Rotas que capturam o próprio erro (e respondem 4xx/5xx ou 200 no webhook) chamam `reportRouteError` (ou o antigo `captureFluxoException`) só na falha inesperada: Stripe, Supabase, n8n, 500. Não entra validação (400), 401 de secret ou assinatura inválida do webhook.

| `fluxo` | Rotas |
| --- | --- |
| `checkout` | `POST /api/create-checkout` |
| `stripe_webhook` | `POST /api/stripe-webhook` (processamento e o fetch ao n8n transacional) |
| `resultado_gratis` | `GET /app/resultado/*`, `POST /api/analyze` (gera a análise gratuita; a mesma rota também atende Nome Social), `POST /api/analyze-live` |
| `notify_expiring` | `POST /api/internal/notify-expiring` (falha ao consultar ou ao enviar o aviso) |
| `leads` | `POST /api/save-lead`, `GET /obrigado`, opt-in da análise grátis (`marketing.free_analysis_completed` para o n8n) |
| `suporte_contato` | `POST /api/support/contact` (falha ao gravar o ticket ou ao enviar o aviso interno por e-mail). Se só o e-mail falha, o ticket permanece gravado e a pessoa recebe sucesso. Também `GET /api/support/tickets/*` |
| `nomes_dia_a_dia` | `POST /api/regenerate-suggestions`; `POST /api/analyze` quando a análise é paga no caminho dia a dia |
| `nomes_artistico` | `POST /api/artistic-names` (erro e aviso quando a IA cai e o banco local completa); `/api/analyze` pago no caminho artístico |
| `nomes_bebe` | `POST /api/baby-names`; `/api/analyze` pago no caminho bebê |
| `questionario` | `POST /api/decide-live`, `/api/adaptive-interview`, `/api/evaluate-name`, `/api/score-live`, `/api/chat-reading-summary` |
| `pdf` | `GET /api/generate-pdf`, `GET /api/download-pdf`, e todo `logError({ type: 'pdf_generation' })` |
| `painel_analise` | `/app/analises`, falha de banco em `/app/resultado/[id]`, `/api/analysis-status`, `/api/chat-resume`, `/api/chat-resume/mark-pdf`, `/api/recalculate-v3`, `/api/delete-analysis`, `/api/analyses/*` |
| `ia` | fallback Groq → OpenAI (aviso), Groq e OpenAI esgotados (`QUOTA_EXCEEDED`), Loop Guard e `AI_TIMEOUT` (via `logError`), `/api/internal/ai-polish` |
| `conta` | `/api/user/*`, `/api/auth/*`, `/api/request-refund`, `/api/redeem-trial`, `/api/access/*`, `/api/client-messages/*` |
| `ops` | `/api/ops/*`, `/api/admin/*`, `/api/cms/*`, `/api/internal/mcp/*`, `/api/internal/client-mcp/*`, `/api/internal/support/*`, `/api/internal/paid-*`. Também `logError({ type: 'other' })` sem fluxo próprio |

O `extra` dessa tag não leva e-mail, nome, token nem texto de análise.

### Como uma rota reporta (DEV-379)

Use `reportRouteError(fluxo, erro, ctx)` de `src/sentry/fluxo.ts` no `catch` (ou no `if (error)`) que responde **5xx**. Erro 4xx de validação, 401 e 404 não passam por ali.

- `ctx` aceita `rota`, `caminho` (`dia_a_dia`, `artistico`, `bebe`), `productType`, `fase`, `analysisId` e `status`. Viram tags (`rota`, `caminho`, `product_type`, `fase`, `http_status`); valor com espaço ou texto livre é descartado.
- O id da análise vai como `registro_id`: o scrub filtra chaves que contêm "analys"/"análise".
- `extra` só com escalares. Chaves com e-mail, nome, nascimento, telefone, token, prompt ou texto são descartadas antes do envio.
- Objeto de erro do Supabase vira `Error` com `código: mensagem`, para o Sentry agrupar.
- Aviso sem exceção (ex.: fallback de provedor): `reportFluxoWarning(fluxo, mensagem, ctx)`.
- `logError()` (`src/backend/utils/error-logger.ts`) grava em `error_logs` **e** manda ao Sentry com o `type` como `fase` e em `extra.error_log_type`. `warning` vai como aviso, `info` não vai. Se a rota já reportou, passe `alreadyReported: true` para não duplicar.
- `getAnalysis()` devolve `null` só quando a linha não existe (`PGRST116` ou id que não é UUID). Erro de banco lança `AnalysisLookupError`: a rota responde 5xx e o Sentry recebe.
- O middleware usa `fluxoForPath` para marcar o que escapa sem tratamento. Rota nova de fluxo crítico: incluir em `fluxoForPath` e no teste `src/sentry/fluxo.test.ts`.
