# Design System Strategy: The Celestial Alchemist



## 1. Overview & Creative North Star: "The Celestial Alchemist"

This design system moves away from the sterile, "app-like" interfaces of the past decade toward a **High-End Editorial** experience. Our Creative North Star is **The Celestial Alchemist**: a visual language that feels ancient yet digital, mysterious yet authoritative.



We break the "standard template" look by utilizing **intentional asymmetry** and **tonal depth**. Instead of rigid grids, we treat the screen as a canvas where golden highlights (`primary`) pierce through a deep, mystical void (`surface-dim`). By replacing the previous blue with a deep, spiritual purple (`tertiary`), we evoke a sense of ritual and wisdom. We prioritize breathing room over information density, ensuring every element feels curated and premium.



---



## 2. Colors: Light Through the Void

Our palette is rooted in the contrast between the eternal dark (`#131313`) and the divine glow of gold (`#D4AF37`).



* **Primary (Golden Radiance):** Use `#f2ca50` and `#d4af37` for moments of high importance. These are not just "colors" but signals of value and enlightenment.

* **Secondary (Subtle Earth Tones):** The supporting `#76746a` (a deep, earthy gray-brown) provides a grounding counterpoint to the more vibrant hues. Use this for less prominent UI elements, chips, and secondary actions where a muted but rich presence is desired.

* **Tertiary (Mystical Depth):** The transition to `#d7c6ff` and `#bea5ff` (Roxo Místico) provides a spiritual layer. Use this for interactive secondary elements or background glows that suggest intuition and depth.

* **Semantic / Compatibility Colors:** Used strictly for scores, status, and numerological compatibility.
  * *Ressonância Total (Excellent):* `emerald-500` / `emerald-400`
  * *Vibração Complementar (Good/Mastery):* `sky-500` / `sky-400`
  * *Vibração Neutra (Acceptable):* `amber-500` / `amber-400`
  * *Tensão Vibracional (Warning/Critical):* `red-400` / `red-600`

* **The "No-Line" Rule:** Under no circumstances are 1px solid borders to be used for sectioning. Boundaries must be defined solely through background color shifts. For example, a `surface-container-low` section sitting on a `surface` background provides all the separation needed.

* **Surface Hierarchy & Nesting:** Treat the UI as stacked sheets of obsidian. An inner card (`surface-container-highest`) should sit inside a section (`surface-container-low`), creating depth without a single structural line.

* **The Glass & Gradient Rule:** For primary CTAs or Hero sections, use a subtle linear gradient from `primary` to `primary-container`. For floating elements (menus/modals), apply **Glassmorphism**: use semi-transparent surface colors with a `backdrop-blur` of 20px to 40px.



---



## 3. Typography: The Sacred & The Modern

We use a high-contrast typographic scale to balance the traditional with the functional.



* **Display & Headlines (Cinzel):** Our serif choice, Cinzel, carries the weight of stone-carved inscriptions. Use `display-lg` (3.5rem) with wide tracking for a cinematic, editorial feel. Headers should never feel "crowded."

* **Body & Labels (Inter):** The "sans-serif" Inter provides the necessary modern clarity. It acts as the functional anchor to the decorative Cinzel.

* **Hierarchy Note:** Use `headline-sm` in all-caps with `0.1em` letter-spacing for sub-headers to reinforce the premium, "boutique hotel" aesthetic.



---



## 4. Elevation & Depth: Tonal Layering

We reject the drop-shadows of 2014. Elevation in this system is achieved through light and atmospheric perspective.



* **The Layering Principle:** Depth is "stacked."

