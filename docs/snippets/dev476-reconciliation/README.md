# DEV-476 · reconciliação de reembolsos

Base do PR #309: `7bbba0567fb84fb14d5850763b3a075a07c2ade7`. O histórico em supabase/migrations preserva os dois arquivos exatos aplicados em TESTE, inclusive seus comentários originais de rascunho. Cada compra Stripe nova recebe um registro vinculado à assinatura e ao PaymentIntent. A primeira observação vincula o charge. Em compras legadas, o campo refund_blocked é nulo e pedidos de reembolso exigem revisão manual. Preserve as datas registradas.

A rota de pedido devolve 202 para um pedido Stripe aceito. O webhook lê a revisão no banco antes de reler o charge e a lista paginada de reembolsos. Uma leitura concorrente que perde a revisão pede reentrega. O integral grava as IDs de seus componentes. A falha de um deles só libera o bloqueio quando a cobertura integral desapareceu. A mesma transação persiste o estado e o aviso correspondente. A chave (compra, revisão do integral, tipo de aviso) identifica a tentativa lógica no sink local. O texto corretivo informa falha financeira. O uso do produto continua condicionado à vigência, titular, produto e demais motivos de revogação.

## Revisão posterior dos leitores

A partir da revisão de leitores, seguir também [o inventário SQL e o ensaio HTTP](sql-readers.md). A migration adicional 20261225010000 vem depois das quatro versões históricas, sem reaplicá-las em TESTE. O ensaio local usa PostgREST com roles simuladas e o servidor MCP compilado. O [roteiro da DEV-496](../../sops/refund-settlement-test.md#dev-496--prova-isolada-de-reentrega-automática) separa o retry automático da prova manual.

## Repetir em um cluster descartável

Use PostgreSQL 17 em socket Unix, usuário administrativo localtest e cluster sem dados. Instale as dependências do projeto com npm ci, com Node 24. Para os dois ensaios, disponibilize pg 8 e tsx 4 localmente. O ensaio nativo espera PGHOST absoluto, PGPORT, PGUSER e PGDATABASE=dev476_rehearsal. Crie esse banco vazio e execute node docs/snippets/dev476-reconciliation/native-rehearsal.cjs. O ensaio cria as roles locais anon, authenticated, service_role e nm_client_mcp_bot se necessário. Remova apenas o banco do ensaio ao concluir.

O ensaio HTTP usa o mesmo cluster (socket /tmp/dev476pg, porta 55476), cria e remove seu próprio banco. Execute tsx --experimental-test-module-mocks docs/snippets/dev476-reconciliation/http-rehearsal.mjs. O driver pg pode ser resolvido via PG_DRIVER com caminho absoluto para seu entrypoint. O adaptador de consultas usa PostgreSQL nativo. A assinatura é gerada localmente com o SDK Stripe. O processo injeta um usuário fictício no GET. O transporte SMTP, o PostgREST hospedado, o login de navegador e o retry do Stripe em HTTPS precisam de homologações próprias.

## Rollout e rollback

Antes de aplicar SQL em qualquer projeto remoto, obter aprovação específica para o projeto, a revisão exata do SQL, privilégios, backup e janela de mudança. Validar o rascunho no esquema completo de TESTE, incluindo a migration 20261214145240 com o módulo 046 instalado e as funções do inventário sql-readers.md. Verificar RLS como anon, authenticated e service_role. Revisar a elegibilidade histórica de cupons, o tratamento de pendências e o fluxo assistido para o legado.

Planejar janela coordenada para pedidos, webhooks e leitores de acesso. Instalar o esquema e os leitores compatíveis antes de permitir a primeira transição. Validar compras novas, leitura de contratos antigos e reconciliação de eventos retidos antes de reabrir pedidos. O sink fornecido destina-se ao ensaio. Um transporte externo requer consumidor com recibo, reconciliação de envio incerto e chave idempotente aceita pelo destino.

Em rollback, pausar pedidos, processamento de eventos e entregas, preservando os eventos para reentrega. Manter leitores que respeitam refund_blocked enquanto houver contratos geridos. Inventariar revisões, restrições e recibos e reconciliar cada compra antes de qualquer retorno a leitores antigos. A remoção das tabelas perderia proveniência e poderia conceder acesso indevido. A restauração de schema e a reativação de transporte exigem aprovação própria.

## Avisos por episódio de reembolso integral

Cada integral cria uma linha em refund_status_notice. A revisão desse integral identifica o episódio, inclusive quando chegam observações repetidas. A revisão da falha é registrada na mesma linha. O gatilho refund_notice_transition serializa as decisões financeiras e as do consumidor. A correção aguarda o envio comprovado da confirmação.

1. O consumidor reserva a confirmação ou a correção por UPDATE condicional de queued para in_flight, com contrato, revisão e RETURNING. Só o vencedor pode iniciar transporte após commit. A chave idempotente externa deve reunir contrato, revisão do integral e tipo de aviso. Um pedido novo de reembolso é um evento separado.
2. Falha antes da reserva suprime ambos. Se o envio estiver em andamento, o consumidor reconcilia a tentativa pela mesma chave. Uma queda após a reserva deixa in_flight. Um timeout deixa unknown. Aceitação pelo provedor deixa accepted. Nenhum desses estados autoriza uma segunda tentativa automática ou uma correção.
3. O consumidor deve autenticar o recibo e conferir a chave do episódio. Um despacho confirmado pelo provedor permite sent. Entrega final comprovada permite delivered. Um resultado definitivo de ausência de envio permite not_sent. Só sent ou delivered libera a correção se houve falha financeira. Aceitação SMTP isolada não comprova entrega ao destinatário. Sem consulta de recibo, reter pendência para revisão. O mesmo procedimento vale para a correção. Descartar callbacks antigos, mantendo a evidência mais avançada.
4. Um novo integral supera avisos pendentes do episódio anterior. A atualização de transporte de um episódio antigo jamais deve ser aplicada a um episódio novo.

Execute notice-races.cjs com pg 8, PGHOST apontando ao socket Unix descartável e PGDATABASE=dev476_notices vazio. O sink simula despacho em transação local. Os testes de corrida separam reserva, falha e resposta em transações e sessões distintas. O adaptador de transporte externo e a autenticação de recibos permanecem fora do ensaio.

O status financeiro informa o processamento observado pelo provedor. Para Pix, consultar o Refund e investigar o estado do parceiro se o crédito ainda não aparecer. Uma resposta positiva inicial não comprova crédito na conta bancária. [Stripe, Tracking refunds](https://docs.stripe.com/payments/pix#tracking-refunds)

## Compatibilidade desta revisão

Ordem para ambientes novos com PostgreSQL 17 e módulo MCP 046 instalado

1. Conferir backup, definição, proprietário e ACL de verify_client_access. Interromper em caso de divergência ou objetos de reconciliação preexistentes sem histórico correspondente.
2. Aplicar 20261214145129 e 20261214145240 em janela fechada. A segunda substitui a função MCP e passa a consultar refund_blocked. Não reaplicar no TESTE, que já recebeu também a revisão posterior DEV-478 de débito concorrente.
3. Aplicar 20261214213500 antes de liberar tráfego. Essa redução de privilégios foi ensaiada apenas em PostgreSQL local. Remove os direitos padrão amplos de service_role e a execução direta da função de gatilho. Mantém SELECT e escrita apenas nas colunas exigidas pela RPC e pelo transporte. O gatilho com privilégios do proprietário cria o contrato. RLS nega acesso direto a clientes sem políticas permissivas. Conferir novamente privilégios efetivos, RPC e REST com cada papel antes de abrir tráfego.
4. O teste nativo simula os privilégios padrão amplos e verifica a restrição, inclusive transições completas com service_role. Para reversão, preservar as restrições e ajustar apenas uma permissão comprovadamente necessária após revisão. Nunca retroceder o leitor MCP sobre uma revisão mais recente nem zerar consumos.

## Evidência de TESTE de 14/12/2026

No Chromium com sessão Auth injetada, Checkout de cartão Sandbox, pedido pela tela e retorno 202. Eventos Stripe reais reassinados para loopback bloquearam no integral e liberaram após falha tardia sem alterar vencimento. Pix por API e simulador com assinatura vinculada na fixture manteve acesso após a primeira metade e bloqueou após a segunda. Outra compra com revogação independente continuou bloqueada. Fixtures removidas.

O ensaio separado de n8n manual com estados sintéticos e Mailtrap Sandbox comprovou zero mensagens antes do envio, uma confirmação, uma correção e nenhuma duplicata. Mensagens removidas e fluxo arquivado. Falta um consumidor automático da fila com reserva, correlação de recibos e reconciliação de resultados ambíguos. O sink de ensaio não deve ser instalado. Também falta um destino HTTPS isolado com segredo próprio, os eventos do SOP e prova de nova tentativa automática após 503. O único destino observado estava desativado e apontava à produção. Não o reutilizar. Revisar também os leitores de sql-readers.md antes de liberar.

No rollback, manter a fila e o gatilho desta versão até resolver também as reservas e respostas ambíguas. O consumidor antigo espera linhas independentes por estado e não interpreta o novo formato. Suspender consumo antes de trocar versões e preservar o vínculo da chave de transporte com cada episódio. Retomar apenas com leitores e consumidor compatíveis.

## DEV-478 · débito concorrente de cota

Depende do esquema e do leitor MCP de DEV-476. Integrar o #309 primeiro e manter tráfego fechado até conferir as duas revisões. Em instalação conjunta, seguir a ordem numérica 20261214145129 → 20261214145240 → 20261214151631 → 20261214213500 → 20261225010000. A 20261214213500 restringe somente as tabelas e o gatilho de reembolso. Em instalação parcial, conferir histórico e aplicar apenas a versão ausente com aprovação explícita. Não usar sincronização em massa.

A versão 20261214151631 preserva assinatura, proprietário, ACL e retorno. Trava o token antes de calcular saldo e mantém leitura compartilhada da assinatura durante o débito. Custo negativo ou nulo é inválido. Custo zero continua permitido para verificação. O SQL é idêntico ao registrado em TESTE, onde a última unidade disputada resultou em um sucesso e uma recusa com saldo final de 5 usados em 5. As fixtures foram removidas. A prova cobre a RPC, sem transporte HTTP do MCP.

No cluster descartável acima, após o ensaio nativo, crie o banco vazio dev476_quota e execute `node docs/snippets/dev476-reconciliation/quota-test.cjs` com os mesmos parâmetros de socket. O teste instala a referência de DEV-476 antes da revisão, compara ACL e resultados e verifica o bloqueio entre duas sessões.

Para reverter, suspender chamadas, esperar as transações, confirmar que não houve revisão posterior e comparar o checkpoint de proprietário, ACL e corpo. Restaurar apenas a função de 20261214145240 em transação. Conferir consumo e privilégios sem modificar tokens. A versão anterior preserva a restrição de reembolso mas reintroduz a corrida, portanto manter chamadas serializadas ou suspensas até corrigir.

## Consumidor de avisos em revisão

`src/backend/notifications/refund-worker.ts` exporta `createRefundWorker(pool, transport, secret)`. O retorno é uma função assíncrona que consome um lote por chamada. Não há inicialização automática, rota HTTP, credencial ou destino padrão no app. A validação usa um agendador local externo e caixa Sandbox. Não habilitar em produção por meio deste ensaio.

### Contrato de integração

- Manter a mesma instância por processo entre ciclos para avançar o cursor. Limite de 25 compras por ciclo. Programar ciclos sem sobreposição, com prazo limitado nas operações do banco e transporte. Monitorar contagens de erros e pendências sem gravar dados da compra. O cursor reinicia ao esgotar o lote. Um reinício frequente pode atrasar compras posteriores.
- Usar pool com autocommit e visibilidade da fila sob RLS. O SQL precisa de SELECT na fila e UPDATE de confirmation e correction. Não executar dentro de uma transação externa. O UPDATE condicional precisa estar confirmado antes do envio. O gatilho protege as transições, inclusive ao concorrer com uma falha financeira.
- Fornecer chave privada aleatória de pelo menos 32 bytes, estável entre processos e reinícios, exclusiva do ambiente. O HMAC inclui versão, contrato, revisão do integral e tipo. Antes de rotacionar, drenar ou reconciliar os episódios em aberto com a chave anterior. Não persistir o segredo no código.
- O adaptador precisa resolver o destinatário e o conteúdo para a compra exata. Submeter uma única vez com a chave opaca, sem retry implícito do cliente. Exigir deduplicação no destino e correlação pelo mesmo identificador. Resposta de transporte significa no máximo accepted. Se o processo cair após reservar, a próxima execução somente consulta o recibo.
- O adaptador deve autenticar a fonte, vincular ambiente, destinatário, tipo e chave e exigir evidência inequívoca para sent, delivered ou not_sent. Retornar null para ausência, conflito ou dúvida. Nenhum timeout, 429 ou busca vazia autoriza nova submissão. Escalar tentativas inconclusivas para reconciliação assistida. O consumidor encerra a consulta automática em sent, delivered ou not_sent. Sent comprova despacho, sem garantir recebimento.
- A fila não substitui o pedido inicial. Usar confirmação e correção distintas, sem prometer crédito bancário ou acesso. Para pausar, interromper o agendador e preservar fila e chave. Não restaurar in_flight para queued.

### Aceite isolado

Em PostgreSQL descartável com as migrations de reconciliação e privilégios, usar compra sintética e dois processos com a mesma chave. Gerar as transições via apply_refund_observation. Fazer ambos lerem queued antes dos UPDATEs. Simular encerramento do vencedor após a aceitação e antes da gravação. Gravar falha e replay. Indisponibilizar a consulta por um ciclo e verificar in_flight/waiting. Recuperar pelo cabeçalho no EML da caixa exclusiva. Conferir delivered/queued, uma reserva de correção, accepted e só depois delivered. Repetir eventos, conferir os recibos e remover apenas as mensagens correlacionadas. Falha antes de reservar deve suprimir os dois avisos. Isolar a infraestrutura de teste e não usar workflow compartilhado.

## Candidato isolado sobre v1.58.21

A branch `codex/dev-476-478-refund-integration` combina a base `6b7ab26e` com #309 (`cd3cf31d`), #314 (`6a960c11`) e #313 (`b96e188b`). O conflito em package.json foi resolvido pela união dos testes. As quatro migrations são as dos PRs, sem edição. O #330 já faz parte da base. Manter o efeito da mitigação pela leitura atual do provedor, pois um snapshot parcial pode chegar depois da liquidação integral. Sem captura confirmada, vínculo ou observação consistente, responder 503 sem mudar o direito. A compra legada sem proveniência continua exigindo revisão assistida.

O ensaio HTTP simula a perda da resposta da RPC depois do commit do integral Pix. Antes de repetir o POST, verifica o bloqueio já gravado. Após a repetição, verifica um único aviso e a outra compra válida. O ensaio nativo exige SQLSTATE 42501 para leitura das duas tabelas, alteração de aviso e chamada da RPC como anon e authenticated. O POST de pedido descarta detalhes do erro bruto do Stripe.

### Integração futura com #312 e #382

- Em `src/backend/db/access-attributes.ts` a única alteração desta frente em `getAccessAttributesSnapshot` é `.not('refund_blocked', 'is', true)` na consulta de assinaturas. Ela mantém os nulos legados e requer a coluna instalada. Não levar esse requisito ou DDL para o Brevo isolado. Na composição, manter a projeção e o mapeamento de `payment_provider` do #382 e excluir a leitura legada de `analyses.opt_in` que ainda existe na base. Nunca derivar consentimento de compras, histórico ou reembolso. Não habilitar marketing neste candidato.
- Em `src/pages/api/stripe-webhook.ts`, compor imports, casos de charge/refund e tratamento 503 separadamente dos casos de checkout. Em `stripe-webhook.cart-recovery.test.ts`, preservar os mocks de leitura paginada, revisão e RPC junto dos casos de compra. Não substituir arquivos inteiros. A fixture conjunta deve manter acesso em parcial, isolar integral e falha tardia por compra, deduplicar replays e testar aceite explícito separado de histórico.
- DEV-459 comprova replay manual. DEV-496 exige receptor HTTPS exclusivo e prova de retry automático do mesmo evento após 503 antes da gravação, com parcial anterior entregue normalmente. Manter transporte externo desligado. Ainda faltam REST com perfis reais de TESTE, comparação do catálogo hospedado com [os leitores locais](sql-readers.md) e transporte operacional com recibos. Não reaplicar a migration de cota já instalada em TESTE.
