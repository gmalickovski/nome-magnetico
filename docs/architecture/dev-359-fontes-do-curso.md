# Fontes do curso: tabela, cores, perfil alquímico e caminhos do bebê (DEV-359)

Conferência de 28/11/2026 sobre quatro aulas do Curso de Numerologia Cabalística (www.cursodenumerologiacabalistica.com), entregues pelo dono do produto. Os PDFs não ficam no repositório.

Aulas: "Tabela e Gráfico Numerológico", "Cores Favoráveis", "Relação dos Números com a Alquimia" e "Perfil Alquímico".

## 1. Tabela de letras e acentos

Os **valores da tabela conferem** com `src/backend/numerology/core.ts`: letras de 1 a 8, Ç = 6, X = 6, agudo +2, til +3, circunflexo +7, anel +7, crase e trema ×2, apóstrofo +2 na letra anterior.

**Uma diferença, sem mudança no código.** Quando a letra acentuada passa de 9, os exemplos das aulas reduzem a letra antes de somar:

| Exemplo da aula | Aula | Motor |
|---|---|---|
| Ò (7 × 2) | 14 → 5 | 14 |
| Antônio Araújo (aula de cores) | soma 48, com Ô = 5 | soma 57, com Ô = 14 |

O motor segue a decisão anterior da DEV-260 ("mantém", com teste `soma 57`). No Antônio Araújo a Expressão dá 3 nos dois jeitos. Nem sempre: como a diferença é de 9 por letra, ela pode mudar quando uma soma intermediária cai em 11 ou 22. Numa amostra de 200 nomes montados com prenomes e sobrenomes acentuados, 6 mudaram algum número (por exemplo, a Expressão de "Cauê Lima": 4 no motor, 22 com a letra reduzida, com Motivação 3 nos dois métodos). A amostra não representa a frequência real. No Triângulo da Vida não há diferença, porque a linha base já reduz cada letra.

**Decisão do dono do método (30/11/2026): fica como está por enquanto** (o motor mantém a letra acima de 9). Mudar afeta todos os produtos e análises já salvas.

A própria aula da tabela registra que o autor não encontrou literatura que explique os valores das letras e dos acentos, nem os cálculos do curso.

## 2. Cores: um método só, pelo número de Expressão

Implementado em `src/shared/nome-bebe/cores-nome.ts` (testes ao lado). A aula de cores traz duas linhas (número de Expressão e dia natalício reduzido); o produto usa **só a Expressão**, nos quatro caminhos do bebê. A tabela é a da aula.

**Não dá para afirmar qual método os numerólogos mais usam.** A busca de 28/11/2026 não achou padrão nem levantamento, e foi pequena:

