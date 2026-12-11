# Cupons do Nome Magnético

O Supabase define a elegibilidade e o valor. O checkout usa o menor preço entre promoção e cupom, respeita o piso do produto e envia o valor final ao Stripe. O webhook confirma ou libera a reserva pelo identificador existente.

### Checkout expirado e reservas de uso único

- A Checkout Session de cupom de uso único expira em uma hora. A reserva só sai quando o webhook recebe expiração confirmada (sessão expirada e não paga) ou falha assíncrona. Não apagar reservas pela idade: Pix em andamento pode ainda ser confirmado.
- O evento `checkout.session.expired` precisa ser entregue pela Stripe ao endpoint assinado. Em TESTE, verificar que A reserva, B fica bloqueado, a expiração de A libera o uso e B consegue reservar. Repetir o evento de A sem tocar na reserva de B; confirmar que um uso já pago não é removido.
- O novo evento é só operacional por padrão, sem e-mail de recuperação, novo Checkout ou analytics. Manter `STRIPE_EXPIRED_CART_RECOVERY_ENABLED` ausente ou desligada; ativação da recuperação exige uma homologação separada. O restante do fluxo de Pix não muda.
- Antes de habilitar o evento em produção, validar a rota da versão exata em TESTE, o recibo de restauração do Infra e a autorização de publicação. Não habilitar no destino live quando o código ainda estiver na v1.56.4.


Se a leitura de promoções falhar ou atingir o limite de 2 segundos, uma compra sem cupom usa o preço cheio confirmado no catálogo do produto. Numa compra nova com cupom, essa falha interrompe a validação antes de abrir a sessão Stripe. Na renovação, vale o preço de tabela mesmo que o link contenha um código. Sem preço ativo confirmado para o produto, a cobrança fica bloqueada.

Use Campanha para uma ação com início e fim. Presente pode ser repassado e usado uma vez. Pessoal vincula o desconto a um e-mail normalizado. Presente e Pessoal sugerem 30 dias. Acesso grátis libera dias sem uma cobrança.

## Reversão no TESTE

Em caso de falha da migration, reverta a transação inteira. Depois de confirmada, preserve as colunas, as reservas e a proteção contra exclusão de histórico. Para reverter o código, retire da circulação os códigos tipados emitidos durante o ensaio antes de voltar à versão anterior da aplicação, que desconhece a segmentação. O RPC continua conferindo o destinatário e o período. Não restaure cópias sobre o histórico nem remova objetos com CASCADE. A migration não reescreve registros anteriores.

O catálogo de TESTE não tem pg_cron instalado. Para o futuro agendamento diário via n8n, a rotina precisa considerar a data em que o código encerrou e arquivar só depois de 90 dias. A instalação ou ativação do workflow é uma etapa separada.

### Configuração proposta do agendamento

Workflow diário no n8n, às 03:00 em America/Sao_Paulo. O destino TESTE deve ser confirmado pelo ref antes da homologação da rotina. Uma única operação seleciona códigos com `archived_at IS NULL` e encerramento comprovado há mais de 90 dias. Para vencidos, usa `expires_at`; para esgotados, a data do uso confirmado que atingiu o limite, excluindo reservas; para desativados, `deactivated_at`. Reconfere a condição sob bloqueio da linha antes de atualizar somente `archived_at` e `is_active`. Uma segunda execução não modifica o registro já arquivado. Nenhuma exclusão ou alteração de usos.

### Preservação do histórico

A exclusão de um código tipado fica bloqueada no banco enquanto houver reserva ou uso. Códigos legados passam para o arquivo porque podem ter resgates anteriores à tabela de usos. Uma promoção ainda agendada, sem importação nem edição desde a criação, pode ser excluída. Para as demais, a ação preserva a promoção no arquivo: as assinaturas anteriores não persistem o identificador de promoção. O detalhe de cupons concilia valores por sessão, omite reservas e não soma pagamentos reembolsados.
