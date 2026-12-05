# Suporte — arquitetura unificada (formulário, e-mail, n8n e área do cliente)

Última atualização em 02/12/2026 (DEV-367)

O suporte do Nome Magnético centraliza a criação e a continuidade de chamados no Supabase (`support_tickets` e `support_messages`), com entrega durável via outbox (`support_outbox_events`) e ledger idempotente de efeitos externos (`support_effect_ledger`) orquestrados pelo n8n.

## Fluxo de entrada e outbox durável

1. **Formulário (`/suporte` e `/app/suporte` → `POST /api/support/contact`)**:
   - Valida corpo com Zod (`assunto`, `mensagem`, e `nome`/`email` para visitantes; conta logada usa sessão + `profiles.nome`).
   - Aplica rate limit por hash do IP (`support_contact_rate_limits`).
   - Persiste `support_tickets` (`source = 'form'`, `ticket_number` gerado pela trigger `tr_set_ticket_number`) e `support_messages` (`visibility = 'public'`, `channel = 'form'`, `sender_type = 'customer'`, `delivery_status = 'sent'`).
   - Enfileira o evento versionado `support.ticket_created` (`eventVersion: 1`, `eventId: ticket_created:<ticketId>`) em `support_outbox_events` e dispara imediatamente ao webhook `N8N_WEBHOOK_SUPPORT` (header `X-Internal-Secret`). Falhas do webhook não perdem o chamado: o evento fica em `failed` (com backoff progressivo) ou `uncertain` (em caso de timeout após envio) para reconciliação e replay via `POST /api/internal/support/outbox-replay`.
   - Antes do corte definitivo do legado SMTP, a cópia interna continua opcionalmente controlada por `SUPPORT_DISABLE_LEGACY_SMTP_COPY` (padrão `false`), com headers `X-NM-Source: form` e `X-NM-Ticket-Id`.

2. **Ingestão de e-mail e correlação (`POST /api/internal/support/ingest`)**:
   - Autenticado por `X-Internal-Secret` (`INTERNAL_API_SECRET` em tempo constante).
   - `create_from_email`: cria ticket + primeira mensagem pública (`channel = 'email'`) com deduplicação atômica por `(gmail_mailbox, gmail_message_id)`.
   - `correlate_email_reply`: correlaciona retornos exclusivamente por `(gmail_mailbox, gmail_thread_id)` ou referências MIME reais (`In-Reply-To` / `References`) combinadas com validação do remetente participante do chamado (`contact_email`). Nunca funde chamados apenas por assunto ou nome. Referências ambíguas ou remetente inesperado retornam `review_ambiguous` sem alterar registros nem expor dados.
   - **Reabertura**: retorno válido em chamado `resolved` ou `closed` reabre o mesmo registro (`status = 'open'`, `reopened_at`, `reopen_count + 1`, `resolved_at = null`) preservando todo o histórico e o mesmo `ticket_number`.
   - `record_team_reply`: registra resposta pública aprovada da equipe (`sender_type = 'team'`, `is_admin = true`, `visibility = 'public'`) com os IDs Gmail/MIME da thread.
   - `resolve_intake` (DEV-367, etapa de formulário) recebe o evento normalizado do n8n. Confere a versão, o tipo e o ID na outbox e confirma o UUID, o protocolo e o vínculo no chamado gravado. Reentregas consultam o mesmo chamado. Divergências vão para revisão sem expor identificadores do chamado.
   - A classificação de cadastro serve à curadoria. No formulário público, o vínculo com a conta segue pendente mesmo quando o e-mail corresponde a um cadastro. Quando a consulta falha, o contexto indica `desconhecido` e a rota retorna HTTP 503 para nova tentativa.
   - Gmail pelo novo contrato retorna HTTP 503 até a implementação da correlação transacional. A validação com OpenBot e Notion fica para a homologação integrada.
   - `slack_claim`: com `SUPPORT_SLACK_CHANNEL_ID` configurado (ID de canal do Slack), o `resolve_intake` reserva o alerta em `support_effect_ledger` (`effect_type = 'slack_alert'`) e devolve `{ effect_key, channel_id, thread_ts }`. A chave é `slack:ticket_created:<ticket_id>` na abertura (um alerta por chamado) e `slack:<event_type>:<event_id>` nos demais eventos. Reentrega, execução concorrente, alerta já enviado ou incerto devolvem `null`. Sem canal configurado, em revisão ou com cadastro `desconhecido`, também `null`. O n8n registra o resultado com `complete_effect` (`sent`, `failed` ou `uncertain`) e grava a thread com `link_providers`. Um alerta `failed` volta a ser reservado na próxima entrega; um `uncertain` só depois de `reconcile_effect`. O alerta leva só protocolo, status e link interno, nunca dados do cliente.
   - `claim_effect` / `complete_effect`: reserva atômica em `support_effect_ledger` para evitar duplicidade de efeitos (item Notion, confirmação Gmail, alerta Slack) sob concorrência ou reentrega.

