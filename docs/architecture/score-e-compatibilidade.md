# Sistema de Score e Compatibilidade Vibracional

> **Documento de referência técnico** para a equipe de desenvolvimento.  
> Esta lógica e especificação de pesos são partilhadas por todos os 3 produtos principais: **Nome Social**, **Nome Bebê** e **Nome Empresa**.

---

## 1. Visão Geral

Cada nome candidato avaliado pelo motor passa por dois critérios combinados:

1.  **Score numérico (0–100)** — mede a fluidez vibracional global do nome candidato.
2.  **Tipo de Compatibilidade** — classifica a harmonia entre o número de Expressão do nome e o número de Destino da pessoa (calculado a partir da data de nascimento/fundação).

Ambos os critérios são calculados no backend em `src/backend/numerology/harmonization.ts` e `src/backend/numerology/score.ts`.

---

## 2. Faixas de Score Oficial

A paleta de cores e labels visuais do frontend baseia-se em 5 faixas estruturadas de score:

| Faixa | Classificação | Cor no UI | Tailwind Utility |
| :--- | :--- | :--- | :--- |
| **90–100** | ⭐ Excelente | Verde Esmeralda | `text-emerald-500` / `bg-emerald-500/5` |
| **70–89** | ✅ Bom | Verde Esmeralda | `text-emerald-500` / `bg-emerald-500/5` |
| **40–69** | 〜 Aceitável | Laranja/Âmbar | `text-amber-500` / `bg-amber-500/5` |
| **20–39** | ⚠ Não Recomendado | Vermelho Claro | `text-red-400` / `bg-red-500/5` |
| **0–19** | 🔴 Crítico | Vermelho Forte | `text-red-600` / `bg-red-950/10` |

---

## 3. Pesos de Score e Validação Cabalística

O score reflete a soma determinística de penalidades aplicadas a um teto de 100 pontos, respeitando rigorosamente a gravidade espiritual e material dos desvios segundo as maiores autoridades de **Numerologia Cabalística**:

*   **Bloqueios nos Triângulos (`-15` pontos por código único)**: Representa o bloqueio geométrico absoluto e estagnação da energia em uma das quatro pirâmides (Vida, Pessoal, Social ou Destino). É o padrão de maior atrito material e físico, impedindo o fluxo da jornada.
*   **Ocorrências Extras de Bloqueios (`-3` pontos)**: Desconto sutil para repetições do mesmo bloqueio além da primeira ocorrência em triângulos diferentes.
*   **Débitos Kármicos (`-12` pontos por débito)**: Dívidas estruturais e morais herdadas de vidas passadas. A severidade alta reflete os grandes desafios materiais/emocionais impostos por essas vibrações em trânsito.
*   **Compatibilidade de Expressão × Destino (`0`, `-5` ou `-15` pontos)**: Atrito direto entre a energia de manifestação cotidiana (Expressão) e a estrada maior da alma (Destino).
*   **Tendências Ocultas (`-2` pontos por tendência)**: Desequilíbrios comportamentais leves causados pelo acúmulo compulsivo de um mesmo número (≥ 4 ocorrências).
*   **Lições Kármicas (`-1` ponto por lição)**: Ausência de uma ferramenta energética primária no nome. Facilmente integrada e compensada sob a harmonização.

> 💡 **Nota sobre Débitos Fixos e Score Teto:** Débitos kármicos de nascimento (derivados do dia de nascimento e/ou Destino) são **imutáveis**. Nenhuma alteração de nome pode apagá-los. O motor de cálculo expressa isso subtraindo-os diretamente do teto de score possível da pessoa (`calcularScoreTeto`). Se uma pessoa possui 1 débito fixo, seu score teto máximo é **88**; se possui 2, é **76**.

---

## 4. Tipos de Compatibilidade Expressão × Destino

O motor de compatibilidade (`src/backend/numerology/harmonization.ts`) avalia a vibração resultante da redução com suporte a números mestres (**11** e **22**), classificando a compatibilidade em 3 estados principais:

| Estado (Código) | Label Exibido ao Usuário | Cor Visual | Desconto no Score | Critério Cabalístico Hebraico |
| :--- | :--- | :--- | :--- | :--- |
| **`favoravel`** | ✦ Vibração Favorável | 🟢 Verde (`sky-400`) | `0` pontos | **Ressonância Perfeita:** Expressão e Destino possuem vibração idêntica ou somam números de maestria (9, 11, 22). O nome flui com a missão. |
| **`neutro`** | ◎ Vibração Neutra | 🟡 Âmbar (`amber-400`) | `-5` pontos | **Afinidade Aceitável:** Diferença absoluta de 1 entre Expressão e Destino. Convivência tolerável, sem sinergia cósmica marcante. |
| **`desfavoravel`** | ⚠ Tensão Vibracional | 🔴 Vermelho (`red-400`) | `-15` pontos | **Tensão Crítica:** Relação desarmônica entre frequências. Atua como âncora e gera atrito no cotidiano. |

> ⚠️ **Copy Crítico:** É terminantemente proibido exibir o termo "incompatível" na interface pública voltada ao cliente. O label correto a apresentar é sempre **"Tensão Vibracional"**.

---

## 5. Fluxo Unificado: Formulários e Relatórios

O ecossistema do Nome Magnético garante unificação total entre as ferramentas e visualizações:

