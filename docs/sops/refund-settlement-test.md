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
