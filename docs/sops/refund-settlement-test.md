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
