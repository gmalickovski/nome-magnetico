# Acentos nas sugestões de nome (DEV-385)

Decisão do Guilherme (05/12/2026): as sugestões consideram **sempre** a tabela de acentos inteira, incluindo grave e trema, com uma lógica que distorça o nome o mínimo possível, visual e foneticamente. O anel ° e o apóstrofo continuam fora das sugestões; o cálculo continua lendo todos quando a pessoa digita.

Lista única em `src/backend/numerology/acentos-sugestao.ts`:

| Vogal | Acentos testados |
|---|---|
| a | á ã à ä |
| e | é ê è ë |
| i | í ì ï |
| o | ó ô õ ò ö |
| u | ú ù ü |

O circunflexo em "a" (â) continua fora do Nome Social, como antes.

## Como o motor minimiza a distorção

Cada acento novo tem um **custo** (`src/backend/numerology/distorcao-acento.ts`), a soma de duas partes:

| Parte | Regra | Custo |
|---|---|---|
| Visual | agudo, circunflexo | 0 (uso corrente no português) |
| | til | 0 |
| | grave | 2 (só aparece em "à"; destoa em nome próprio) |
| | trema | 3 (saiu do português em 2009; lembra grafia estrangeira) |
| Fonético | acento na vogal **tônica** da palavra | 0 (só confirma a pronúncia) |
| | acento em outra vogal | +1 (sugere deslocar a sílaba forte: "Paula" lido como "Paulá") |
| | til | +1 (nasaliza a vogal: Ana vira Anã) |

A vogal tônica vem de uma heurística do português (`indiceVogalTonica`): acento já escrito manda; sem acento, terminações em a/e/o/as/es/os/am/em/ens são paroxítonas, em i/u/l/r/z/x/im/um/ns são oxítonas, e -ia/-io/-ua/-uo sem acento são hiato (tônica no i/u). `-ski/-sky` são paroxítonas.

Exemplos (Paula, tônica no "a" de "au"): Páula 0, Paulá 1, Pàula 2, Paulà 3, Paulä 4.

### Onde o custo entra

- **Dia a dia** (`products/nome-social.ts`): todos os acentos entram nas etapas normais. O custo soma ao nível de geração (`add(v.nome, nivelDaEtapa + v.custo)`), então, dentro de cada etapa, a forma que menos distorce vem antes. O custo máximo (5) nunca cruza a etapa seguinte. Em **pares** de acentos só entram agudo, til e circunflexo (com grave e trema o número de pares explodiria).
- **Grafia**: `classificarGrafia` marca grave e trema novos como `artificial` (`temAcentoForaDoPortugues`). A sugestão continua válida e aparece na lista (e como Maior nota, quando for a de maior nota), mas **só vira Principal** quando não há opção natural no mesmo patamar de nota. Isso vale para o Principal por entrevista e para o modo "nota mais alta".
- **Empate de nota**: o Principal e o destaque da lista desempatam por `distorcaoDoNome` (nível de geração, que já inclui o custo do acento) antes de ordenar por nome.
- **Bebê já registrado** (`products/nome-bebe-chat/harmonizarNomeRegistradoBebe`): usa o motor do Nome Social, então herda a regra.
- **Bebê, ainda não nasceu**: sugere nomes de um banco (`pool.ts`); não gera acentos.
- **Artístico** (`products/nome-artistico/proximos.ts`): `variacoesComAcento` devolve todas as variações da lista, ordenadas por custo (empate: ordem da lista). Acento continua como técnica de reserva e "Prefiro sem acento" continua respeitado.
- **Harmonização legada** (`harmonization.ts`): usa a lista inteira, acento por último.

## Efeito nos testes de referência

- `nome-social-v3.test.ts`, níveis: "Guilherme Málickovski Correa" passa de 30 para 31 e "Guilherme Málickovski" de 40 para 41 (agudo fora da tônica custa 1). A ordem V1 < V2 < V3 não muda.
- `nome-social-v3.test.ts`, "Juliana Martins Rocha · 18/03/1992": o Principal continua "Juliana Rochã" 93, mas agora a Maior nota é "Martins Rochà" 94 (grave, artificial), em segundo na lista; "Juliana Rocha" 91 segue na lista.
- "Ana Paula Ferreira Lima · 23/07/1988": o Principal continua "Ana Paula Férreira" 93; "Ana Pàula" 94 é artificial e não assume.

## Tempo de geração

`analisarNomesSocial([], nome, data)` com 5 nomes × 3 datas (15 gerações): Nome Social 1289 ms antes, ≈1940 ms depois (≈86 → 130 ms por geração, mais candidatos para analisar: 193 → 281 em "Juliana Martins Rocha"). Artístico 53 → ≈230 ms (≈4 → 15 ms por geração).

## Textos

`canonical-terms-sistema.ts` (reserva do glossário) cita o grave e o trema. O glossário vem do banco (`glossary_terms`); o texto do termo de harmonização precisa ser atualizado lá (`docs/sops/glossario-edicao.md`).
