# Acentos nas sugestões de nome (DEV-385)

Decisão do Guilherme (05/12/2026): as sugestões testam a tabela de acentos inteira, incluindo o grave. O anel ° e o apóstrofo continuam fora das sugestões; o cálculo continua lendo todos quando a pessoa digita.

Lista única em `src/backend/numerology/acentos-sugestao.ts`:

| Vogal | Naturais (etapas normais) | Reserva (grave e trema) |
|---|---|---|
| a | á ã | à ä |
| e | é ê | è ë |
| i | í | ì ï |
| o | ó ô õ | ò ö |
| u | ú | ù ü |

O circunflexo em "a" (â) continua fora do Nome Social, como antes.

## Como cada caminho usa

- **Dia a dia** (`products/nome-social.ts`): as etapas V2/V3/V5 seguem só com os acentos naturais. Grave e trema entram no nível de reserva **R (160–170)**, junto do `incluirSevero`, só quando as etapas normais não enchem a lista. Por isso o que o produto já entrega não muda. Em pares de acentos só entram as formas naturais.
- **Bebê já registrado** (`products/nome-bebe-chat/harmonizarNomeRegistradoBebe`): usa o motor do Nome Social, então herda a regra.
- **Bebê, ainda não nasceu**: sugere nomes de um banco (`pool.ts`); não gera acentos.
- **Artístico** (`products/nome-artistico/proximos.ts`): acento continua como reserva, depois das formas naturais, agora com a lista inteira (`variacoesComAcento`). "Prefiro sem acento" continua respeitado.
- **Harmonização legada** (`harmonization.ts`): usa a lista inteira, acento por último.

## Tempo de geração

Medido com 5 nomes × 3 datas (15 gerações) em `analisarNomesSocial([], nome, data)`: Nome Social 1289 ms antes, 1370 ms depois (≈86 → 91 ms por geração). Artístico 53 → 201 ms (≈4 → 13 ms por geração). Deixar grave e trema nas etapas normais multiplicava o tempo por 4,5; por isso ficam na reserva.

## Textos

`canonical-terms-sistema.ts` (reserva do glossário) cita o grave e o trema. O glossário vem do banco (`glossary_terms`); o texto do termo de harmonização precisa ser atualizado lá (`docs/sops/glossario-edicao.md`).
