# Interface operacional do Nome Magnético

O admin usa a navegação e os componentes do aplicativo, não um tema paralelo. Cinzel fica nos títulos; Inter, nos textos e controles. Use dourado nos estados ativos, ações principais e ícones de contorno. Sobre dourado, use ícone/texto escuro.

## Composição

* `AdminLayout` é dono do H1. Use `intro` para um parágrafo auxiliar e H2 para seções. Não repita o título dentro de um cartão.
* `nm-ops-panel` aplica margem interna, borda e superfície. `nm-ops-form` e `nm-ops-field` dão espaçamento de grupo e de rótulo. Combine com o grid necessário; não copie os tokens para cada tela.
* Prefira `Button`, `Input`, ícones de linha do app e os componentes `OpsFilters` e `OpsSheet` para as mesmas interações. Os controles nativos dentro do admin recebem a mesma base em `src/styles/admin-ops.css`: campos de uma linha em pílula; multilinha com quatro cantos de 14 px e redimensionamento vertical.
* Escala de espaçamento: 4/8/12/16/24/32 px. Evite colocar outro cartão só para adicionar padding. Para listas/linhas clicáveis, preserve um alvo de 48 px sempre que possível e foco bem visível.
* Hierarquia adaptada do [Material Design 3](https://developer.android.com/develop/ui/compose/designsystems/material3#typography): H1 de 24/32, 28/36 ou 32/40 (fonte/entrelinha conforme largura); títulos de seção de 22/28, corpo de 16/24 e rótulos de 14/20. É uma adaptação web com a marca do aplicativo, não uma troca de fontes.
* Celular: empilhe, preserve o espaço da navegação inferior e use os filtros do painel móvel. Tablet: duas colunas quando o conteúdo couber. No desktop, a barra lateral do admin tem largura reservada e rótulos visíveis na janela ampla; não se expande sobre os filtros. Tabelas largas devem ser cartões ou rolar dentro de uma região própria, nunca alargar a página inteira.

## Aceite de mudança visual

Teste com teclado e zoom, larguras compacta/média/ampla e registros fictícios longos. Confira título único, foco, tamanhos dos campos, acesso às ações, filtros, página sem rolagem horizontal e contraste. Manter operações e permissões inalteradas; não capturar clientes reais como evidência.
