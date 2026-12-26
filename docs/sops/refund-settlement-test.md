# DEV-476 · Homologação de reembolso no Stripe TESTE

Não testar contra o host, banco ou Stripe de produção. Use conta/sandbox Stripe
`livemode=false`, Supabase TESTE, fixture sem dados de clientes e Mailtrap.
Confira o histórico das migrations e os pré-requisitos no roteiro de reconciliação abaixo. O sink é exclusivo de PostgreSQL descartável.

1. Antes de iniciar, confirme que o destino **do sandbox** aponta para o app
   TESTE e recebe `charge.refunded`, `refund.created`, `refund.updated` e `refund.failed`.
   O consumidor também aceita o evento legado `charge.refund.updated`.
   A credencial do app precisa ler o charge atual e listar os respectivos
   reembolsos. Não use a chave live nem o endpoint ativo de produção.
2. Com compra fictícia por cartão, faça um reembolso parcial. Confirme o acesso
   e a ausência de e-mail de encerramento. Complete o restante e confira:
   exatamente a assinatura vinculada foi revogada, valor integral em
   `payment.refunded` e um único e-mail no Mailtrap.
3. Reentregue os eventos em ordem invertida e, se possível, em paralelo; confira
   que a chave do episódio permanece estável e não há outra confirmação. Repita com Pix
   fictício onde o sandbox oferecer a operação. Se não houver simulação de Pix,
   deixe esse aceite em aberto.
4. Para um reembolso pendente ou que exige ação, a conta deve conservar acesso
   e mostrar pedido recebido, não confirmado. Confirme a transição somente
   quando chegar a atualização concluída; falha ou cancelamento não encerram
   acesso. Se o provedor ou banco falhar antes da gravação, espere HTTP 503 e
   reentrega recuperável.
5. Registre SHA e IDs sintéticos no Linear e remova apenas as fixtures que
   você criou; o Stripe pode manter histórico nativo do sandbox.

6. Simule falha assíncrona após o integral e confira o estado financeiro corrente. A compra ainda vigente recupera acesso. Expiração, substituição e bloqueio independente continuam valendo. Confira um aviso corretivo no sink e repita a entrega do evento antigo e do atual.

O procedimento local e o rollback estão no [roteiro de reconciliação](../snippets/dev476-reconciliation/README.md). O sink local grava o recibo de entrega na mesma transação. Para validar transporte externo, confira o recibo do destino usando a mesma chave de idempotência.

## DEV-496 · prova isolada de reentrega automática

Esta prova é separada do ensaio de e-mail acima. Manter transporte externo e n8n desligados. Nenhuma etapa de infraestrutura faz parte da execução local.

1. Infra deve confirmar janela contínua de HTTPS exclusivo de Sandbox em `/api/stripe-webhook`, TLS válido, verificação da assinatura sobre corpo bruto, segredo próprio, teste de isolamento e capacidade de remover o destino. Usar conta dedicada, eventos do item 1, apenas `livemode=false`, app no SHA escolhido e TESTE autorizado. Não reutilizar destino live desativado ou rota de diagnóstico.
2. Confirmar catálogo e ACL no gateway hospedado, fixture exclusiva e registro sem payload, e-mail, credenciais ou dados pessoais. Preparar falha única restrita à fixture, depois da autenticação e antes de persistir o integral. Não introduzir chave de falha acessível em produção.
3. Com uma compra sintética vinculada, entregar o parcial normalmente. Exigir 2xx, acesso válido e zero avisos. Completar o integral cumulativo. Na primeira tentativa do evento alvo, exigir 503, nenhuma transição e nenhum aviso. Identificar separadamente eventos irmãos do mesmo reembolso para que não sejam confundidos com o retry.
4. Aguardar nova entrega automática do mesmo ID pelo provedor, sem reenvio manual. Exigir 2xx, uma única transição e um único aviso lógico, sem envio. Guardar SHA, horários, ID sintético e contagens antes e depois. Sem retry observado ou se outro evento liquidar antes, não declarar aceite.
5. Infra remove o destino temporário e o mecanismo de falha, confere a fila e limpa apenas os registros sintéticos autorizados. Replay manual da DEV-459 e perda da resposta pós-commit em PostgreSQL local são evidências diferentes.

### DEV-496 · reprodução local, sem destino Stripe

Use uma worktree limpa sem .env, Node 24, npm ci, tsx 4 e pg 8. Prepare um
cluster PostgreSQL 17 vazio, descartável, só em socket Unix privado
`/tmp/dev476pg`, porta 55476, usuário localtest e roles sem login anon,
authenticated e service_role. Confira a propriedade do socket antes de executar.
O banco temporário é criado e removido pelo ensaio. Com tsx no PATH e
PG_DRIVER apontando para o caminho absoluto de pg/lib/index.js, execute na raiz:

```sh
env -i PATH="$PATH" HOME="$HOME" PG_DRIVER="$PG_DRIVER" tsx --experimental-test-module-mocks docs/snippets/dev476-reconciliation/http-rehearsal.mjs --dev496
env -i PATH="$PATH" HOME="$HOME" tsx --experimental-test-module-mocks --test src/pages/api/stripe-webhook.cart-recovery.test.ts
```

Exigir saída zero e PASS local DEV-496. A borda aceita só POST em loopback,
confere assinatura sobre bytes originais e exige livemode falso explícito no
evento e no objeto. Eventos fora da fixture, modos inválidos, assinatura ausente
ou corpo modificado não chegam ao handler. Não publicar esse simulador.

| Etapa | HTTP | Revisão | Nome Social | Avisos |
| --- | --- | --- | --- | --- |
| Parcial 49 de 98 | 200 | 1 | ativo | zero |
| Restante pendente | 200 | 2 | ativo | zero |
| Integral evt_local_full antes da RPC | 503 | 2 | ativo | zero |
| Nova tentativa local do mesmo corpo | 200 | 3 | bloqueado | um na fila |
| Repetição | 200 | 4 | bloqueado | mesmo aviso |
| Falha tardia e repetição antiga | 200 e 200 | 5 e 6 | ativo | confirmação e correção suprimidas |

O GET do produto verifica também Nome de Bebê ativo em cada etapa. A revisão
avança nas repetições sem repetir a transição ou o aviso. O teste transacional
simula retorno falso de payment.confirmed após grant, exige telemetria, 200 e
acesso preservado, sem novo envio no replay. Recuperação do envio fica fora
dessa prova. Verifique ausência de bancos dev476_http_* e encerre o cluster.

O transporte local repete uma vez após 503. Só o histórico do destino HTTPS
exclusivo comprova reentrega automática pelo Stripe. Para o aceite acima,
registre responsável, duração, SHA, horários UTC, mesmo ID, origem automática,
status, revisão, estado do outro direito, fila e retirada do destino e processo.
Não copie payloads ou segredos. Pare se faltar isolamento, autorização de
remoção ou janela contínua. O ensaio local não valida RLS via REST nem SMTP.
