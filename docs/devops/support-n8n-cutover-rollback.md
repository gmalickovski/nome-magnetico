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

- **Se houver regressão na etapa DEV-367 após deploy:** Infra restaura a tag estável anterior do app. Antes de publicar o novo workflow, homologar Gmail, Slack, OpenBot e Notion em TESTE e confirmar o procedimento de reconciliação dos eventos originais. A etapa de formulário é compatível com a versão publicada do n8n.
- **Se houver perda, duplicação ou destinatário errado no n8n v2 (DEV-365):**
  1. Desativar `AUTO_CONFIRM_ENABLED=false` e pausar o workflow v2 no n8n.
  2. Definir `SUPPORT_DISABLE_LEGACY_SMTP_COPY=false` no app para restaurar o aviso SMTP de contingência.
  3. Preservar `support_tickets`, `support_messages`, `support_outbox_events` e `support_effect_ledger` (nunca apagar histórico).
  4. Reconciliar eventos `pending` / `failed` / `uncertain` via `POST /api/internal/support/outbox-replay` após corrigir a causa.
  5. Só religar automação legada se estiver isolada do novo fluxo e corrigida para não gerar duplicatas (caso `TKT-0015`).
