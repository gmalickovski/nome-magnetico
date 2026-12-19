# Skills externas adotadas — Nome Magnético

Registro de origem das skills vendorizadas em `.agents/skills/` e `.claude/skills/` (cópias iguais nas duas pastas). Avaliação e adoção em 19/12/2026, a pedido de Guilherme. Nenhum instalador de terceiro foi executado: arquivos lidos na fonte, copiados e adaptados com um bloco "Adaptação Nome Magnético" no topo de cada `SKILL.md`. O mapa de uso por etapa vive na skill `studio-mlk-nome-magnetico-inicializacao` (seção 7). Apanhado também no Notion, biblioteca Skills da Studio MLK: "Skills externas adotadas · Nome Magnético".

Precedência em conflito: decisão do Guilherme > metodologia da Cláudia > arquitetura e design system do Nome Magnético > workflow Notion/Linear/slate/sandbox > skill externa.

## Adotadas e vendorizadas

| Skill | Origem | Versão copiada | Licença | Adaptações locais |
|---|---|---|---|---|
| `hallmark` | Nutlope/hallmark (Together AI) | commit `04977e1` (11/11/2026), skill v2.0.0 | MIT (LICENSE na pasta) | Sem fotos de tema (.jpg), sem instalador/hook/imagegen/capture/picture/photos.json/testes; ficam referências, temas em texto e scripts `sloplint`, `sloplint-render` e `theme`. Uso subordinado ao design system da marca; tema é só inspiração |
| `ponytail`, `ponytail-review`, `ponytail-audit`, `ponytail-debt` | DietrichGebert/ponytail | commit `c018488` (14/12/2026) | MIT | Só os arquivos Markdown das skills; sem hooks, band, statusline nem modo persistente automático. Fora: `ponytail-task-to-pr` (duplica slate/Linear), `ponytail-gain`, `ponytail-help` |
| `grilling`, `grill-with-docs`, `domain-modeling`, `to-spec`, `to-tickets`, `prototype`, `tdd`, `diagnosing-bugs`, `codebase-design`, `improve-codebase-architecture`, `code-review`, `research`, `handoff`, `writing-for-agents` | mattpocock/skills | commit `6634aff` (19/12/2026) | MIT | Subconjunto de 14 das 39; spec/plano no Notion e Linear só na implementação, sem glossário/CONTEXT concorrente. Fora: ask-matt, triage, implement, implement-spec, wayfinder (só referência p/ trabalho gigante), retro, wizard, setup-matt-pocock-skills (a inicialização local faz esse papel), grill-me, teach, to-questionnaire, wait-what, pr, misc, in-progress e deprecated |
| `security-audit` | cloudflare/security-audit-skill | commit `ff8913c` (17/12/2026), versão refeita de 09/12/2026 | MIT | Sem arquivos de teste. Uso sob demanda com aprovação de custo; relatório/baseline privados fora do repo; não altera código. Scripts Node 18+ só rodam quando a skill é chamada |

## Só referência / sob demanda (não vendorizada)

- **Impeccable** (pbakaus/impeccable, Apache-2.0): vocabulário de comandos de design (critique, audit, polish, harden, adapt) e detector de "AI slop". Não vendorizada porque o instalador grava hook que roda fora da aprovação do modelo, a skill baixa um binário de engine, tem telemetria/catálogo remoto e cria `PRODUCT.md`/`DESIGN.md` concorrentes com os nossos. Se Guilherme aprovar usar: instalar na hora, telemetria desligada (`IMPECCABLE_OFFLINE=1` ou config), sem rodar `init`/`document` sobre o contexto existente e com o design system mesclado mandando. A Hallmark cobre a direção visual no dia a dia.

## Como atualizar

Atualização é tarefa própria, nunca no meio de uma implementação: baixar a origem, comparar com a cópia, reaplicar o bloco de adaptação e as remoções registradas acima, atualizar commit/data nesta tabela e espelhar `.agents` = `.claude`. Se a origem passar a exigir chave, conta paga, hook ou script novo, parar e pedir decisão de Guilherme antes de trazer.
