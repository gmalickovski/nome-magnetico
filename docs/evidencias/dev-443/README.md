# Janela de datas do bebê

Chromium na rota de análise, conta dedicada do Supabase TESTE e fichas fictícias. Informamos os nomes dos pais, “Ana Laura Aurora”, sexo e data prevista, abrimos a sugestão e o painel de análise. Comparamos a mesma ficha antes/depois e repetimos com data registrada, sem janela. Cada largura abaixo mede o `ul.grid-cols-7` visível, em pixels CSS. A coluna “virada” descreve a disposição dos dois meses depois do ajuste.

| Viewport | Grade da sugestão, um mês | Grade do painel, um mês | Virada na sugestão | Virada no painel |
| ---: | ---: | ---: | --- | --- |
| 390 | 256 → 256 | 256 → 256 | 256, empilhadas | 156 + 156 |
| 1024 | 256 → 461 | 256 → 269 | 224 + 224 | 269, empilhadas |
| 1440 | 256 → 771 | 256 → 363 | 379 + 379 | 363, empilhadas |
| 1920 | 256 → 1120 | 256 → 478 | 554 + 554 | 233 + 233 |

A área útil de cada card manteve a largura anterior. As sete colunas, a legenda e a data prevista continuaram visíveis. Não houve rolagem horizontal da página. A ficha com nome registrado exibiu zero calendários nos quatro tamanhos.

Comparação a 1440 px: antes em cima, depois embaixo. [Sugestão](sugestao.png) · [Painel lateral](painel.png).