| Fonte | Método |
|---|---|
| Apostila ["A essência dos números"](https://numerologiacabalistica.org/wp-content/uploads/2021/05/NUMEROLOGIA-CABALISTICA-A-ESSENCIA-DOS-NUMEROS.pdf) | Expressão do nome de batismo (o texto lido não traz a tabela de cores) |
| [Modelo de mapa cabalístico](https://pdfcoffee.com/numerologia-cabal-stica-pdf-free.html) | dia de nascimento |
| [Johann Heyss, Vya Estelar](https://www.vyaestelar.com.br/post/6079/numerologia-revela-cores-que-mais-te-favorecem) | diz que não há cálculo de uma cor única para a pessoa |
| [Astrolink](https://www.astrolink.com.br/artigo/numerologia-cores) (pitagórica) | data completa de nascimento |
| Aula do curso | ensina as duas; o autor usa o dia |

A tabela por dia de nascimento da aula é muito parecida, nos trechos conferidos por resultados de busca, com a de Cheiro, [*Book of Numbers*](https://archive.org/stream/cheirosbookofnumbers/Cheiro's%20Book%20of%20Numbers_djvu.txt), que usa o sistema caldeu, e não o cabalístico.

**Por que a Expressão** (decisão de produto, a confirmar pelo dono do método):

1. Aparece em material cabalístico brasileiro.
2. Funciona nos quatro caminhos do bebê, inclusive com data prevista, em que o dia ainda não é conhecido.
3. Acompanha o nome, que é o assunto do produto.

**Atenção para o nome artístico:** a apostila diz que as cores seguem o nome de batismo e não mudam com ajuste de assinatura. Antes de levar cores ao artístico ou a personagens, decidir qual nome vale. Ainda não foi aplicado.

**O que o cliente vê:** as cores, ideias de uso e o aviso de tom aproximado. Nada sobre curso, aula, método ou conta. A lógica do cálculo fica em `/como-funciona-o-score#manual-do-bebe`; o painel tem o link "Como calculamos".

As três bolinhas "Cores que combinam com o nome" (`CORES_HARMONIA_BEBE`), sem fonte conhecida, foram removidas.

**Pedras:** nenhuma das quatro aulas trata de pedras. Não foram incluídas.

**Nome artístico:** o módulo de cores é independente do bebê e pode ser usado lá. Ainda não foi aplicado: o PDF artístico aguarda o retorno do dono do produto.

## 3. Perfil alquímico: não usar

| Pergunta | O que encontramos |
|---|---|
| Enxofre, Sal e Mercúrio existem na história? | Sim, são os três princípios (*tria prima*) ligados a Paracelso, um modelo sobre a matéria e a medicina ([Wikipedia](https://en.wikipedia.org/wiki/Principle_(chemistry)), [Oxford, Cabinet](https://www.cabinet.ox.ac.uk/node/3388)). |
| A ligação com os números 1 a 9, 11, 22 e 33 é tradicional? | Não achamos fonte histórica nem numerólogo independente que a use. |
| Quem criou? | Daniél Fidélis, da escola Alquimia Operativa, escreve que é "uma leitura que criei há alguns anos" ([artigo](https://www.alquimiaoperativa.news/p/perfil-alquimico-numerologia-cabalistica), aberto só em parte; o resto é pago). |
| É o mesmo curso das aulas? | O endereço impresso nas aulas redireciona para o mesmo produto de venda que um [artigo dessa escola](https://www.alquimiaoperativa.news/p/o-que-e-numerologia-cabalistica) divulga. É um forte indício, não prova de autoria das aulas. |

A busca não foi exaustiva. A conclusão prática: a suspeita de criação própria tem apoio, e **não há base para apresentar o perfil como numerologia cabalística reconhecida**.

Além da origem, o texto da aula tem afirmações que o produto não pode publicar, sobre peso corporal, saúde mental, libido e agressividade. Não entra em nenhum produto. No caso do bebê, não há versão adaptável sem reescrever o método.

## 4. Caminhos do bebê e o PDF de cada um

O chat grava toda análise do bebê como `product_type = nome_social` com `perfilChat.motivo = bebe`. `resolvePdfVariant` (`src/shared/pdf-format.ts`) leva os quatro caminhos ao **mesmo** componente, `NomeBebeChatPDF`.

| Caminho | Sugestões | Particularidades do manual |
|---|---|---|
| Data prevista | sim, testadas em 29 dias | calendário dos dias possíveis (item extra no sumário) |
| Data marcada | sim | capa e quadro falam em data marcada; aviso para refazer se o dia mudar |
| Nasceu, sem registro | sim | "Quem chegou" |
| Nasceu e foi registrado | **harmonização** do nome registrado | "Quem chegou"; o manual lê o nome do registro (inclusive arcano e cores) e a harmonização escolhida entra como parte própria |

### Registrado: harmonização com a lógica do Nome Social

Decisão do dono do produto (28/11/2026): no bebê registrado vale a lógica do Nome Social, comparando o nome de nascimento (o do registro) com o nome harmonizado escolhido. O registro não muda.

- **Motor:** `harmonizarNomeRegistradoBebe` chama o motor do Nome Social sem alterá-lo: nenhuma opção com bloqueio e nota acima da do nome registrado, 3 por rodada, até 9. O primeiro nome é sempre mantido (acento ou grafia podem mudar), regra própria deste caminho.
- **Chat e painel:** grupo "Harmonização do nome registrado"; ao escolher, o painel mostra "O que muda". No **painel** (chat e Minhas análises), decisão do dono do produto (29/11/2026): junta a harmonização do Nome Social (notas lado a lado e estrela dupla) com os cartões do bebê, que leem a forma harmonizada e dizem o que mudou em relação ao registro (`src/shared/nome-bebe/comparacao-registro.ts`). No **PDF**, arcano, arquétipo, cores e família continuam lendo o nome registrado.
- **PDF:** o manual lê o nome registrado. Depois da Parte 3 entra "Harmonização do nome" (comparação em estrela e tabela; Triângulo da Vida do harmonizado e como usar). Não há comparação com nomes não registrados na Parte 2.
- **Sem forma harmonizada** (ou sem escolha): o manual é só a leitura do registro.

`NomeBebePDF.tsx` é outro componente, usado apenas por análises com `product_type = nome_bebe` (formato antigo). Não foi alterado.

**Limitação conhecida (DEV-352):** o aviso de bloqueio considera os quatro triângulos e a página desenha só o Triângulo da Vida. Num nome registrado, a tabela pode citar uma sequência que não aparece no desenho.
