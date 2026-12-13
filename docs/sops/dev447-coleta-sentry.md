# DEV-447: retomada da coleta de incidentes

O workflow n8n publicado `5707b576` consulta só 16 min a cada 15 min,
ordena por frequência, para na primeira página e corta novamente pelo
relógio da execução. Seu 200 inicial confirma o webhook, não entrega no Slack,
e não há nó Linear no grafo. Esta entrega é um **protótipo isolado**; não
substitui nem ativa o workflow atual.

## Contrato para homologar em TESTE

- Fixar organização, projeto e ambiente isolado nos adaptadores. Polling
  pela [API de issues da organização](https://docs.sentry.io/api/events/list-an-organizations-issues/),
  no período fixo de cada lote e ordenado por última ocorrência. Preservar
  [o header Link do Sentry](https://docs.sentry.io/api/pagination/) e seguir
  só o cursor; não seguir URLs do header. Conferir no projeto TESTE se a
  resposta mantém a ocorrência no ambiente filtrado; se não, validar
  o evento do grupo nesse ambiente antes de encaminhar. Não inferir ambiente
  de título ou texto.
- Iniciar o marco explicitamente, sem retroagir ao histórico inteiro.
  Janela de até 60 min, cinco minutos de sobreposição, dois minutos para
  ingestão e alerta de atraso quando restarem janelas. Nenhum avanço se
  faltar página, cursor repetir, ultrapassar o teto, classificação falhar
  ou persistência falhar. No próximo ciclo, retomar o mesmo marco.
- Confirmar assinatura e origem do webhook no adaptador, persistir antes do
  aceite HTTP. Alimentar a mesma fila durável que o polling. A fila do protótipo
  usa SQLite local; antes de integrar, definir o armazenamento persistente
  apropriado ao executor e validar reinício e concorrência nele.
- Em cada destino reservar apenas um item por grupo. Retratar separadamente
  aceite HTTP, comprovante do Slack e ID do Linear. Falha que prova ausência
  do envio volta à fila só naquele destino; timeout após possível aceite ou
  queda depois da reserva exige conciliação, não novo envio automático.
  Recorrência atualiza estado do grupo; se houver retomada após resolução,
  usar o ID Linear guardado para atualizar a mesma issue, com regra de
  reabertura aprovada. Não criar segunda issue.
- Nada de stack, título bruto, URL de request, nome ou e-mail no alerta.
  Encaminhar só IDs e contexto permitido. A filtragem de smoke fica na
  DEV-445: exigir evidência de smoke bem-sucedido antes de ignorar. Recusa
  comercial não vira incidente; erro técnico real sim. Grupo antigo sem
  regressão ou pico não gera alerta novo por si só.

## O que falta antes de ativar

Conferir integrações nativas do projeto; se Sentry → Linear criar ou atualizar
a issue corretamente, manter um único gravador. Fazer fixture no projeto
Sentry TESTE e destinos de teste em Slack e Linear, com recibos, latência,
uma página ausente, um ciclo perdido e perda de aceite. Verificar cobertura
de login, análise/chat, PDFs, checkout, webhooks e crons separando erro
capturado de alerta entregue. Não publicar no app nem alterar o n8n ativo
por causa deste protótipo.
