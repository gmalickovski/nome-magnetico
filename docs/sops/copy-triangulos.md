# SOP · Copy e marketing sobre os triângulos (24/11/2026)

**Decisão (Guilherme, 24/11/2026):** o Nome Magnético não vende mais "4 triângulos". O cálculo principal é o **Triângulo da Vida**. Os triângulos **Pessoal, Social e Destino** aparecem só como **leitura complementar, informação extra no PDF**.

## O que escrever

| Em vez de | Escreva |
| --- | --- |
| "4 triângulos", "os quatro triângulos" | "Triângulo da Vida" |
| "zero bloqueios nos 4 triângulos" | "zero bloqueios no Triângulo da Vida" |
| "análise dos 4 triângulos" | "Triângulo da Vida e leituras complementares no PDF" |
| "Vida, Pessoal, Social e Destino" como cálculo | "Triângulo da Vida (principal); Pessoal, Social e Destino como leitura complementar no PDF" |

- Pessoal, Social e Destino podem ser citados como **informação extra** do PDF, nunca como parte do cálculo da nota nem como requisito das sugestões.
- A nota de 0 a 100 parte do Triângulo da Vida (v3: `descontosSequenciasVida`).

## Onde vale

Landing, páginas de caminho, anúncios, e-mails (Brevo), FAQs (`faq_items`), glossário (`glossary_terms`), blog, metas de SEO, mockups da landing e textos de PDF voltados ao cliente.

Telas de resultado, PDFs, prompts da IA e glossário reserva foram atualizados em 01/12/2026 (DEV-352). Os textos publicados no banco (`glossary_terms`, `textos_numerologia`) já não usavam a expressão.

## Estado do código (para não prometer o que o motor não faz)

- O motor calcula os 4 e descarta sugestões com bloqueio em qualquer um. Isso equivale a filtrar só pelo Triângulo da Vida: os outros três somam a mesma constante às letras, então as repetições caem nas mesmas posições (DEV-352, 0 divergências em 100 mil nomes).
- Por isso, toda sugestão pode ser descrita como "sem bloqueio no Triângulo da Vida nem nas leituras complementares".
- Os **códigos** podem diferir entre triângulos (ex.: Vida 111, complementar 999). No nome de nascimento, contar os do Triângulo da Vida e citar à parte os que só aparecem nos complementares.
- Regra de qualidade: nota 80+ para nomes novos, 70+ para variações. Não mexer no filtro.

## Checagem antes de publicar copy

```bash
grep -rniE "4 tri[âa]ngulos|quatro tri[âa]ngulos" src docs
```
