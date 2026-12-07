# Cupons do Nome Magnético

O Supabase define a elegibilidade e o valor. O checkout usa o menor preço entre promoção e cupom, respeita o piso do produto e envia o valor final ao Stripe. O webhook confirma ou libera a reserva pelo identificador existente.

Use Campanha para uma ação com início e fim. Presente pode ser repassado e usado uma vez. Pessoal vincula o desconto a um e-mail normalizado. Presente e Pessoal sugerem 30 dias. Acesso grátis libera dias sem uma cobrança.

## Reversão no TESTE

Em caso de falha da migration, reverta a transação inteira. Depois de confirmada, preserve as colunas, as reservas e a proteção contra exclusão de histórico. Para reverter o código, retire da circulação os códigos tipados emitidos durante o ensaio antes de voltar à versão anterior da aplicação, que desconhece a segmentação. O RPC continua conferindo o destinatário e o período. Não restaure cópias sobre o histórico nem remova objetos com CASCADE. A migration não reescreve registros anteriores.

O catálogo de TESTE não tem pg_cron instalado. Para o futuro agendamento diário via n8n, a rotina precisa considerar a data em que o código encerrou e arquivar só depois de 90 dias. A instalação ou ativação do workflow é uma etapa separada.
