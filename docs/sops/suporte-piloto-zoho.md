# Homologar o formulário de suporte (DEV-417)

Teste a entrada externa em `/suporte-piloto` e a entrada autenticada em `/app/suporte-piloto`. Entre na conta de teste antes de abrir a rota interna. Use assuntos diferentes para distinguir os envios. A página usa o iframe público do widget **Suporte Nome Magnético**, em pt-BR, no departamento Nome Magnético (1499814000000443029) do Zoho Desk da Studio MLK. O endereço em `src/backend/support/zoho-piloto.json` vem de **Formulários da web → Widget de feedback → Suporte Nome Magnético → Exibir opções → iFrame**.

Para homologar, use dados fictícios e uma caixa controlada pelo responsável pelo teste. Preencha os campos oferecidos pelo widget, com um assunto exclusivo. Se houver campo de nome, preencha-o separadamente do e-mail. Resolva o CAPTCHA manualmente e envie uma única vez. Se a confirmação ficar incerta, consulte a fila antes de repetir. O link de contingência abre o mesmo widget.

Confirme pelo assunto que há exatamente um chamado no departamento Nome Magnético e nenhum evento correspondente no legado. Registre campos, ID, fila e resultado na DEV-417. O anexo está desabilitado.

Para suspender o piloto, esvazie as strings da configuração e publique a alteração. Para remover a rota, reverta o PR do piloto.