1.  **Formulário Padrão do Usuário Pago** (`/api/analyze.ts` -> `/app/resultado/[id]`): Processa candidatos do cliente e sugestões geradas por IA, escolhendo o Nome de Ouro (`melhorNome`).
2.  **Área do Analista** (`/pages/app/admin-analise.astro` -> `/api/admin/save-analysis.ts`): Dashboard exclusivo de admin, onde as consultas instantâneas usam a mesma mecânica determinística de cálculo e salvam o nome selecionado em `selectedNomeSocial`.
3.  **Coerência de Resultados (HTML × PDF)**: A extração do nome dinâmico exibido (`nomeExibido`) prioriza `selectedNomeSocial` (o nome social escolhido e salvo). Os componentes HTML (`NomeSocialResultado.astro`) e PDF (`NomeSocialPDF.tsx`) realizam todos os cálculos comparativos "Antes × Depois" em tempo de execução a partir dessa variável unificada, garantindo que os cards de bloqueios, débitos, lições e tendências combinem perfeitamente em todas as mídias.

---

## 6. Módulos de Referência do Motor

| Função / Componente | Arquivo |
| :--- | :--- |
| **Cálculo de Scores e Teto** | `src/backend/numerology/score.ts` |
| **Tabela de Harmonização Cabalística** | `src/backend/numerology/harmonization.ts` |
| **Cálculo dos 5 Números** | `src/backend/numerology/numbers.ts` |
| **Pirâmides e Bloqueios** | `src/backend/numerology/triangle.ts` |
| **Componente de Badge UI** | `src/frontend/components/app/CompatibilityBadge.tsx` |
| **Relatório Impresso PDF** | `src/frontend/components/pdf/NomeSocialPDF.tsx` |
| **Relatório Interativo HTML** | `src/frontend/components/app/resultado/NomeSocialResultado.astro` |

---

## 7. Regras de oferta de sugestões (Nome Social · motor v4 · DEV-301)

A nota **não muda**; estas regras definem o que pode ser oferecido ao usuário:

| Regra | Descrição |
| :--- | :--- |
| **R1** | Zero bloqueio. Na copy, a regra é descrita sobre o **Triângulo da Vida** (decisão de 24/11/2026). O motor confere os 4 triângulos, o que equivale a conferir só o Triângulo da Vida (DEV-352): toda sugestão sai livre nos 4. |
| **R2** | Nota mínima `max(70, nascimento + 1)`. Nascimento abaixo de 70 → sugestões a partir de 70; nascimento ≥ 70 → sempre acima, nunca igual. `NOME_SOCIAL_GANHO_MINIMO_PONTOS` só sobe o mínimo. |
| **R3** | O Nome de Ouro equilibra nota e perfil do cliente (curto, sem um sobrenome, só o primeiro nome), mantendo a ordem de prioridade do comparador, apenas entre as válidas. |
| **R3a** | A opção válida de maior nota sempre aparece entre as visíveis (`maiorNota`). |
| **R3b** | "Gerar mais" traz as próximas válidas de nota alta, sem repetir. |
| **R4** | Regra dura nunca é relaxada. Sem opção válida → estado vazio. |

Nomes do usuário que não passam em R1/R2 ficam em `comparacao` e não viram sugestão. O potencial (`calcularPotencialV3`) considera só variantes que passariam em R1/R2. Rollback: `NOME_SOCIAL_MOTOR_V4=false`. Código: `suggestion-birth-invariant.ts`, `products/nome-social.ts`, `score-config.ts`.

### 7.1 Perfil da entrevista (DEV-302)

Respostas de estilo ("como você quer ser percebido"), foco e subfoco viram números preferidos de Expressão, Motivação e Impressão (`src/backend/numerology/profile-affinity.ts`). A aderência só **desempata** entre sugestões que já passaram em R1/R2, dentro da mesma faixa de 5 pontos de nota (faixas alinhadas em 70, 85, 90...), depois das preferências explícitas de estilo e sobrenome. Não altera a nota, não cria candidatos e não esconde a sugestão de maior nota (R3a). O texto "por que este nome para você" cita só afinidades realmente atendidas.

## 8. Fonte da tabela de letras e acentos

A tabela de conversão de `src/backend/numerology/core.ts` (letras 1 a 8, X e Ç = 6, agudo +2, til +3, circunflexo +7, anel +7, grave x2, trema x2, apóstrofo +2 na letra anterior) coincide com a "Tabela de Números Cabalísticos" do Curso de Numerologia Cabalística (cursodenumerologiacabalistica.com). Conferido em 25/11/2026 contra `tabela-de-numeros-cabalisticos.pdf` (projeto vibraweb, `Docs Numerologia/`). Os PDFs do curso em `docs/PDF/` (fora do git) tratam de triângulos, arcanos, débitos, lições e tendências; não trazem a tabela de letras.

A página pública `/como-funciona-o-score` não nomeia o curso; decisão de citar fica com o responsável pelo conteúdo.

## Nota exibida nas telas salvas (DEV-421, 07/12/2026)

O dashboard (`/app`, bloco em destaque) e "Minhas análises" mostram a nota v3 **de hoje** para o nome exibido, calculada por `notaV3Atual` (`src/backend/numerology/score-atual.ts`). A coluna `analyses.score_v3` foi gravada no dia da análise e pode ter vindo de um motor anterior. Era por isso que o dashboard mostrava 66 e o chat 64 para o mesmo nome.

- A nota salva só entra como reserva, quando falta nome ou data ou o cálculo falha.
- O bebê fica de fora: a nota dele usa a data do bebê e segue o caminho próprio.
- Com `SCORE_VERSION=v1` nada muda.
- Os PDFs ainda usam a nota gravada (fica para depois do DEV-346).

O "Seu contexto" de "Minhas análises" mostra o texto de cada chave de uso (`ondeAssinaLabel` em `questionnaire-context-chips.ts`). O radar continua lendo as chaves cruas.
