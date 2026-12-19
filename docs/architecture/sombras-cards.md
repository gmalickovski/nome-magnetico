# Sombras de card: fonte única (DEV-411)

Toda sombra de card, overlay e painel lateral do Nome Magnético (site, blog, app do cliente e admin) sai de um lugar só: os tokens do bloco **"SOMBRAS · FONTE ÚNICA"** em `src/styles/global.css`, expostos como utilitários do Tailwind em `tailwind.config.mjs` (`theme.extend.boxShadow`).

## Utilitários

| Utilitário | Token | Onde usar |
|---|---|---|
| `shadow-card` | `--nm-card-shadow` | Todo card, painel, formulário em card, bolha do chat, pílula de cabeçalho, mockup de aparelho |
| `shadow-card-hover` | `--nm-card-shadow-hover` | O mesmo card no hover, ou um mockup em destaque (`elevated`) |
| `shadow-overlay` | `--nm-overlay-shadow` | Modal, dropdown, popover, tooltip, toast e botão fixo (FAB) |
| `shadow-sheet-up` | `--nm-sheet-shadow-up` | Bottom sheet e dock do celular |
| `shadow-sheet-left` | `--nm-sheet-shadow-left` | Painel que entra pela direita (ex.: `OpsSheet` no desktop) |
| `shadow-sheet-right` | `--nm-sheet-shadow-right` | Sidebar fixa à esquerda (`AppShellSidebar`) |

Em CSS puro ou `style=""`, use `var(--nm-card-shadow)` e os demais tokens. As classes `.nm-floating-card`, `.nm-floating-card-interactive`, `.nm-floating-tile` e `.nm-glossary-card` já usam os tokens. Para um popover com `.nm-floating-card`, some `.nm-floating-card--overlay`.

## Direção e intensidade

Cada superfície projeta uma única sombra difusa para baixo e à direita. O deslocamento e o desfoque aumentam no hover e nos elementos flutuantes. Painéis fixos projetam a sombra para dentro da tela. O tema claro muda apenas a cor e a opacidade em `--nm-shadow-ink`.

Em pilhas e transições entre páginas, aplique a sombra à base ou ao contêiner comum. Assim a intensidade permanece constante quando muda o número de itens visíveis.

## Regras

1. Um elemento usa um token só. Não somar `shadow-*` do Tailwind com `box-shadow` de uma classe CSS.
2. Não usar `shadow-lg`, `shadow-xl`, `shadow-2xl`, `shadow-md` nem `shadow-[...]` escura em card. Precisa de variação? Crie um token novo no mesmo bloco do `global.css` e um utilitário no `tailwind.config.mjs`.
3. Anel de seleção ou foco não é sombra: use `ring-*` (ex.: `ring-4 ring-[#D4AF37]/15`), que se combina com `shadow-card` sem anular.
4. Brilho dourado de botão ou destaque (`shadow-lg shadow-[#D4AF37]/20`, `shadow-[0_2px_16px_rgba(212,175,55,.35)]`, `shadow-gold`) não é sombra de card e fica no componente.
5. Sombra cortada vem de `overflow-hidden` ou `overflow-x-auto` no pai sem espaço. Dê padding ao pai ou tire o overflow. O `overflow-hidden` do próprio card não corta a sombra dele.

## Exceções conhecidas

- `src/pages/api/download-pdf.ts`: página HTML avulsa gerada no servidor, sem o `global.css`. Mantém a sombra inline.
- `PdfMockupPages.tsx`: `shadow-sm` nos blocos brancos que imitam a página impressa do PDF (tema claro do papel).
- `precos.astro` e `PricingSection.tsx`: aura dourada do card de preço em destaque.
- `shadow-inner` em selos e ícones (sombra interna, não de card).

## Conferência rápida

```bash
grep -rnE "shadow-(lg|xl|2xl|md|\[)" src --include=*.tsx --include=*.astro --include=*.ts
```

O que sobrar deve ser brilho dourado, anel interno (`inset`) ou uma das exceções acima.
