# DEV-165 · Ícones nos e-mails transacionais

Oito PNGs transparentes 88×88 (2×), com traço dourado aprovado. O e-mail os mostra em 44×44 como decoração (`alt=""`); o texto do título fica intacto. Cada banner tem cor sólida de fallback para clientes que ignoram o gradiente. Nada muda no assunto, no texto restante, nos links, nos destinatários, nas credenciais ou nos gatilhos. Correções de texto/contraste e proteção de acesso em reembolso são outras mudanças e não entram neste pacote.

## Preparar o patch sem publicar

1. Faça backup da versão ativa do workflow n8n `6RcWDhG0S3EzFzik`. Use somente uma cópia sanitizada e não versione workflow exportado, credenciais ou dados de clientes.
2. Sirva os PNGs neste caminho versionado em TESTE, com HTTP 200, `image/png`, HTTPS e acesso sem login (clientes de e-mail fazem fetch separado). Não use data URI, SVG inline ou URL autenticada. Confira todos os oito arquivos.
3. A partir da versão base `43bedce9-928d-4b77-aa96-b7bf193e0e1b`, gere as oito operações de parâmetro HTML: `node prepare.mjs workflow-sanitizado.json https://ORIGEM-TESTE > patch-teste.json`. O script não chama API e interrompe se a versão, o hash do HTML ou o cabeçalho divergir. O `workflowId` do patch identifica a origem, **não** o destino do teste.
4. Aplique os HTMLs à cópia isolada sem gatilho público, com envio exclusivo para Mailtrap. Confira a mensagem recebida e as imagens, título/CTA com imagens bloqueadas, legibilidade móvel e nenhum envio fora do sandbox. Guarde o recibo sanitizado; remova só fixtures descartáveis.
5. Só após homologar e servir os oito PNGs no domínio produtivo, gere o patch com a origem produtiva. Em produção, confira novamente o workflow e os hashes; aplique no rascunho e inspecione o diff antes de publicar. Preserve a versão anterior para rollback. Não apague assets já utilizados por e-mails enviados.

O PR não atualiza nem publica o workflow n8n. Os assets passam pelo deploy normal do site; não requerem migração ou DNS novo.
