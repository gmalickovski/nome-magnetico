# DEV-299 — contratos de PDF, contexto e avaliação manual

## Mapa e capítulos

`resolveRadarContext` é a fonte compartilhada de contexto do chat, da reabertura e do PDF. `radarVersion` e `radarSnapshot` são campos aditivos de `frequencias_numeros`; não exigem schema novo. O snapshot identifica nascimento e assinatura e guarda os cinco eixos efetivamente calculados. Nomes ou versão diferentes impedem seu reaproveitamento.

O Mapa usa `computeContextualRadarAxes`, sem alterar a nota global. Os valores são índices de 0 a 100, e o delta é uma diferença em pontos. Ausência de contexto usa o motor geral e é explicitada. `getScoreTierVisual` resolve a cor de cada série pelo score, com o mesmo RGB integral da estrela, sem clarear o traço por alfa; a opacidade de preenchimento de 4% é compartilhada entre HTML e PDF. Nascimento é desenhado antes da assinatura, pontilhado e fino; assinatura fica por cima com linha contínua mais forte. O PDF também distingue quadrado e círculo. O SVG reserva folga moderada entre parágrafo, rótulo superior, rótulos inferiores e legenda.

Essência, Harmonização, Nome Harmonizado e Anexos são capítulos com `<Page>` independentes. Não juntar capítulos para ocupar espaço sobrando. Âncoras de seção ficam no primeiro filho de cada capítulo; usar `PDFSectionAnchor`, pois IDs diretamente em uma `Page` que se estende podem apontar à última folha.

O divisor preto de Anexos abre a primeira página da leitura complementar dos triângulos, logo após Conclusão. Os Arcanos são um assunto posterior desse mesmo capítulo; não devem carregar o primeiro divisor de Anexos somente depois dos triângulos.

O sumário suporta níveis 0–3 e pagina pelo espaço real, com cada entrada indivisível e títulos de capítulos acompanhados pela próxima entrada. As linhas dos capítulos usam as tonalidades do corpo: Essência vermelha, Harmonização dourada, Nome Harmonizado verde e Anexos escuro, com fundos claros e texto contrastante. Não limitar a quantidade de entradas por folha. Os seis triângulos complementares mantêm seus componentes/conteúdo e destinos; só a localização muda para Anexos → Leitura complementar dos triângulos. Vida continua nas duas leituras principais. A ficha completa de Arquétipo Vibracional fica em Harmonização, antes do Mapa, sem duplicação nos anexos. O two-pass resolve as páginas; títulos também presentes no índice devem ser localizados nos testes pelo destino real do corpo, não pela primeira ocorrência textual.

## Cota manual e persistência

`POST /api/evaluate-name` recebe `action: start` para registrar o contexto validado e emitir um ID opaco vinculado ao usuário; `action: evaluate` aceita esse ID e um nome. Histórico/contador fornecido pelo navegador nunca define o saldo. Resultados únicos concluídos consomem uma das cinco avaliações; duplicata, entrada inválida e exceção não consomem. O cálculo síncrono não cede execução entre verificação e contagem.

As sessões são efêmeras (24 horas) e não ficam em memória (DEV-421, 07/12/2026). O pm2 roda 2 processos em cluster, e a sessão em memória falhava quando `start` e `evaluate` caíam em processos diferentes ("sessão expirada"). Agora o ID é um token assinado por HMAC (titular, chave do chat, contexto, validade e nomes já avaliados). O segredo deriva de `MANUAL_NAME_SESSION_SECRET`, `INTERNAL_HMAC_SECRET`, `INTERNAL_API_SECRET` ou `SUPABASE_SERVICE_ROLE_KEY`, nessa ordem; sem nenhum, usa um segredo do processo (só dev). Cada nome avaliado devolve um token novo, que o cliente guarda. ID antigo ou vencido responde 410 e o chat abre outra sessão uma vez, sozinho. Limite conhecido: reusar um token antigo recupera cota já gasta; isso só refaz um cálculo local, sem IA e sem banco.

Resultados manuais têm `origem: manual` e score real do painel v3. Salvar/exportar continua pelo fluxo existente, com `nomes_manuais` limitado a cinco e ranking somente dos nomes vistos no chat. O caminho de persistência aceita nota inferior para manual, mantém a regra de melhoria para geração automática e grava os resultados no JSON já existente. O popup de salvar/baixar é preservado.

Nenhum nome ou nascimento é enviado pelos novos eventos de analytics. Validações e testes usam fixtures fictícias; revisão editorial e smoke autenticado no ambiente TESTE continuam necessários antes de qualquer liberação humana.
