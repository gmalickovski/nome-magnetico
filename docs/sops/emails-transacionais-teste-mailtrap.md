# E-mails transacionais em TESTE com Mailtrap

Última atualização: 2026-11-28 · DEV-358

Testar e-mails de pagamento (e outros eventos do `notify()`) sem envio real e sem tocar nos workflows de produção do n8n.

## Peças

| Peça | Onde | Observação |
| :--- | :--- | :--- |
| Workflow de TESTE | n8n `[NM]-[TESTE]-Eventos de e-mail (Mailtrap)` (`v3ZeFLZHhWPElWH3`) | Cópia do `[NM]-[OPS]-Eventos de e-mail`. Sem Slack, Brevo ou encaminhamento a workflows de produção. `payment.confirmed` e `payment.failed` com os templates de produção corrigidos; `cart.abandoned` com cópia do template 27 do Brevo e do mapa de motivos do `[NM]-[MKT]-Recuperação de carrinho` (sem espera de 1 h, consulta ao Supabase, opt-out ou envio pelo Brevo); demais eventos caem em "Outros eventos (captura)", que manda o JSON do evento para a caixa. |
| Webhook | `https://n8n.studiomlk.com.br/webhook/events-nm-teste-<sufixo>` | O caminho completo está no nó **Webhook TESTE**. Sem o segredo de produção `N8N_EVENTS_WEBHOOK_SECRET`. |
| Caixa | Mailtrap Email Sandbox `My Sandbox` (5053033) | Só captura: nada é entregue ao destinatário. O plano gratuito recusa rajadas (`550 5.7.0 Too many emails per second`): os nós de e-mail tentam 3 vezes com 5 s de intervalo, e testes em sequência devem espaçar os eventos em cerca de 15 s. |
| Credenciais | Cofre `Studio MLK - TESTE`: `mailtrap-studiomlk` (token da API) e `NM-TESTE-Mailtrap Sandbox SMTP` (SMTP) | No n8n, credencial SMTP **Mailtrap Sandbox SMTP (TESTE)**. |

## Rodar

1. No `.env` local (nunca no `.env.1password`), aponte `N8N_WEBHOOK_TRANSACIONAL` para o webhook de TESTE e deixe `N8N_EVENTS_WEBHOOK_SECRET` vazio. `APP_URL=http://localhost:4321` faz os links do e-mail apontarem para o ambiente local (`notify()` envia `baseUrl`).
2. Gere o evento pelo app (compra no Stripe sandbox, Pix expirado etc.) ou chame `notify()` com payload sintético.
3. Confira no n8n a execução do workflow de TESTE e, no Mailtrap, assunto, texto, links e os relatórios de HTML e spam. Envio pela API do Sandbox não gera `Message-Id`, o que soma 4 pontos de spam artificiais; pelo SMTP isso não acontece.

## Última validação (28/11/2026)

`notify()` do app → webhook de TESTE → SMTP Mailtrap: `payment.confirmed` (5838957221), `payment.failed` com Pix (5838957428) e `cart.abandoned` capturado (5838957476). Spam 0, texto e HTML, primeiro nome e links no ambiente local.

Carrinho: `cart.abandoned` (5839037169) entregue com o payload do builder do app. Desde 28/11/2026 o template 27 em produção saúda com `params.firstName`, que o `[NM]-[MKT]-Recuperação de carrinho` repassa do payload (antes usava `contact.NOME` do Brevo, que podia ter o nome completo). Mudança no template 27 precisa ser repetida no ramo de TESTE.

## Produção (v1.41.1, 28/11/2026)

Os templates corrigidos de `payment.confirmed` e `payment.failed` estão no `[NM]-[OPS]-Eventos de e-mail` (versão `89268c61`; anterior `0b8b4482`). O fluxo de carrinho está na versão `0dcaed3a` (anterior `731f9853`). Para desfazer, republique a versão anterior no n8n; no template 27, volte a saudação para `contact.NOME`.

## Regras

- Nunca disparar o workflow de produção com dados de teste: ele envia pelo Amazon SES e avisa no Slack.
- Os nós de e-mail da cópia só podem usar a credencial do Mailtrap. Ao criar ou importar nós, o n8n tende a atribuir a credencial **SMTP Amazon SES** automaticamente: confira antes de ligar o nó.
- Mudança aprovada no TESTE só vai ao workflow de produção com OK do Guilherme.

## Payload dos eventos de pagamento

- `firstName`: só o primeiro nome (`greetingFirstName`), com fallback para a parte local do e-mail e depois "Cliente".
- `baseUrl`: origem do ambiente (`APP_URL`), acrescentada pelo `notify()` a todo evento transacional.
- `payment.failed`: `payment_method` (`card` | `pix`) e `reason_type` (`expired` | `declined`) definem o texto do template.
