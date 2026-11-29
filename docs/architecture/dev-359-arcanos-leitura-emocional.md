# Arcano regente e o lado emocional (DEV-359)

Pesquisa de 28/11/2026 que sustenta o texto do arcano no manual do bebê (PDF) e no painel.

## Conclusão

- **Não encontramos relação científica comprovada** entre arcanos e a vida emocional de uma pessoa.
- A relação existe como **leitura simbólica de tradição**. É assim que o produto apresenta, sem diagnóstico, previsão ou promessa.
- A **base do nosso texto** é o material do curso de Numerologia Cabalística registrado em `src/backend/numerology/arcanos.ts` (cabeçalho do arquivo: "baseado no material canônico do curso"). O PDF original do curso sobre os arcanos não está no repositório e não foi conferido (as quatro aulas recebidas depois não tratam de arcanos, ver [fontes do curso](dev-359-fontes-do-curso.md)).

A pesquisa foi uma busca na web, não uma revisão sistemática de literatura.

## O que as fontes dizem

| Assunto | O que diz | Fonte |
|---|---|---|
| Origem das cartas | Os Arcanos Maiores nasceram para jogos de cartas na Itália do século XV e tinham pouco sentido esotérico antes do século XVIII. | [Wikipedia, Major arcana](https://en.wikipedia.org/wiki/Major_arcana) |
| Sentidos ocultistas e Cabala | Court de Gébelin (década de 1780) e Etteilla deram sentidos esotéricos e divinatórios; Éliphas Lévi, no século XIX, ligou as cartas à Cabala. A ligação não é uma tradição antiga comprovada. | [Wikipedia, Major arcana](https://en.wikipedia.org/wiki/Major_arcana), [The Skeptic, história do Tarô](https://www.skeptic.org.uk/?p=54496) |
| Leitura psicológica | Sallie Nichols (*Jung and Tarot*, 1980) lê os 22 arcanos como imagens arquetípicas da individuação junguiana. É uma interpretação, não uma evidência. | [Simon & Schuster, edição atual](https://www.simonandschuster.co.uk/books/Tarot-and-the-Archetypal-Journey/Sallie-Nichols/9781578636594) |
| Pesquisa em psicologia | A busca achou sobretudo estudos qualitativos e pequenos, sobre o tarô como apoio à reflexão. Não achou estudo controlado que o valide como instrumento de avaliação. | [Dissertação, Univ. of Victoria](https://dspace.library.uvic.ca/server/api/core/bitstreams/fa98a1d1-0507-45b9-8a8e-6f93c66467cd/content), [Ivtzan e French, teste de validade](https://www.researchgate.net/profile/Christopher-French-4/publication/266041454_TESTING_THE_VALIDITY_OF_TAROT_CARDS_CAN_WE_DISTINGUISH_BETWEEN_A_REAL_AND_A_CONTROL_READING/links/54c3e6200cf219bbe4ec997d/TESTING-THE-VALIDITY-OF-TAROT-CARDS-CAN-WE-DISTINGUISH-BETWEEN-A-REAL-AND-A-CONTROL-READING.pdf) |
| Uso no mercado brasileiro | Há praticantes que associam o arcano regente a "padrões emocionais", sem citar estudo. O cálculo descrito (data de nascimento, 1 a 22) **é diferente do nosso**. | [Personare, Arcano regente](https://www.personare.com.br/conteudo/arcano-regente-m275546) |

## Como o nosso sistema calcula

O arcano regente aqui é o **número que sobra na ponta do Triângulo da Vida** do nome (de 1 a 9). Não é o "arcano pessoal" calculado pela data de nascimento, comum em outros sites. Os nomes seguem a ordem em que a Justiça é o 8 (no baralho Rider-Waite a Justiça é o XI).

## Do curso para o texto dos pais

Cada texto em `ARCANO_BEBE` (`products/nome-bebe-chat/temperamento-pais.ts`) tem três partes: o tema emocional, o que observar (vem do campo `desafio` do curso, sem rótulos adultos) e como acolher.

| Arcano | Ideia no material do curso (`arcanos.ts`) | Tema emocional no manual |
|---|---|---|
| 1 O Mago | iniciar a jornada, potenciais a manifestar, intuição como guia | coragem para começar e confiança na própria intuição |
| 2 A Papisa | intuição guiando a razão, imaginação com o coração, paciência, amor, persistência | sentir antes de explicar |
| 3 A Imperatriz | natureza sociável, criação, firmeza de propósito, imaginação criativa | afeto que se mostra criando e convivendo |
| 4 O Imperador | autoridade sem imposição, verdade, honestidade, humanização | segurança que vem da verdade e da constância |
| 5 O Papa | busca de conhecimento, equilíbrio pela contenção dos impulsos | aprender a dar nome e medida ao que sente |
| 6 Os Enamorados | escolhas, anseio por amor dedicado, conflitos carregados de desejo | vínculos e escolhas que mexem com o coração |
| 7 O Carro | nova direção, conquista, autoconhecimento, humildade | força para seguir e lidar com ganhar e perder |
| 8 A Justiça | escolha e consequência, equilíbrio entre opostos, verdade | senso do que é justo |
| 9 O Eremita | mundo interior, prudência, "ser o que está no coração", autoconhecimento | mundo interior e tempo de recolhimento |

As frases de "como acolher" são orientação editorial nossa para a família. **Não** vêm do curso nem de pesquisa, e precisam da revisão de quem conhece o método.

## O arcano cruzado com os cinco números

Cada arcano tem um texto próprio para o manual do bebê (`ARCANO_BEBE`), escrito a partir do sentido original de `arcanos.ts`, com o nome do bebê. A seção "O arcano e os números" lê o significado de cada número (`SIGNIFICADO_NUMERO_BEBE`) no seu lugar do mapa, junto do dom do arcano (`conexoesArcanoNumeros`).

**Nova busca (28/11/2026):** não achamos fonte que ligue o arcano regente à Motivação, Impressão, Expressão, Destino ou Missão. [numerologiacabalistica.org](https://numerologiacabalistica.org/triangulo-invertido/) define o arcano regente como o que finaliza o Triângulo Invertido, sem dizer o que ele influencia. Não existe dado numerológico com comprovação científica para isso.

O que sustenta o cruzamento:

1. O arcano regente do produto sai das mesmas letras do nome e é um número de 1 a 9, o mesmo universo dos cinco números.
2. A numerologia associa a **Motivação** à vida íntima e afetiva; por isso a leitura emocional começa por ela. A apostila ["A essência dos números"](https://numerologiacabalistica.org/wp-content/uploads/2021/05/NUMEROLOGIA-CABALISTICA-A-ESSENCIA-DOS-NUMEROS.pdf) descreve Motivação como o "eu interior" e a Impressão como o "eu exterior", unidos na Expressão.

**O cruzamento em si é regra editorial do Nome Magnético**, a ser confirmada pelo dono do método.

## Regras de copy

- Sempre "na leitura simbólica", "tende a", "observem".
- Nunca diagnóstico, saúde, previsão ou "a criança é".
- O PDF e o painel **não** mostram fonte, material de origem nem conta. A origem e o cálculo ficam em `/como-funciona-o-score#manual-do-bebe` (o painel tem o link "Como calculamos"). No PDF, o rodapé de todas as páginas traz o aviso de autoconhecimento.
