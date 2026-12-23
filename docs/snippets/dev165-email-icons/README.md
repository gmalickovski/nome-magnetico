# DEV-165 · Ícones nos e-mails transacionais

Oito PNGs transparentes 88×88 (2×), com traço dourado aprovado. O e-mail os mostra em 44×44 como decoração (`alt=""`); o texto do título fica intacto. Cada banner tem cor sólida de fallback para clientes que ignoram o gradiente. O gerador de ícones não muda assunto, textos, links, destinatários, credenciais ou gatilhos. A redação opcional de análise pronta está descrita separadamente ao final; contraste e proteção de acesso em reembolso continuam fora do escopo.

## Preparar o patch sem publicar

1. Faça backup da versão ativa do workflow n8n `6RcWDhG0S3EzFzik`. Use somente uma cópia sanitizada e não versione workflow exportado, credenciais ou dados de clientes.
2. Sirva os PNGs neste caminho versionado em TESTE, com HTTP 200, `image/png`, HTTPS e acesso sem login (clientes de e-mail fazem fetch separado). Não use data URI, SVG inline ou URL autenticada. Confira todos os oito arquivos.
3. A partir da versão base `43bedce9-928d-4b77-aa96-b7bf193e0e1b`, gere as oito operações de parâmetro HTML: `node prepare.mjs workflow-sanitizado.json https://ORIGEM-TESTE > patch-teste.json`. O script não chama API e interrompe se a versão, o hash do HTML ou o cabeçalho divergir. O `workflowId` do patch identifica a origem, **não** o destino do teste.
4. Aplique os HTMLs à cópia isolada sem gatilho público, com envio exclusivo para Mailtrap. Confira a mensagem recebida e as imagens, título/CTA com imagens bloqueadas, legibilidade móvel e nenhum envio fora do sandbox. Guarde o recibo sanitizado; remova só fixtures descartáveis.
5. Só após homologar e servir os oito PNGs no domínio produtivo, gere o patch com a origem produtiva. Em produção, confira novamente o workflow e os hashes; aplique no rascunho e inspecione o diff antes de publicar. Preserve a versão anterior para rollback. Não apague assets já utilizados por e-mails enviados.

O PR não atualiza nem publica o workflow n8n. Os assets passam pelo deploy normal do site; não requerem migração ou DNS novo.

## Redação opcional da mensagem de análise pronta

Os PNGs já estão em produção pelo #319; este rascunho não precisa publicá-los novamente. O helper `neutral-analysis-complete.mjs` é separado do gerador visual: na cópia sanitizada de TESTE, aplique-o somente a `user.analysis_complete` e somente com a versão de referência confirmada. Passe `{ nodeName, versionId, subject, html }`; use o HTML com o ícone já preparado se estiver validando ambos no mesmo e-mail. O helper devolve assunto/HTML para inspeção; não chama n8n, SES ou Mailtrap.

A mudança remove a referência incorreta a Nome Social para resultados de outros caminhos e usa `/app/analises` quando não há deep link válido. O restante da expressão de URL, o CTA, Reply-To, ícone e destinatário ficam como estavam. Não aplique aos e-mails de checkout/reembolso. Rode `node --test neutral-analysis-complete.test.mjs` e confirme a mensagem recebida em Mailtrap; sem publicar a produção nesta etapa.
