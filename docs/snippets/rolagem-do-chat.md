# Rolagem do chat (DEV-371)

Arquivo: `src/frontend/components/app/chat/rolar-no-painel.ts`.

**Regra:** no chat, nunca usar `element.scrollIntoView()`. Ele rola todos os ancestrais que conseguem rolar, inclusive a moldura do chat (`overflow: hidden`). A moldura sobe para baixo do header e, no pior caso, a tela fica preta (reproduzido em 02/12/2026: a moldura chegou a 860 px).

| Função | Uso |
|---|---|
| `rolarNoPainel(el, { bloco, margem })` | Leva o elemento para `start`, `center`, `end` ou `nearest` mexendo só no `.chat-scroll-pane`. `start` deixa 12 px de respiro abaixo do topo do painel. |
| `rolarAoFimDoPainel(painel)` | Desce até a última mensagem. |
| `travarRolagemDaMoldura([moldura, casca])` | Se algo rolar a moldura ou a `.nm-chat-shell` (foco de campo, teclado virtual), ela volta a zero. Ligada no `NomeSocialChat`. |

Comportamento ao mostrar sugestões:
- Primeiro lote: o título "Sugestões do sistema" (`data-nm-sugestoes-sistema`) fica logo abaixo do header.
- "Gerar outras opções": o primeiro card novo fica no topo (DEV-305).
- Enquanto a pessoa vê as sugestões, mensagens do sistema não puxam a tela para o fim. Volta a seguir o fim quando ela escreve.

Teste: `rolar-no-painel.test.ts` (proíbe `scrollIntoView` no chat e confere as contas).
