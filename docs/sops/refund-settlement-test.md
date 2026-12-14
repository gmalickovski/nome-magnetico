# DEV-476 · Homologação de reembolso no Stripe TESTE

Não testar contra o host, banco ou Stripe de produção. Use conta/sandbox Stripe
`livemode=false`, Supabase TESTE, fixture sem dados de clientes e Mailtrap.
O patch não cadastra eventos no Stripe e não requer migration.

1. Antes de iniciar, confirme que o destino **do sandbox** aponta para o app
   TESTE e recebe `charge.refunded`, `refund.created` e `refund.updated`.
   O consumidor também aceita o evento legado `charge.refund.updated`.
   A credencial do app precisa ler o charge atual e listar os respectivos
   reembolsos. Não use a chave live nem o endpoint ativo de produção.
2. Com compra fictícia por cartão, faça um reembolso parcial. Confirme o acesso
   e a ausência de e-mail de encerramento. Complete o restante e confira:
   exatamente a assinatura vinculada foi revogada, valor integral em
   `payment.refunded` e um único e-mail no Mailtrap.
3. Reentregue os eventos em ordem invertida e, se possível, em paralelo; confira
   que o horário gravado não muda e não há outra confirmação. Repita com Pix
   fictício onde o sandbox oferecer a operação. Se não houver simulação de Pix,
   deixe esse aceite em aberto.
4. Para um reembolso pendente ou que exige ação, a conta deve conservar acesso
   e mostrar pedido recebido, não confirmado. Confirme a transição somente
   quando chegar a atualização concluída; falha ou cancelamento não encerram
   acesso. Se o provedor ou banco falhar antes da gravação, espere HTTP 503 e
   reentrega recuperável.
5. Registre SHA e IDs sintéticos no Linear e remova apenas as fixtures que
   você criou; o Stripe pode manter histórico nativo do sandbox.

**Limite:** o UPDATE condicional impede que app e webhook disparem duas
confirmações pela mesma revogação. Não é uma fila durável: uma queda depois
da gravação e antes do aviso ainda exige tratamento separado. Antes de
qualquer publicação, prepare configuração e rollback do destino de eventos
com o Infra, sem misturar com o retry da v1.57.2.
