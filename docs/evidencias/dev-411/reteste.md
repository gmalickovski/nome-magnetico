# DEV-411 · reteste após atualizar a base

Chromium abriu as mesmas 12 entradas a [360 px](contextos-360.jpg), [768 px](contextos-768.jpg) e [1280 px](contextos-1280.jpg). As pranchas mostram home, Nome Social, blog, artigo, login, checkout, app, resultado, chat e três telas do admin. O build é do merge de main no #247. As sessões, os dados e as respostas do serviço no ensaio são sintéticos e locais.

As 36 navegações terminaram com HTTP 200 e a largura do documento coube na viewport. A rota de resultado abriu o painel de Minhas análises. Blog e artigo usaram o tema claro e fundo computado rgb(250, 249, 247). A landing, o blog e o app exibiram elementos com a sombra do token. As rotas de checkout e promoções foram abertas sem executar pagamento ou criar promoção. As pranchas são amostras de viewport, sem homologação de todos os hovers, modais, recortes ou registros no ambiente compartilhado.
