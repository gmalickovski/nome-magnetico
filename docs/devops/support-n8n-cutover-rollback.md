# Plano de corte e reversão — Suporte n8n (DEV-365 / DEV-366)

> **Importante:** Este documento descreve o procedimento controlado para homologação em TESTE e futuro corte em produção. Nenhuma alteração em produção deve ser feita sem revisão dos PRs e OK explícito de Guilherme.

## Inventário legado (antes do corte)

- Workflow n8n triagem ativo: `q6XPRbg15kBHSTVT` (`[MLK]-[SUP]-Triagem NM`) — backup sanitizado em `docs/n8n/dev-365/backups/q6XPRbg15kBHSTVT-triagem-nm.json`.
- Workflow n8n alerta ativo: `KxXjVEhs4nV9UC4j` (`[MLK]-[SUP]-Alerta chamado novo`) — backup sanitizado em `docs/n8n/dev-365/backups/KxXjVEhs4nV9UC4j-alerta-chamado-novo.json`.
- Google Apps Script: cliente de ingestão paralela na caixa de suporte (desativar escrita/envio duplicados antes de habilitar efeitos do workflow v2).
- `POST /api/support/contact`: cópia SMTP legada controlada por `SUPPORT_DISABLE_LEGACY_SMTP_COPY` (`false` antes do corte).

## Sequência de corte (somente após OK de Guilherme)

1. Aplicar a migration aditiva `supabase/migrations/20261201180000_dev365_dev366_support_unified.sql` no ambiente alvo e confirmar colunas, índices e políticas RLS.
2. Configurar variáveis de ambiente do servidor:
   - `N8N_WEBHOOK_SUPPORT`: em TESTE `https://n8n.studiomlk.com.br/webhook-test/mlk-sup-formulario-openbot` (workflow do OpenBot escutando no editor); em produção, só no corte, `https://n8n.studiomlk.com.br/webhook/mlk-sup-formulario-openbot` (workflow único `2oBN6Bnc1e7BYvM4`; não usar `/webhook/mlk-sup-formulario`, que é do fluxo antigo)
   - `N8N_SUPPORT_WEBHOOK_SECRET` = valor da credencial n8n `[NM] X-Internal-Secret`
   - `SUPPORT_N8N_TEST_MODE=true` em TESTE (eventos com `modo_teste`); ausente ou `false` em produção
   - `SUPPORT_DISABLE_LEGACY_SMTP_COPY=false` durante a observação inicial
3. Importar e publicar o workflow v2 em **modo observação** (`AUTO_CONFIRM_ENABLED=false`), conferindo gravação em `support_tickets`/`support_messages`, `support_outbox_events` e `support_effect_ledger`.
4. Fixar o marco de corte (timestamp) e desativar:
   - escrita/envio duplicados do Google Apps Script;
   - sobreposição do workflow antigo `q6XPRbg15kBHSTVT` e `KxXjVEhs4nV9UC4j`.
5. Mudar `SUPPORT_DISABLE_LEGACY_SMTP_COPY=true` no app após confirmar que todos os formulários chegam via `support_outbox_events`.
6. Habilitar `AUTO_CONFIRM_ENABLED=true` apenas após validação e OK explícito do Guilherme sobre o texto e o roteamento `From`/`Reply-To: suporte@nomemagnetico.com.br`.

## Reversão (Rollback)

- **Se houver regressão na etapa DEV-367 após deploy:** Infra restaura a tag estável anterior do app. Antes de publicar o novo workflow, homologar Gmail, Slack, OpenBot e Notion em TESTE e confirmar o procedimento de reconciliação dos eventos originais. A versão publicada do webhook precisa confirmar a entrega final antes da ativação desta etapa.
- **Se houver perda, duplicação ou destinatário errado no n8n v2 (DEV-365):**
  1. Desativar `AUTO_CONFIRM_ENABLED=false` e pausar o workflow v2 no n8n.
  2. Definir `SUPPORT_DISABLE_LEGACY_SMTP_COPY=false` no app para restaurar o aviso SMTP de contingência.
  3. Preservar `support_tickets`, `support_messages`, `support_outbox_events` e `support_effect_ledger` (nunca apagar histórico).
  4. Reconciliar eventos `pending` / `failed` / `uncertain` via `POST /api/internal/support/outbox-replay` após corrigir a causa.
  5. Só religar automação legada se estiver isolada do novo fluxo e corrigida para não gerar duplicatas (caso `TKT-0015`).

