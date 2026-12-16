# Como funciona · ensaio do piloto

Na home local com configuração do TESTE, Chromium comparou a versão da main e o piloto. Cada imagem mostra os três passos na ordem. A primeira linha é a versão anterior e a segunda é a nova, com cada captura ajustada para caber na prancha. Medidas abaixo em pixels CSS do navegador.

[360 px](comparacao-360.jpg) · [390 px](comparacao-390.jpg) · [768 px](comparacao-768.jpg) · [1024 px](comparacao-1024.jpg) · [1440 px](comparacao-1440.jpg) · [Vídeo de navegação e troca no celular](piloto-390.mp4)

| Largura | Texto de cada passo, antes → depois | Altura do visual de sugestões, antes → depois | Altura ao selecionar Social / Artístico / Bebê |
| ---: | ---: | ---: | ---: |
| 360 | 15 → 16 | 966 → 306 | 306 / 306 / 306 |
| 390 | 15 → 16 | 921 → 277 | 277 / 277 / 277 |
| 768 | 16 → 16 | 872 → 262 | 262 / 262 / 262 |
| 1024 | 17 → 18 | 872 → 305 | 305 / 305 / 305 |
| 1440 | 17 → 18 | 872 → 281 | 281 / 281 / 281 |

Com JavaScript desligado, o título da versão anterior tinha opacidade efetiva zero. No piloto, título, descrições, navegação por âncoras e seleção nativa dos exemplos estão no HTML inicial. Repetimos a 390 px com cache frio, CPU 4× mais lenta, latência de 160 ms e scripts retidos: o texto ficou visível e o exemplo Bebê pôde ser escolhido antes de liberar os scripts. Testamos teclado (Enter nas âncoras e setas nas três opções), movimento reduzido e ausência de rolagem horizontal nos cinco tamanhos.

As nove combinações de identificação de CTA, posição de analytics e destino da home permaneceram idênticas. Os testes não enviaram eventos a serviços externos. O piloto fica restrito a “Como funciona”. A expansão às demais seções depende da revisão visual do Guilherme.
