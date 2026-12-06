# Homologar o formulário de suporte (DEV-417)

Teste a entrada externa em `/suporte-piloto` e a entrada autenticada em `/app/suporte-piloto`. Entre na conta de teste antes de abrir a rota interna. Use assuntos diferentes para distinguir os envios. A página usa o iframe público do widget **Suporte Nome Magnético**, em pt-BR, no departamento Nome Magnético (1499814000000443029) do Zoho Desk da Studio MLK. O endereço em `src/backend/support/zoho-piloto.json` vem de **Formulários da web → Widget de feedback → Suporte Nome Magnético → Exibir opções → iFrame**.

Para homologar, use dados fictícios e uma caixa controlada pelo responsável pelo teste. Preencha os campos oferecidos pelo widget, com um assunto exclusivo. Se houver campo de nome, preencha-o separadamente do e-mail. Resolva o CAPTCHA manualmente e envie uma única vez. Se a confirmação ficar incerta, consulte a fila antes de repetir. O link de contingência abre o mesmo widget.

Confirme pelo assunto que há exatamente um chamado no departamento Nome Magnético e nenhum evento correspondente no legado. Registre campos, ID, fila e resultado na DEV-417. O anexo está desabilitado.

Para suspender o piloto, esvazie as strings da configuração e publique a alteração. Para remover a rota, reverta o PR do piloto.

## Transição das entradas definitivas (PR #255)

| Entrada | Destino e comportamento |
| --- | --- |
| `/suporte` | Widget da fila padrão Studio MLK, mesmo para visitante com sessão. |
| `/app/suporte` | Exige sessão e usa o widget da fila padrão Studio MLK. A página não envia dados da conta ao iframe. |
| `/suporte-piloto`, `/app/suporte-piloto` | Widget anterior do departamento Nome Magnético, preservado para homologação e rollback. |
| Links de detalhe ou paginação em `/app/suporte` | Redirecionamento para `/suporte#contato` descarta os parâmetros. |
| E-mail de suporte | Roteamento atual permanece em operação. O retorno do piloto #107 chegou à mesma conversa sem duplicata. |

O Zoho Desk é a fila oficial. Cleiton faz triagem e prepara rascunhos. Guilherme revisa e envia as respostas. O cartão externo usa o fundo e as cores de texto do tema do site. A opção de cor do Feedback Widget documentada pelo Zoho controla a aba flutuante. O interior do iframe mantém o fundo branco e o CAPTCHA do Zoho. [Guia oficial](https://help.zoho.com/portal/en/kb/desk/support-channels/web-form/articles/creating-feedback-widget-and-advanced-web-form)

### Inventário para o corte posterior

- O site deixa de montar PublicContactForm e SupportForm. O iframe recebe o envio diretamente. O link de contingência abre esse mesmo widget.
- Antes de desativar qualquer integração, identifique consumidores de `POST /api/support/contact`, a cópia SMTP controlada por `SUPPORT_DISABLE_LEGACY_SMTP_COPY` e eventos pendentes em `support_outbox_events`. Preserve o endpoint e permita reconciliação pelo replay interno.
- O webhook `N8N_WEBHOOK_SUPPORT` atende o workflow compartilhado `2oBN6Bnc1e7BYvM4`. Separe os efeitos ligados às entradas antigas de formulário dos eventos de painel e Gmail. Revise confirmações de e-mail, triagem, gravação no Notion e alertas no Slack antes de desativar cada efeito.
- O inventário histórico identifica os workflows de triagem `q6XPRbg15kBHSTVT`, de alerta `KxXjVEhs4nV9UC4j` e uma ingestão paralela por Apps Script. Confirme o estado real e a ausência de consumidores antes de qualquer desligamento. Preserve Gmail, DNS e o histórico. [Inventário e controles do legado](../devops/support-n8n-cutover-rollback.md)
- A consulta interna continua no painel de suporte de operações. Preserve as APIs de atendimento e ingestão, as tabelas de chamados e mensagens, os protocolos TKT e o ledger de efeitos.

### Liberação e rollback

O destino definitivo usa o endereço público em `src/backend/support/zoho-studio-mlk.json`. O cabeçalho do widget é Suporte Nome Magnético. O objetivo é operar exclusivamente Nome Magnético na fila padrão do Zoho Desk Free. Antes de liberar, validar um envio com CAPTCHA nessa fila e a operação fora do trial. O rascunho do piloto #106 apareceu no Android. Se as entradas definitivas precisarem voltar ao legado após a publicação, reverta somente o merge do PR #255 sobre a main atual, execute testes e build e publique pelo pipeline normal. Verifique o formulário público, o autenticado e a consulta interna. As rotas piloto da v1.52.0 continuam disponíveis para conferir chamados já criados no Zoho. O rollback de interface dispensa restauração de banco ou reenvio de tickets.
