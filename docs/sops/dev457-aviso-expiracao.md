# DEV-457: aviso de expiração D0

D0 quer dizer que o período acabou de fato: `ends_at <= instante da execução`.
O cron continua às 09h de São Paulo. D0 relê a partir da meia-noite local de
três dias atrás até a execução, inclusive. Assim, o acesso que acaba depois
do cron ainda é encontrado no dia seguinte, mesmo se até dois crons diários
forem perdidos. Mais antigo que isso não gera D0: não disparar reenvio
manual em massa. D-7, D-2, D+7 e as etapas de boas-vindas não mudam.

A deduplicação usa a chave existente `(subscription_id, etapa)` e vale também
para execuções concorrentes. Antes do envio D0 a rotina relê o acesso original
e as extensões do mesmo produto. A ausência de renovação nessa leitura não é
uma transação conjunta com o Stripe: renovação entre a leitura e o webhook é
uma janela residual. A confirmação do webhook não prova entrega no Brevo.
Se houve timeout com possível aceite, conciliar os logs antes de reexecutar;
esta mudança não garante entrega exatamente uma vez diante de resposta perdida.

## Homologação e publicação

1. Em TESTE, conferir D0 pago/cortesia antes, exatamente no vencimento e no
   dia seguinte; testar com execução perdida, retry, concorrência e renovação.
   Roteie email apenas para preview/sink isolado; não envie aos clientes.
2. No Brevo, o mapper existente roteia `d0` pagante ao template 16 e cortesia
   ao 22. O [rascunho de alterações](../../email-templates/dev457-brevo-d0.json)
   tira “hoje” do assunto, título, cabeçalho e corpo, sem mudar link, preço,
   remetente ou workflow. Faça diff sobre os HTML atuais e preserve
   `{{ params.renewUrl }}` nos dois.
3. Após aprovação separada, coordenar a ativação dos dois templates e da
   correção do cron na mesma janela, fora do horário de envio. Não publicar
   a recuperação de D0 com os templates antigos prometendo “hoje”. Verificar
   os dois templates efetivos antes de liberar o próximo cron.
4. Após release, verificar a próxima execução natural pelo Sentry/n8n; não
   forçar execuções reais. Se houver regressão, preferir suspender o fluxo
   afetado com aprovação antes de voltar ao código que pode disparar aviso
   precoce. Não apagar a tabela de envios e não reexecutar lotes às cegas.