## Área do cliente (`/app/suporte`)

- O formulário abre chamados e mostra o protocolo. Em **Meus chamados**, o titular acompanha o status, as datas e o histórico. A conversa continua por e-mail.
- `GET /api/support/tickets/:id` filtra por `user_id = locals.user.id` e pagina por `(created_at, id)`. O histórico mostra mensagens com `visibility = 'public'` e `delivery_status = 'sent'`. Chamados sem titular associado ficam fora do painel.
- `POST /api/support/tickets/:id/reply` responde HTTP 410 ao usuário autenticado e orienta a responder ao e-mail da equipe.

## Banco e segurança

- Migration aditiva: `supabase/migrations/20261201180000_dev365_dev366_support_unified.sql`.
- `messages_select` em `support_messages` reforça `visibility = 'public'` no RLS para usuários não-admin.
- `support_outbox_events` e `support_effect_ledger` possuem RLS habilitado e acesso exclusivo via `service_role`.

## Contrato do webhook único do n8n (DEV-365/366, 02/12/2026)

Aberturas pelo formulário e eventos legados do painel usam o **mesmo** webhook do workflow `2oBN6Bnc1e7BYvM4`
(TESTE: `/webhook-test/mlk-sup-formulario-openbot`, que só recebe com o workflow escutando no editor; produção após o corte: `/webhook/mlk-sup-formulario-openbot`; header `X-Internal-Secret` = credencial `[NM] X-Internal-Secret`),
que converge com o Gmail Trigger no normalizador e entrega ao OpenBot com HMAC.

- O normalizador **descarta** eventos sem `email_cliente`, `assunto` ou `mensagem`, e o webhook responde 200 na hora.
  Por isso `dispatchSupportEvent` monta o contrato antes de enviar (`resolveSupportWebhookContract`) e,
  se faltar algum desses campos, **não envia**: o evento fica `failed` com `last_error = missing_contract_fields`.
- O contrato vai dentro de `data` do envelope (o normalizador lê `data`), sem remover os campos antigos:

| Campo | Origem |
|---|---|
| `versao` | `1` |
| `event_id` | `event_id` da outbox (chave de idempotência) |
| `origem` | `form_public` (formulário sem login), `form_auth` (com login), `panel_reply` (resposta/reabertura pelo painel) |
| `ticket_id`, `ticket_number` | `support_tickets` |
| `auth_verified` | `true` no painel e no formulário com login |
| `user_id` | dono do chamado ou `null` |
| `email_cliente` | resolvido no servidor: `support_tickets.contact_email` ou `profiles.email` do dono. Nunca do corpo da requisição |
| `assunto`, `mensagem` | chamado e mensagem gravados |
| `caixa_suporte` | `SUPPORT_INBOX_EMAIL` ou `suporte@nomemagnetico.com.br` |
| `ocorrido_em` | `occurredAt` do evento |
| `modo_teste` | `true` quando `SUPPORT_N8N_TEST_MODE=true` (TESTE: o OpenBot não grava no Notion) |

Vale para todos os caminhos: gravação atômica (RPC), fallback, reconciliação da fila e reenvio.
Nunca trafegar token, cookie ou dados de pagamento.

Antes do primeiro teste real sem `modo_teste`, o OpenBot (`10701bd3-...`) precisa aceitar as origens
`form_public`, `form_auth` e `panel_reply`, além de `gmail`.