* *Base Layer:* `surface` (#131313).

* *Section Layer:* `surface-container-low`.

* *Component Layer (Cards):* `surface-container-highest`.

* **Ambient Shadows:** One source only (DEV-411). Cards use `shadow-card` (`shadow-card-hover` on hover); modals, dropdowns, tooltips and FABs use `shadow-overlay`; sheets use `shadow-sheet-*`. Values live in the `--nm-*-shadow` tokens in `src/styles/global.css`: one soft layer per surface, down and slightly right, never a harsh edge or a top halo. See `docs/architecture/sombras-cards.md`.

* **The "Ghost Border" Fallback:** If accessibility requires a container edge, use the `outline-variant` token at **15% opacity**. It should be a whisper, not a statement.

* **Glassmorphism:** Navigation bars and floating cards must use `surface-variant` at 60% opacity with a blur effect, allowing the "spiritual purple" of the background to bleed through.



---



## 5. Components: Sculpted Elements



* **Buttons:**

* *Primary:* `rounded-full`, background: `primary-container`, text: `on-primary-container`. Use a subtle inner-glow (top-down) to simulate a physical metallic surface.

* *Secondary:* `rounded-full`, `outline-variant` (ghost border), text: `primary`.

* **Cards:**

* Always `rounded-2xl` (1.5rem to 2rem).

* **Strict Rule:** No dividers. Use `spacing-6` (2rem) of vertical white space to separate the card header from the body content.

* **Input Fields:**

* `surface-container-lowest` backgrounds.

* Focus state: A 1px `ghost border` using the `tertiary` (Purple) color to signal spiritual focus/activation.

* **Selection Chips:**

* `rounded-full`. When selected, use a gradient from `tertiary` to `tertiary-container` to evoke a "glowing" effect.

* **Celestial Dividers (Custom):** Instead of lines, use a 3-dot cluster or a single, highly-faded `primary` gradient line that vanishes into the background at both ends.



---



## 6. Do's and Don'ts



### Do:

* **Use Asymmetry:** Place a `display-lg` headline off-center to create a high-end editorial rhythm.

* **Embrace the Dark:** Allow large areas of `#131313` to remain empty. Negative space is a luxury.

* **Micro-animations:** Use slow, easing transitions (800ms "out-expo") for appearing elements to mimic a meditative breath.



### Don't:

* **Don't use pure white:** Never use `#FFFFFF` for text. Use `on-surface` (#e5e2e1) to maintain a soft, premium look that doesn't strain the eyes.

* **Don't use sharp corners:** Every interactive element must respect the `rounded-2xl` or `rounded-full` rule to maintain the "holistic" and "organic" feel.

* **Don't clutter:** If more than 5 elements are competing for attention, increase the spacing scale or move content to a "nested" surface.

---

## 7. Product Color Extension (18/12/2026; approved by Guilherme 19/12/2026)

The Celestial Alchemist base above stays canonical: dark base, gold primary, purple secondary, Cinzel + Inter, official logo, breathing room, pill buttons. Product color is an accent layer only — keyword, badge, icon, short gradient, soft card tint — never a full page background or body text color.

| Product | Accent | Deep tint | Notes |
|---|---|---|---|
| Harmonização Magnética | `#D4AF37` gold | `#2A2110` | Brand signature; paths share it |
| Meu Ciclo | `#A78BFA`, gradient `#7C3AED → #A78BFA` | `#2A1B4A` | VibraWeb purple heritage, harmonized with Mystical Purple above |
| Mapa Magnético | Multicolor by life area: gold, purple, magenta `#E879C6`, coral `#FB923C`, turquoise `#2DD4BF`, blue `#60A5FA`, green `#4ADE80` | dark base | Area-to-color mapping pending Cláudia; headline and CTA stay gold |
| Nome Magnético Pro | Petrol `#2A9D8F`, button `#0F766E` | `#12312E` | Sober B2B; petrol approved by Guilherme 19/12/2026 |
| Análise da Essência | Coral `#FF7A66` (approved by Guilherme 20/12/2026) | `#2A2110` | Entry point; coral is the standard accent color of the Análise da Essência page |

Suggested code tokens: `--nm-base`, `--nm-gold`, `--produto-harmonizacao`, `--produto-ciclo`, `--produto-mapa-*`, `--produto-pro`. Full merged design system, components, examples and agent checklist: Notion, linked from `AGENTS.md`. Copy per page/section: "Copy e direção visual das páginas" in Notion.

## 8. Product Symbols & Home Rule (19/12/2026; final hollow-circle logos approved by Guilherme 20/12/2026)

SVG symbols, one per product, never replacing the official N+M logo. Family signature since 20/12/2026: **hollow circles** — thin gold ring, empty center, concave notch cut into the line, breathing room around each circle; name in Cinzel Bold in the product color beside or below the symbol. Product color/symbol is an accent only — never a full page background. Subtle animation with a complete static state for reduced motion/mobile/PDF. Full drawing spec: merged design system in Notion, section 6A; page blueprint: `docs/architecture/paginas-produtos-simbolos.md`.

- **Mapa Magnético:** continuous-gradient wave (gold → coral → magenta → purple → turquoise) with **3 hollow gold circles** (start, middle, end). Final approved 20/12/2026.
- **Meu Ciclo:** purple ring thickening into a triangular arrowhead, a single hollow gold circle at the start of the line with a concave notch cut into the start tip. New form approved 20/12/2026, replacing the 3-circle version.
- **Harmonização Magnética:** gold signature without underline, hollow gold circle at the end following the stroke direction. Final approved 20/12/2026; underline removed in the single-mould update of 21/12/2026.
- **Nome Magnético Pro:** petrol compass with short clock-tick marks (east/south/west) and a hollow gold circle at North. Final approved 20/12/2026.
- **Análise da Essência:** now has a logo (Guilherme's decision, 20/12/2026) — single-peak rounded wave forming an "A" without crossbar, straight empty start tip (person is lost), hollow gold circle at the end of the stroke following the line direction (arrival point). **Coral `#FF7A66`** is its standard accent color, including on the Análise da Essência page.
- **Home rule:** the Home is the parent-brand page — gold on dark, without many differentiated color elements. Each product's color appears only contained inside its section/card (symbol, badge, detail, button); the strong product color lives on its landing page.
- **Application rule (19/12/2026, updated 20/12/2026):** each of the five products (including Análise da Essência) is identified by its own logo wherever it appears — page, card, dock, post and piece. Name beside the symbol is the default; name below for narrow/vertical spaces; symbol only in dock/avatar/icons. Use the product-color version on dark backgrounds, gold monochrome on the Home and neutral uses, black (`#111111`) on light backgrounds, white (`#FFFFFF`) and gray (`#8A8A8A`) only where the application calls for it. The general Nome Magnético logo remains the official brand logo and is never replaced by the product symbols.
- **Final SVG assets:** the approved logos live in `docs/assets/logos-produtos/` (per product: symbol, name-beside and name-below in color/gold/black/white/gray, plus gold monochrome on dark background as `-dourado-fundo-escuro` for all three layouts — gold `#D4AF37` symbol + text + hollow circle, requested by Guilherme on 21/12/2026 for Home/neutral use — and name-below in product color on dark background as `-nome-abaixo-fundo-escuro`, plus the official full logo recolored in gold/black/white as `nome-magnetico-*.svg`, with a README describing each logo and the application rule). Hollow-circle cutouts use clipPath evenodd in local coordinates (never masks — cairosvg ignored/displaced masks and the line crossed the circle centre in PNG), so the centre is hollow/transparent and transparency is real. The full PNG package (64–1024 px, transparent and dark background) stays outside the repo.

- **Single mould / proportional system (21/12/2026, Guilherme):** all five logos are built on the same mould of size and lines, changing only the line shape and inner elements; the shared hollow circles are identical. One shared measure across every variant (color, black/white/gray and gold) — name in Cinzel Bold 20 with letter-spacing 1.2; useful symbol height 28 units for symbol-only and name-beside, 35 for name-below (fixed 1.25x ratio); linear symbols (Análise da Essência, Harmonização, Mapa) with useful width ~40 at that height, round symbols (Meu Ciclo, Pro) centred in the same mould; main line visual thickness 2.3 at height 28 in all five (Meu Ciclo keeps the approved ring taper within that range; Pro secondary ticks 1.5); hollow circle identical in every product and layout — outer diameter 6.5, stroke 1.1; Harmonização without underline/risk, signature + circle only in every variant and layout; symbol-to-text gap 10 for name-beside and 14 for name-below (more breathing room between symbol and text, requested 21/12/2026), outer padding 8; canvas symbol-only 80x64, name-beside height 64, name-below height 80 (widths vary by name). Before this, symbol heights ranged 21.2 (Mapa) to 43.2 (Pro), hollow circles 5.6 to 8.8 and main-line thickness ~1.3 (Harmonização) to ~4.2 (Mapa).

- **Standard line × hollow-circle cut (21/12/2026, Guilherme):** the hollow circle sits in the middle with a hollow/transparent centre and the line **never touches** the circle edge — one standard spacing across every product, layout and variant. Free gap of **1.80** between the circle outer edge (Ø6.5, radius 3.25, stroke 1.1) and any crossing line/element at symbol height 28 (symbol-only and name-beside): concave cut radius **5.05**. Name-below (height 35) is proportional: gap **2.25**, cut radius **5.50** (Ø stays 6.5). Applies to all 7 circles (Essência 1, Harmonização 1, Mapa 3, Meu Ciclo 1, Pro 1 including the compass ring; ticks and needle do not touch), one cutout hole per circle, no duplicates. Cutouts are **clipPath evenodd in local coordinates**, not masks. Before: gap 1.70 (radius 4.95) on Essência/Mapa/Meu Ciclo, gap 0 on Harmonização/Pro, duplicate holes on Mapa. QA sheet `folha-qa-circulos-vazados.png` in the local package; full spec in Notion design system section 6A.

- **Client-area navigation (20/12/2026):** Minha área is a hub of large product cards; the mobile dock (max 5 buttons, Início/Conta anchors, short visible labels) and the desktop left sidebar (collapsed symbols, expands with text, contextual submenu per product, footer with Blog/Suporte/Glossário/Configurações/Conta/switch-environment/Sair) change by context. Blog/Suporte/Glossário/Configurações live in Conta, not in the product dock. Full spec: `docs/architecture/area-do-cliente-navegacao.md` and the Notion architecture (source of truth).
- **Análise da Essência naming (20/12/2026):** the product formerly called Análise Gratuita is now **Análise da Essência**, first step of the linked product journey. On its page, a **"gratuita" tag in a gold pill** sits beside the name; CTAs keep **"Análise gratuita"** to draw attention. Coral `#FF7A66` remains the page accent color. Logo assets renamed to `analise-da-essencia*.svg`.
