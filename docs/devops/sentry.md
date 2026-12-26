# Sentry — erros em produção

Monitoramento de erros não tratados do Nome Magnético no projeto Sentry **studio-mlk / nome-magnetico** (região `https://de.sentry.io`).

O app é Astro 5 com adapter Node na VPS, não Next.js. O SDK é `@sentry/astro`. O projeto no Sentry foi criado como `javascript-nextjs`; eventos do SDK Astro entram no mesmo projeto.

Issue: [DEV-97](https://linear.app/studio-mlk/issue/DEV-97/integrar-sentry-no-nome-magnetico-erros-em-producao).

Ruído local, release e a tag `fluxo`: [observabilidade.md](../observabilidade.md).

## Erros dos fluxos do produto (DEV-378)

Visão geral da revisão de 04/12/2026. Cada fluxo que o Guilherme acompanha deve chegar ao Sentry com a tag `fluxo`, o caminho do chat quando houver e sem dado pessoal.

| Fluxo | Rotas | `fluxo` | Parte |
|---|---|---|---|
| Nomes, dia a dia | `/api/analyze` (paga), `/api/regenerate-suggestions`, `/api/recalculate-v3` | `nomes_dia_a_dia` | DEV-379 (servidor), DEV-380 (navegador) |
| Nomes, artístico | `/api/artistic-names` | `nomes_artistico` | DEV-379, DEV-380 |
| Nomes, bebê | `/api/baby-names` | `nomes_bebe` | DEV-379, DEV-380 |
| Questionário e leitura ao vivo | `decide-live`, `adaptive-interview`, `evaluate-name`, `score-live`, `chat-reading-summary` | `questionario` | DEV-379, DEV-380 |
| PDF | `generate-pdf`, `download-pdf`, `chat-resume/mark-pdf` | `pdf` | DEV-379, DEV-380 |
| Painel de análise | `/app/analises`, `analysis-status`, `chat-resume`; em `/app/resultado/[id]`, falha ao carregar a análise ou montar o painel | `painel_analise` | DEV-379, DEV-380 |
| Resultado da análise grátis | `/app/resultado` (acompanha o processamento), `/api/analyze` grátis, `/api/analyze-live` | `resultado_gratis` | já existia |

Partes: DEV-379 (servidor, detalhe em "Tag `fluxo` no servidor"), DEV-380 (navegador, detalhe em "Erros do navegador"), DEV-381 (release e source maps; ainda aberta: sem ela os eventos chegam sem release e com código minificado) e DEV-382 (ruído, hidratação, alertas; uma regra de alerta por fluxo).

Pronto quando uma falha forçada em cada fluxo aparece no Sentry com a tag e os eventos novos chegam com release e stack legível.

## Quando o SDK envia

O SDK só inicia se houver DSN **e** o ambiente resolvido for `production`.

Ordem do ambiente: `SENTRY_ENVIRONMENT`, depois `VERCEL_ENV`, depois `APP_ENV`, depois `NODE_ENV=production`.

- Sem DSN: desligado.
- Ambiente local (qualquer valor que não seja `production`): desligado, mesmo com DSN no `.env`.
- `SENTRY_ENABLED=true`: liga fora de production (smoke local).
- `SENTRY_ENABLED=false`: desliga mesmo em production.

Tracing, Session Replay e instrumentação de SDKs de IA ficam fora. `tracesSampleRate` é `0`.

## Rotinas agendadas (DEV-403)

| Rotas implementadas | Monitor | Estado observado em 07/12/2026 | Cron e fuso do disparo |
|---|---|---|---|
| `POST /api/internal/notify-expiring` | `nm-access-lifecycle` | Renovação diária ativa, workflow `9XvOsaMgX3tVFVNz`, versão `27b243dd-874a-4cdc-90c2-c0f19f1c8dfb`. Chama exclusivamente esta rota em modo execução. | `0 9 * * *`, America/Sao_Paulo. |
| `POST /api/internal/access-lifecycle` | Nenhum | Alias manual do mesmo job. A execução manual preserva a resposta e não alimenta o monitor diário. | — |
| `POST /api/internal/paid-conversions` | `nm-paid-conversions` | [Reprocessamento manual](dev353-medicao-midia-paga.md). Buscas no n8n não localizaram rotina agendada. | `null`, sem check-ins. |
| `POST /api/internal/paid-operations` | Nenhum | Os exemplos DEV-353 usam disparo manual em TESTE. | Sem recorrência confirmada. |

Cada execução monitorada emite `in_progress`, seguido de `ok` ou `error` com o mesmo ID e a duração. A configuração usa fuso `America/Sao_Paulo`, margem de 10 minutos e duração máxima de 10 minutos. As rotas autenticam antes do check-in. Dry-run, recursos desativados e recusas de autenticação ficam fora do monitor. Falhas de consulta, de envio no ciclo de acesso, de limpeza ou entregas com tentativas esgotadas contam como erro. Conversões com reenvio programado ficam no fluxo normal de retry. As respostas e exceções dos jobs são preservadas. O check-in contém apenas identificação técnica do monitor e estado da execução, sem corpo da requisição, pessoas, pedidos ou detalhes do erro.

O envio exige DSN, SDK habilitado e ambiente `production`. Antes da publicação, conferir capacidade para um monitor no plano da organização. Após o deploy aprovado, verificar o primeiro disparo natural das 09:00 de Brasília: um início e uma conclusão com o mesmo ID no monitor `nm-access-lifecycle`. O primeiro check-in pode criar ou atualizar o monitor. Usar o alias manual para reprocessar sem afetar o sinal das 09:00; uma chamada direta em modo execução à rota agendada também emitiria check-in. [Documentação do Sentry Crons para Astro](https://docs.sentry.io/platforms/javascript/guides/astro/crons/)

O teste `src/pages/api/internal/scheduled-crons.test.ts` chama os três handlers POST com registros sintéticos e mock do SDK. Para desfazer a instrumentação de um job, restaurar a expressão para `null`; caso já exista monitor remoto, o Infra precisa desativá-lo separadamente para evitar alertas de ausência.

## Variáveis

Colocar na VPS (`/var/www/webapp/nome-magnetico/.env`, lido pelo `start.mjs`) e no ambiente do Cursor Cloud Agents. Não commitar o valor do DSN.

| Variável | Obrigatória | Onde | Função |
| --- | --- | --- | --- |
| `SENTRY_DSN` | sim | VPS + Cursor Cloud | DSN do servidor. O browser recebe o mesmo valor em runtime, via meta tag, só quando o SDK está ligado. |
| `PUBLIC_SENTRY_DSN` | alias | VPS + Cursor Cloud | Aceito se `SENTRY_DSN` estiver vazio. Prefixo público do Astro. |
| `NEXT_PUBLIC_SENTRY_DSN` | alias | VPS + Cursor Cloud | Nome citado no DEV-97. Aceito no servidor como alias. O Vite não expõe `NEXT_PUBLIC_` ao bundle; o HTML é montado em runtime. |
| `SENTRY_ENVIRONMENT` | não | VPS | Força a tag de ambiente (`production`, `preview`). |
| `SENTRY_RELEASE` | não | build (Actions) + runtime (VPS) | Nome do release, igual à tag do deploy (`github.ref_name`). O workflow grava `dist/RELEASE` e o `start.mjs` define a variável no processo (DEV-381); o `export` antes do `pm2 restart --update-env` é só reforço. Sem a variável o evento segue sem release. Com `SENTRY_AUTH_TOKEN`, o upload de source maps usa o mesmo nome. |
| `SENTRY_ENABLED` | não | local | `true` liga um smoke fora de production. |
| `SENTRY_ORG` | no build, se houver token | GitHub Actions | Default no código: `studio-mlk`. |
| `SENTRY_PROJECT` | no build, se houver token | GitHub Actions | Default no código: `nome-magnetico`. |
| `SENTRY_URL` | no build, se houver token | GitHub Actions | Default no código: `https://de.sentry.io`. |
| `SENTRY_AUTH_TOKEN` | não | **só o build** | Upload de source maps. Sem token o build passa e o stack chega minificado. |

O DSN não entra no bundle de CI. O workflow de deploy não grava o DSN no `.env` de build de propósito.

### Token de source maps

Guilherme cria em Sentry → Settings → Auth Tokens (org `studio-mlk`):

- scopes: `project:releases` e `org:read`
- secret no GitHub: `SENTRY_AUTH_TOKEN`, no job de deploy (o workflow já lê esse secret)
- não colocar o token no `.env` de runtime da VPS

Enquanto o token não existir, erros ainda aparecem. O trecho de código fica minificado.

## O que é enviado

- Exceções não tratadas no servidor: o middleware chama `captureException` e relança.
- Exceções no browser: `sentry.client.config.ts` inicia o SDK quando a meta `nm-sentry-dsn` existe. A meta só é renderizada com o SDK ligado.
- Handlers globais do SDK pegam erro de página e promise rejeitada depois do `init`.

`logError()` grava em `error_logs` (detalhe operacional no Supabase) e também avisa o Sentry.

### Tag `fluxo` no servidor (DEV-379)

Rota que pega o erro e responde 500 chama `reportRouteError(fluxo, erro, extra)` (`src/sentry/fluxo.ts`). Erro 4xx de validação não vai ao Sentry. `extra` só com escalares (`rota`, caminho do chat, produto, fase, id da análise); nunca e-mail, nome, data de nascimento ou texto de análise.

| `fluxo` | O que cobre |
|---|---|
| `nomes_dia_a_dia` | `/api/analyze` (paga), `/api/regenerate-suggestions`, `/api/recalculate-v3` |
| `nomes_artistico` | `/api/artistic-names` (inclui aviso quando a IA cai para o banco local) |
| `nomes_bebe` | `/api/baby-names` |
| `questionario` | `decide-live`, `adaptive-interview`, `evaluate-name`, `score-live`, `chat-reading-summary` |
| `pdf` | `generate-pdf`, `download-pdf`, `chat-resume/mark-pdf` |
| `painel_analise` | `/app/analises`, `analysis-status`, `chat-resume`, `analyses/*`; em `/app/resultado/[id]`, falha ao carregar a análise ou montar o painel |
| `ia` | fallback Groq → OpenAI e `QUOTA_EXCEEDED`/`AI_TIMEOUT` (aviso, sem prompt) |
| `conta` | cadastro, perfil, reembolso, trial (`/api/auth/*`, `/api/user/*`, `request-refund`) |
| `ops` | admin (`/api/ops/*`, `/api/cms/*`, `/api/internal/*`) |

`/app/resultado` continua `resultado_gratis` no middleware (a página acompanha a análise grátis em processamento); só as duas falhas acima usam `painel_analise`.

`getAnalysis` devolve `null` só quando a análise não existe. Erro do banco lança `AnalysisLoadError`, e a rota responde 500 em vez de 404.

`analysis_id` chega ao Sentry quando é UUID; qualquer outro valor nessa chave continua `[Filtered]`.

`logError()` também avisa o Sentry (tag `type` e o `fluxo` do tipo). Quem já reportou por conta própria passa `sentry: false` para não duplicar. `fluxoForPath` cobre as rotas novas, então o que escapa sem tratamento chega ao middleware com a tag certa.

## Scrubbing

Equivalente ao `sendDefaultPii: false` no SDK 11, via `dataCollection`:

- sem user info, IP, e-mail, cookies, headers, query string e corpos HTTP
- sem variáveis locais de stack e sem dados de query de banco

`beforeSend` ainda redige e-mail, chaves (`sk_live`, `sk_test`, `whsec`, `sk-ant`, `gsk_`), Bearer tokens e chaves com nome de token, cookie, secret, pdf, análise ou corpo. Strings muito longas (corpo de PDF/análise colado na mensagem) são substituídas.

O ingest do Sentry ainda vê o IP de quem entrega o envelope (a VPS, nos erros de servidor; o navegador, nos erros de cliente) e pode gravar uma localização aproximada. Para não armazenar isso, Guilherme liga **Prevent Storing of IP Addresses** no projeto (`Settings → Security & Privacy`).

## Ruído, hidratação, usuário e alertas (DEV-382)

**Ruído (NOME-MAGNETICO-E).** O prefetch de página do Astro (`ClientRouter`, `fetch(..., {priority:"low"})`) rejeita com `TypeError: Load failed` quando a conexão cai no Safari. `beforeSend` descarta só esse caso (`isAstroPrefetchNetworkFailure`: `TypeError` com mensagem de rede **e** frame do `ClientRouter` no stack). `fetch` do próprio app com a mesma mensagem continua indo ao Sentry. Depois do deploy, resolver a issue no Sentry.

**Hidratação do React.** Em 30 dias o filtro de entrada do Sentry (`react-hydration-errors`) descartou cerca de 70 eventos. Isso é uma configuração do projeto, não do código. Para ver o que são: `Settings → Projects → nome-magnetico → Inbound Filters`, desligar *Filter out React hydration errors* por 3 a 5 dias, agrupar os eventos por `transaction` e corrigir a causa (valor que muda entre servidor e navegador: data/hora, `Math.random`, `localStorage` lido no render, extensão que altera o DOM). Se vierem só de extensões e tradutores de página, religar o filtro e anotar aqui. Decisão pendente de quem tem acesso ao projeto.

**Pessoas afetadas.** Decisão: **não enviar usuário agora**. Os eventos seguem sem `user`, então o Sentry não conta pessoas por erro. Se o volume pedir, o caminho é `Sentry.setUser({ id })` com `id = HMAC-SHA256(user.id, SENTRY_USER_SALT)` (nunca o id do Supabase cru, e-mail ou nome), feito no servidor e repassado ao navegador por meta, mantendo `dataCollection.userInfo: false` e o scrub. Antes de ligar: confirmar com o jurídico (DEV-247) que o id opaco recorrente é dado pseudonimizado com finalidade de segurança e estabilidade (LGPD art. 6º, VII e art. 12) e atualizar a política de privacidade.

**Alertas.** As regras de issue por fluxo foram criadas no Sentry em 05/12/2026 (ambiente `production`, intervalo de 30 min), além das regras padrão (issue de alta prioridade e PR pronto). Elas disparam em *issue nova* e em *pico* (mais de 5 eventos em 1 hora):

| Regra | Filtro |
|---|---|
| NM fluxo: pagamento | `fluxo` é `checkout` ou `stripe_webhook` |
| NM fluxo: PDF | `fluxo` é `pdf` |
| NM fluxo: nomes | `fluxo` começa com `nomes_` (uma regra por valor: `nomes_dia_a_dia`, `nomes_artistico`, `nomes_bebe`) |
| NM fluxo: questionário | `fluxo` é `questionario` |
| NM fluxo: painel | `fluxo` é `painel_analise` |

Os mesmos nomes de `fluxo` valem no servidor (DEV-379) e no navegador (DEV-380), então cada regra pega os dois lados. Teste: com a tag já enviada, disparar um evento de smoke (`/app/sentry-test` com `SENTRY_ENABLED=true` no TESTE, ou `POST /api/internal/sentry-test`) com um `fluxo` da lista e conferir o aviso.

**IP.** Ligar *Prevent Storing of IP Addresses* em `Settings → Security & Privacy` do projeto, se ainda não estiver. Configuração do projeto; conferir ali.

## Smoke

Não há link no menu, no sitemap nem na landing.

1. Admin autenticado abre `/app/sentry-test`.
2. **Disparar erro no servidor** faz `POST /api/internal/sentry-test` com a sessão.
3. **Disparar erro no navegador** envia `Sentry smoke test — Nome Magnético (client)`.

Infra, sem login:

```bash
curl -X POST https://www.nomemagnetico.com.br/api/internal/sentry-test \
  -H "X-Internal-Secret: $INTERNAL_API_SECRET"
```

Resposta `503` com `enabled: false` significa DSN ausente ou ambiente fora de production. Resposta `200` traz `eventId`. O evento leva alguns segundos para aparecer em [nome-magnetico](https://studio-mlk.sentry.io/projects/nome-magnetico/).

Buscar pela mensagem `Sentry smoke test — Nome Magnético`.

## Erros do navegador (DEV-380)

`src/frontend/lib/report-front-error.ts` (`reportFrontError`) manda ao Sentry as falhas que o chat e o painel só mostravam na tela. Tags: `fluxo`, `etapa`, `caminho` (`dia_a_dia`, `artistico`, `bebe`) e `status_http`. Sem nome, data de nascimento, e-mail ou texto de análise.

- `fluxo` usa os mesmos nomes do servidor (`nomes_dia_a_dia`, `nomes_artistico`, `nomes_bebe`, `questionario`, `pdf`, `painel_analise`), para um alerta por fluxo pegar os dois lados. Não criar valor só do navegador.
- Falha de rede pura (`Failed to fetch`, `Load failed`, `AbortError`) não vai como erro.
- Resposta 4xx não vai. HTTP 5xx e exceção de JavaScript vão. Para o status chegar ao catch, o código lança `httpError(mensagem, res.status)`.
- `FluxoErrorBoundary` envolve o chat (`NomeSocialChat`, `fluxo=questionario` com o caminho da URL), o painel de análises (`MyAnalysesWorkspace`) e os painéis do bebê e do artístico. Erro de render mostra mensagem amigável com botão "Recarregar" e cria evento com `etapa=render`.

### Smoke automático do deploy (DEV-428)

Após a confirmação do banco, o ativador lê `INTERNAL_API_SECRET` do .env com dotenv e envia o header em memória para o endpoint interno existente em 127.0.0.1:4321. A requisição tem timeout de 5 s e rejeita redirecionamentos. O log de sucesso contém o eventId validado. Resposta 503, falha de autenticação, resposta inválida ou timeout geram aviso de telemetria; o app saudável permanece ativo.

O endpoint do servidor define `smoke=server` sem tag `fluxo`. As regras por fluxo documentadas acima exigem essa última tag. No primeiro deploy autorizado, conferir evento, release, ambiente e regras genéricas de nova issue no Sentry. Um ID retornado pelo SDK sozinho não comprova ingestão. O runner tenta registrar deploy e commits usando o token existente; a integração do repositório permite associação automática. Falhas geram avisos. Os ensaios locais usam respostas sintéticas.

### DEV-445 · proposta para as duas entradas do roteador de incidentes

O componente offline `scripts/n8n/dev445-smoke.mjs` recebe candidatos depois da classificação existente. No webhook, preservar a validação HMAC e a resposta HTTP. Passar o ID do evento do alerta de evento assinado. No cron, passar ID e contagem da issue obtidos da API do projeto. Consultar, pelo cliente de leitura do projeto, o detalhe do evento por ID. Para o cron, enumerar todos os IDs da issue e marcar a consulta incompleta se faltar uma página. Uma issue grande, mista ou com contagem divergente segue para o roteamento habitual.

A segunda evidência é independente do Sentry. O comando de ativação registra o ID exato depois do POST local autenticado retornar 200 e ok. O adaptador de comprovantes deve associar esse ID à release do mesmo deploy concluído, usando uma fonte de leitura confiável. Um resumo de issue, dados do webhook e a mera conclusão do job não substituem o comprovante. Se ele chegar tarde ou faltar, manter o alerta. O resultado `smoke` encerra somente a entrega daquele candidato a Slack/e-mail e preserva a ingestão.

O workflow instalado ainda não consulta esses comprovantes. Antes de qualquer ativação, validar com amostras autorizadas o formato do detalhe Sentry e a associação da release ao registro da ativação, e exercitar os dois adaptadores em cópia inativa com saídas locais. Para reverter o roteamento, remover a decisão anterior às entregas.

**Ensaio local do adaptador.** Execute `node --test scripts/n8n/dev445-smoke.test.mjs` com as dependências instaladas. A fixture reproduz os contratos de itens observados na automação: a decisão autenticada traz `ok` e `acionar`; o webhook original traz `resource` e `body.data.event`; a consulta periódica original traz o resumo da issue. Passe os itens originais junto com a decisão para `routeWorkflowItem`. A saída conserva o item classificado para os encaminhamentos existentes ou encerra esse candidato. O simulador coleta saídas em memória. A fonte independente de comprovantes e a consulta de detalhes são dublês locais. O ensaio não executa o motor n8n nem comprova acesso a essas fontes em TESTE.
