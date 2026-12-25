# Homologação local de 25/12/2026

Branch `homologacao/retomada-2026-12-25`, base `6b7ab26eb8088c858d6678fa86ddbb8edc7e784c` (v1.58.21), código `428c3525cc7787806a2a31e4d1ca1752b385b946`. Sem publicação. Os 14 segundos pais abaixo são os heads conferidos dos rascunhos.

| PR | Head | Merge local |
| --- | --- | --- |
| #309 | `199dd3cb89442ec886f8c6d46df80d3b6a9d487b` | `d37c32b5` |
| #382 | `633c829f40af27bfb54b042c73b9e0f4203cfa9a` | `8344564b` |
| #312 | `1342338ba5180c4d3b748f19f6e4ac33d45a486b` | `b0a23b2d` |
| #354 | `d6af04016c34f747ebf882a2cee93020e8fdebac` | `ce319fb6` |
| #353 | `941b429718110c2559c83af01e232cfbfc1ae1c3` | `00dac0e4` |
| #356 | `59e9e1b17960f3c88d5568b28c40a85d17c0059c` | `bdb70a5c` |
| #355 | `4f154ff2faac045e281f7ad1903b9efe1a8800c1` | `2692eeb9` |
| #383 | `910b6cb616517beb7fbe616e0f035de696927b03` | `950c72fc` |
| #359 | `5a71b0099f83d47395e95de89989995d8b0507f9` | `7c41d8cb` |
| #384 | `c178e104351f190290eda0d10ea2fc95b3025a8b` | `0eebf573` |
| #385 | `196355c1b098773a7849f1003a3f59ce2354090f` | `d6eaa723` |
| #386 | `9ed6ac68d65e8cb5dad53a8c51d6496d05eb7055` | `8822f818` |
| #317 | `13975a4008f110bc3fc536ffb9b74bd66407e4c5` | `fdfe74e1` |
| #387 | `baaf33adf1abbf69462a04deb6f3f4197eb5e67d` | `ce32575a` |

## Decisões de integração

- Preservados #380 e #381. A base efetiva do #312 é 6b7ab26, com 26 arquivos no delta. #317 vem após #384 e #387 após #386. Sem reaplicar #313, #314, #248, #357, #315 ou #278. As sete migrations vieram dos heads originais.
- Os três primeiros merges vieram do ensaio local anterior. O webhook mantém a reconciliação financeira do #309, o pagamento do #382 e os limites de consentimento do #312. A leitura de estágio mantém payment_provider e refund_blocked. Outro direito vigente impede rebaixamento. A ponte de transição integral existe só em docs/snippets/dev476-reconciliation/http-rehearsal.mjs. **O app não envia a transição de estorno para o marketing.** Ainda faltam recibo, ordenação, reconciliação e supressões do receptor.
- União dos comandos de teste conferida contra os 14 heads. Em NomeSocialChat convivem curadoria, aviso de repetição e comparações. No teste de analyze, conferir reuso em processamento antes de restaurar o estado completo e testar outra revisão. Preservamos o marcador do #384. Os filtros PostHog removem também identificadores de anúncio nos campos aninhados e descartam UTMs inválidas.
- De b203d309 foram aproveitados somente os deltas dos scripts de laboratório desde 5a7ec735. Não foi incorporada a remoção do marcador de método ou dos testes de analyze. Nenhum endpoint de entrega do Mapa foi ligado a esses scripts. A vitrine contém as páginas de apresentação do #359. Ciclo exige DEV, loopback e flag. A prévia da área usa projeto separado.

## Segurança e reversão

A CI roda em push para main ou PR com base main. O deploy depende de tag v*.*.*. Os dois diagnósticos da API exigem branches próprias de DEV-436 e DEV-475 e não constam nesta árvore. A consulta dos webhooks retornou HTTP 403. Sem garantia sobre publicadores externos, a branch permanece local. Sem tag, PR, push ou mudança de workflow.

Descartar a referência local ou voltar ao primeiro pai correspondente em outra candidata. Nenhum rollback remoto ou de dados é necessário. Antes de qualquer promoção, revisar cada componente em separado, preservar leitores compatíveis com os bloqueios e provas de consentimento e validar DEV-496. Pendentes a IA real de #383, revisão do curso, ingestão externa e 2–3 dias de divergência inferior a 10% por envio consentido após eventual publicação. A causa da queda histórica continua inconclusiva. Ausência de referência no Pix impede provar revogação posterior.

## Validação no commit de código

- Node 22.24.0. npm test passou 1.617/1.617, sem omissões. Recorte de conflitos e contratos 195/195, guard 18/18, cliente MCP 16/16. Lint de polling e build passaram. Astro check em 933 arquivos com zero erros, zero avisos e 270 sugestões. Os recortes se sobrepõem à suíte.
- PostgreSQL 17 descartável, webhook assinado sintético, GET de acesso, PostgREST e SSE. Passaram parcial, pendente, integral, replay, falha tardia, concorrência, outro direito, ACL, revogação em sessão, última cota e auditoria. A fixture detectou divergência após 503 sem repetir a entrega. A prova de e-mail conservou instante do handler, origem e alias exato. Sem herança de aceite antigo.
- Chromium 390, 768 e 1440 px. Vitrine, Harmonização, Mapa, Ciclo, Pro, preços e análise gratuita responderam 200. No build normal as prévias privadas, POST do Ciclo e amostra PDF retornaram 404. Em desenvolvimento a área isolada recusou outro titular e falta de direito. A primeira navegação do Ciclo excedeu o tempo de carregamento do Vite sob carga. Após carregar o servidor, passaram estado expirado e abertura da leitura nas três larguras.
- Seis POSTs ao formulário compilado com 204, 429 e 503 nas preferências, incluindo revogação local. Seis PDFs e avisos transacionais, três submits PostHog simulados consentidos e dois eventos separados com opt-in de e-mail. Sem destinos reais. Leitor local do Mapa com igualdade textual entre impressão e download nas três larguras e sumário longo. PostgreSQL de conclusão 7/7.
- Mapa integrado em PostgreSQL e Chromium com o teste original. Durante build e suíte simultâneos a navegação excedeu 15 segundos e causou falhas em cadeia. Na repetição isolada, sem alterar limites, passaram 28/28, incluindo fallback de timeout, casos 664/665, autorização, persistência única, rollback de PDF e versões na mesma fixture.
- Conferência final de origem com main, branches, bases e 14 rascunhos inalterados. Zero execuções para a referência local. Último deploy observado 50959663006 da v1.58.21, anterior a este trabalho. Nenhuma chamada de checkout real, IA paga, entrega externa ou escrita em Supabase compartilhado.