## DEV-367 · Confirmação da entrega e reconciliação

O webhook configurado em `N8N_WEBHOOK_SUPPORT` deve devolver HTTP 2xx e o JSON
{"delivered":true,"event_id":"<`eventId` do envelope>"} somente depois que o destino
confirmar o processamento. Devolva o mesmo recibo se a entrega já tiver sido concluída
para aquele `eventId`. A deduplicação dos efeitos no n8n deve usar esse ID estável.
O aceite do webhook e o efeito `outbox_ack` registram transporte, não entrega final.
Configure o retorno síncrono em até 10 segundos e homologue o contrato antes de
ativar o código em produção. Um 2xx genérico, 5xx ou timeout gera nova tentativa com
backoff. Ao esgotar, a outbox registra `dead_letter`, o replay contabiliza o evento e
o servidor reporta a falha ao Sentry sem conteúdo do chamado.

Para a entrada Gmail em `resolve_intake`, o evento normalizado inclui `caixa_suporte`,
`gmail_message_id`, `rfc_message_id`, `email_cliente`, `assunto` e `mensagem`. Quando
disponíveis, encaminhe `gmail_thread_id`, `in_reply_to`, `references` e `ocorrido_em`.
Se `acao_chamado` for `ignorado`, encerre o processamento do item. Se for `revisao`,
encaminhe para revisão sem gravar Notion ou Slack sob um TKT presumido.
Use `situacao_cadastro_detalhe` para a opção do Notion e `acesso_ate` para a data.
Deixe `SUPPORT_SLACK_CHANNEL_ID` vazio onde o n8n já emitir o alerta.

### Cinco aceites antigos sem entrega

Após a aprovação operacional e a homologação do recibo, confira os TKT-0005, TKT-0010,
TKT-0012, TKT-0014 e TKT-0018 contra as execuções 41573–41577 do n8n. Use a consulta
abaixo para capturar os IDs e o estado, sem ler conteúdo de cliente.

```sql
SELECT t.ticket_number, o.event_id, o.status, o.sent_at, o.attempts, o.max_attempts
FROM public.support_outbox_events o
JOIN public.support_tickets t ON t.id = o.ticket_id
WHERE t.ticket_number IN ('TKT-0005', 'TKT-0010', 'TKT-0012', 'TKT-0014', 'TKT-0018')
  AND o.event_type = 'support.ticket_created'
ORDER BY t.ticket_number, o.sent_at;
```

Confirme um evento por TKT e que o destino ainda não registrou cada ID como entregue.
Preserve o resultado da consulta como evidência. Em transação, insira no CTE os cinco
pares confirmados de ID e horário do aceite antigo. Compare o RETURNING com a evidência
antes de confirmar a transação. Se a revisão ou o horário divergir, reverta a transação
e cheque o registro atualizado antes de repetir.

```sql
BEGIN;

WITH verified(event_id, accepted_at) AS (
  VALUES ('<eventId confirmado>', '<sent_at confirmado>'::timestamptz)
)
UPDATE public.support_outbox_events o
SET status = 'failed',
    sent_at = NULL,
    next_retry_at = now(),
    max_attempts = GREATEST(o.max_attempts, o.attempts + 1),
    last_error = 'reconciled_legacy_webhook_acceptance',
    updated_at = now()
FROM verified v, public.support_tickets t
WHERE o.event_id = v.event_id
  AND o.sent_at = v.accepted_at
  AND o.status = 'sent'
  AND o.ticket_id = t.id
  AND o.event_type = 'support.ticket_created'
  AND t.ticket_number IN ('TKT-0005', 'TKT-0010', 'TKT-0012', 'TKT-0014', 'TKT-0018')
RETURNING t.ticket_number, o.event_id, o.status;
```

Retome os eventos pelo replay com os IDs originais. Confirme o recibo, o estado `sent`,
uma página por UUID no Notion e um alerta por abertura. Verifique o TKT-0020
separadamente no Notion e confirme o vínculo com seu UUID antes de reprocessar
qualquer efeito. Preserve o histórico dos chamados ao reverter a aplicação.
