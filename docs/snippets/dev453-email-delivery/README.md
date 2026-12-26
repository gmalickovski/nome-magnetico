# DEV-453: ensaio do registro de entrega e de alertas

Protótipo em PostgreSQL descartável, fora das migrations e sem runtime. O ensaio alimenta fatos sintéticos, não inicia servidor e não envia mensagens.

- **Recibo não é entrega.** Use o identificador do SES no recibo SMTP e no evento do SES (não o ID MIME), ou o ID retornado pela API transacional do Brevo e pelo seu evento. A correlação precisa isolar provedor, conta/configuração e ambiente; o ensaio usa uma chave derivada de um identificador fictício, sem e-mail ou payload bruto. No adaptador real, autentique a origem, valide o tópico/configuration set ou conta apropriados, use uma chave opaca consistente e restrinja a integração a envios individuais antes de correlacionar por ID de mensagem.
- **Guarde os fatos.** Uma entrega ao servidor ainda pode ser seguida de rejeição definitiva. A rejeição prevalece para triagem, sem apagar a entrega anterior. Um evento que chega antes do recibo fica sem correlação e sem alerta até o recibo aparecer. Um 2xx do n8n não é recibo do provedor. Ausência de prova e adiamento não comprovam rejeição; não reenvie automaticamente.
- **Grave a intenção, não prometa entrega única.** O registro cria ao máximo uma intenção de alerta por mensagem correlacionada e guarda o evento e a intenção na mesma transação. Restrições únicas protegem o registro; o ensaio reabre o banco para testar replay. O segundo ensaio confirma a disputa com duas conexões em PostgreSQL 17 local. Ainda falta uma estratégia de envio e confirmação do alerta que trate timeout sem presumir sucesso ou reenviar às cegas.
- **Não publique este SQL.** Antes de qualquer migração ou ativação, aprove retenção curta e observabilidade, homologue callback autenticado e eventos autênticos de cada provedor em TESTE, compare os IDs do SMTP versus API do SES, e valide o envio de alerta sanitizado a um destino isolado. A integração n8n atual e seus alertas de erro de execução ficam intactos.

## Rodar em uma pasta temporária

Copie `ledger.sql`, `rehearsal.mjs`, `provider-observation.mjs` e `provider-observation.test.mjs` para uma pasta descartável sem configurações do produto. Instale o PGlite ali (`npm install --no-save --ignore-scripts @electric-sql/pglite@0.6.3`) e rode `node rehearsal.mjs`. O teste cria, fecha, reabre e apaga seu próprio banco local; não aceita DSN. Esperado: 6 mensagens fictícias, 9 fatos retidos e 2 intenções de alerta, sem emissão. Rode também `node --test provider-observation.test.mjs` para verificar os formatos do SES e Brevo.

## Normalizar eventos sem reter corpo ou destinatário

`provider-observation.mjs` é um adaptador puro, testado com envelopes fictícios nos formatos documentados de SES SNS (corpo já verificado e desembrulhado externamente) e Brevo. SES correlaciona **apenas** ID do seu SMTP 250 Ok com `mail.messageId`; Brevo correlaciona o ID HTTP 201 com `message-id` do callback escolhido. Escopo de conta e chave são configurados fora do payload. Um HMAC fixa a correlação, sem divulgar o identificador bruto. A validação do transportador, do conjunto/tópico e dos IDs reais é pré-requisito, não existe autenticação neste arquivo. IDs de formato desconhecido ficam inconclusivos até um exemplo controlado confirmar o formato.

Entrega e atraso são fatos diferentes; o bounce temporário já esgotado e a causa indeterminada ficam com estados próprios, sem serem promovidos a rejeição definitiva ou gerarem reenvio automático. Só rejeição definitiva/bloqueio entra no alerta deste protótipo. O comportamento de alerta para outras falhas precisa de política aprovada. Por enquanto, não há handler de entrada, salvamento de corpo, emissor de Slack/Sentry, captura do SMTP n8n ou instalação em produção.

## Repetir disputas com PostgreSQL nativo

Em outra pasta descartável, copie `ledger.sql` e `concurrency.mjs`, instale `npm install --no-save --ignore-scripts pg@8.16.3` e rode `node concurrency.mjs /caminho/absoluto/bin`, apontando para binários do Postgres 17. Não passe DSN. O script inicia seu próprio banco em loopback com senha aleatória, usa duas conexões de gravação e uma de observação, verifica a espera pelo lock, encerra o servidor e apaga o diretório. Aceite: 4 disputas com lock observado, 3 intenções, zero envios. Não reproduz o transporte pela Data API nem o callback real.

Referências: [SES: entrega e rejeição assíncrona](https://docs.aws.amazon.com/ses/latest/dg/send-email-concepts-deliverability.html), [Brevo: relatório transacional](https://developers.brevo.com/reference/get-email-event-report), [PostgreSQL: INSERT](https://www.postgresql.org/docs/15/sql-insert.html).

## Reserva local de alerta

Um consumidor separado chama `select nm_dev453_fixture.claim_alert()` em transação curta e confirma antes de qualquer envio. A reserva retorna apenas o ID interno da mensagem. Se não há intenção confirmada disponível, retorna zero linhas. Uma disputa pula a linha bloqueada. Rollback libera a reserva e commit impede nova reserva, inclusive após reabertura e replay. A reserva não prova envio ou entrega. Queda depois do commit exige conciliação manual, sem repetição automática. Nenhum emissor foi conectado.
