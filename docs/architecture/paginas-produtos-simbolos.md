# Páginas, símbolos e dashboards dos produtos — Nome Magnético

> Resumo operacional para agente no repositório (19/12/2026). **Fonte vigente: Notion.** Em conflito, vale o Notion.
> - Arquitetura + handoff para o Cleiton: https://app.notion.com/p/43ae245f84b581c38a59d531c422188c
> - Copy e blueprint detalhado seção por seção (Parte 2A) e copy potente por seção com conceitos de hero da Home (Parte 2B): https://app.notion.com/p/43ae245f84b5817fb46eea74ecc3913c
> - Design system mesclado, tokens e símbolos (seção 6A): https://app.notion.com/p/423e245f84b581df9664c5f2ae1d0759
>
> **APROVADO por Guilherme em 19/12/2026:** copy da Parte 2B do Notion, conceito recomendado do hero da Home ("o nome vira número, o número vira caminho"), desenhos dos símbolos por produto, cor do Pro petróleo `#2A9D8F` e rotas/estrutura de páginas. Pendente só: metodologia da Cláudia (Mapa R$ 147 e Pro R$ 119/mês, fundador R$ 97/mês, fechados em 20/12/2026; Meu Ciclo R$ 24,90/mês hipótese do piloto só mensal, anual só na produção R$ 249/ano "2 meses grátis").
>
> Estado: plano detalhado para implementação. Mapa Magnético, Meu Ciclo e Nome Magnético Pro ainda não estão implementados neste código; não descrever como disponíveis. Preços só os registrados: Harmonização R$ 98; Meu Ciclo R$ 24,90/mês é hipótese interna do piloto (piloto só mensal; anual só na produção R$ 249/ano, equiv. R$ 20,75/mês, "2 meses grátis": paga 10, usa 12); Mapa R$ 147 avulso com acesso permanente ao PDF/biblioteca, sem renovação (combo com Harmonização R$ 197 só proposta); Pro plano único R$ 119/mês cheio, fundador R$ 97/mês travado enquanto mantiver, clientes ilimitados, white-label completo (logo/capa/cores/textos), harmonização + mapa; créditos 20/mês em proposta (mapa 2, harmonização 1, extra avulso com valor a definir), anual "2 meses grátis" (paga 10, usa 12) R$ 1.190/ano (equiv. R$ 99,17/mês), fundador R$ 970/ano (equiv. R$ 80,83/mês), teste 7 dias com cartão e limite/marca d'água, MCP adicional futuro fora do base. Metodologia é da Cláudia; item marcado **[decisão]** no Notion não se inventa.

## Estrutura fechada de páginas e rotas

| Página | Rota | Papel |
|---|---|---|
| Home | `/` | Resumo do objetivo e dos produtos; uma seção por produto + análise gratuita como porta de entrada |
| Harmonização Magnética | `/harmonizacao#meu-nome-atual` · `#nome-artistico` · `#nome-do-bebe` | **Página única** dos três caminhos, com âncoras; sem páginas separadas por caminho |
| Mapa Magnético | `/mapa-magnetico` | Landing própria, lista de espera |
| Meu Ciclo | `/meu-ciclo` | Landing própria, piloto/lista |
| Nome Magnético Pro | `/pro` | Landing B2B própria |
| Análise gratuita | `/analise-gratuita` | Diagnóstico/porta de entrada |
| Blog | `/blog` | Conteúdo e ponte para a análise gratuita |
| Entrar | `/entrar` | Login e regra de ambientes (arquitetura no Notion) |

Menu: Início · Produtos ▾ (Harmonização, Mapa, Meu Ciclo, Pro) · Blog · Entrar + botão Análise gratuita. Redirects sugeridos das páginas antigas de nome social/artístico/bebê para as âncoras da Harmonização. "Nome Social" não volta como rótulo público.

**Regra da Home:** página da marca-mãe — base dourado sobre escuro, sem muitos elementos de cores diferenciadas. Cor de produto só contida dentro da seção/card dele (símbolo, selo, detalhe, botão). Cor forte de cada produto mora na landing dele.

## Símbolos por produto (resumo; desenho técnico no design system 6A)

SVG de formas simples, funciona em 20–24px (dock/selo), card e hero. Assinatura da família desde 20/12/2026: **círculos vazados** (anel dourado de borda fina, centro oco, recorte côncavo na linha, respiro ao redor); nome em Cinzel Bold na cor do produto, ao lado (padrão) ou abaixo (espaços estreitos/verticais). Símbolo não substitui o logo oficial N+M. Animação sutil com estado parado para `prefers-reduced-motion`/mobile/PDF.

- **Mapa Magnético:** onda em degradê contínuo (dourado → coral → magenta → roxo → turquesa) com **3 círculos vazados** dourados (começo, meio, final). Final aprovado em 20/12/2026.
- **Meu Ciclo:** anel roxo `#A78BFA` engrossando até seta triangular, um único círculo vazado dourado maior no começo da linha, com recorte côncavo na ponta inicial. Forma nova aprovada em 20/12/2026, substitui a versão de 3 círculos.
- **Harmonização Magnética:** assinatura dourada `#D4AF37` de traço levemente mais grosso, círculo vazado no fim seguindo a direção do traçado. Final aprovado em 20/12/2026.
- **Nome Magnético Pro:** bússola petróleo `#2A9D8F` com traços curtos tipo relógio (leste/sul/oeste) e círculo vazado dourado maior no Norte. Final aprovado em 20/12/2026.
- **Análise gratuita:** agora tem logo (decisão de Guilherme, 20/12/2026) — onda de um pico só em "A" arredondado sem traço no meio, ponta inicial reta e vazia (pessoa perdida), círculo vazado dourado no final do traço seguindo a direção da linha (ponto de chegada). **Coral `#FF7A66`** é a cor padrão de destaque da Análise da Essência, inclusive na página dela (rota atual `/analise-gratuita`, renomeação de rota é decisão de implementação).

**Regra de aplicação (19/12/2026, atualizada em 20/12/2026):** cada um dos cinco produtos (incluindo a Análise gratuita) é identificado pelo seu logo onde aparece — página, card, dock, post e peça. Nome ao lado é o padrão; nome abaixo para espaços estreitos/verticais; só símbolo em dock/avatar/ícones. Cor do produto sobre fundo escuro; dourado monocromático na Home e uso neutro; preto (`#111111`) sobre fundo claro; branco (`#FFFFFF`) e cinza (`#8A8A8A`) só onde a aplicação pedir. O logo geral do Nome Magnético continua sendo o oficial da marca e não é substituído pelos símbolos. SVGs finais (símbolo cor/dourado/preto/branco/cinza, nome ao lado e abaixo cor/preto/branco/cinza + logo oficial completo recolorido) em `docs/assets/logos-produtos/`; pacote PNG completo fora do repo; regra completa no `DESIGN.md` seção 8 e desenho técnico na seção 6A do design system no Notion.

## Blueprint resumido (detalhe na Parte 2A do Notion)

- **Home:** hero da marca (palavra-chave acende, linha dourada, símbolos em sequência contida) → dor → jornada em 4 verbos → seção Harmonização → seção Mapa → seção Meu Ciclo → análise gratuita → metodologia/confiança → blog → faixa discreta do Pro → FAQ curta → CTA final.
- **Mapa:** hero com onda desenhando a linha do tempo e nós acendendo → dor → o que é → capítulos do PDF de cerca de 30 páginas sobre a onda (essência/identidade, nome e assinatura, personalidade e propósito, cármicos, ciclos de vida, desafios, momentos decisivos, previsões de 12 meses, dias favoráveis, harmonia conjugal, Triângulo da Vida, fechamento prático) → prévia do PDF de exemplo → como funciona → para quem é/não é → metodologia → fronteira → lista de espera (R$ 147 avulso com acesso permanente ao PDF/biblioteca, sem renovação (combo com Harmonização R$ 197 só proposta)) → FAQ → CTA final. Capítulos/cor × área aguardam Cláudia.
- **Meu Ciclo:** hero com anel girando devagar e card do mês → dor → o que é → ano/mês/dia + calendário de dias favoráveis → um mês na prática (exemplo) → como funciona → para quem é/não é → seu nome neste ciclo → metodologia/limites → fronteira → piloto/lista sem preço público → FAQ → CTA final.
- **Pro:** hero B2B com painel de clientes ganhando vida → para quem é/não é → recursos (cálculo em tempo real, mapa/harmonização para clientes, white-label logo/capa/cores, textos personalizáveis, apoio tático, comparar bebê) → como funciona → personalização → metodologia/responsabilidade → lista de espera (plano único R$ 119/mês cheio, fundador R$ 97/mês travado enquanto mantiver, clientes ilimitados, white-label completo (logo/capa/cores/textos), harmonização + mapa; créditos 20/mês em proposta (mapa 2, harmonização 1, extra avulso com valor a definir), anual "2 meses grátis" (paga 10, usa 12) R$ 1.190/ano (equiv. R$ 99,17/mês), fundador R$ 970/ano (equiv. R$ 80,83/mês), teste 7 dias com cartão e limite/marca d'água, MCP adicional futuro fora do base) → FAQ B2B → CTA final. MCP é adicional futuro fora do base, não anunciar como existente.
- **Harmonização (página única):** hero com chat sem barra de digitar e assinatura se escrevendo → dor → escolha do caminho por âncoras → como funciona → seção de cada caminho → o que recebe → metodologia → fronteira → preço R$ 98 → FAQ → CTA final.
- **Análise gratuita:** hero do primeiro ponto → o que descobre → o que não faz → como funciona → recomendação de caminho → gratuidade/privacidade → FAQ → CTA final. Limite do diagnóstico aguarda Cláudia.

## Dashboards e cards (resumo)

- **Meu Ciclo por dentro:** cabeçalho com nome acompanhado → Hoje → Este mês → calendário de dias favoráveis com o porquê ao tocar → Seu ano pessoal → Seu nome neste ciclo/Tensão Vibracional com CTA contextual → histórico/reflexão → conta/assinatura. Estados: descoberta sem tela de erro, prévia gratuita só no limite aprovado, assinante completo, vencido com histórico preservado.
- **Pro por dentro:** visão geral → clientes → gerar mapa → gerar harmonização → biblioteca de PDFs → minha marca (logo/capa/cores com prévia) → textos personalizáveis no limite aprovado → conta/plano separados do ambiente pessoal.
- **Cards de representação** de Meu Ciclo e Pro: conteúdo, símbolo, cor contida, estado e CTA especificados na Parte 2A; Pro na Home só como faixa discreta.

## Reaproveitamento do VibraWeb

Inventário de 19/12/2026 no repo `gmalickovski/vibraweb`: landing com hero/mockup, 4 blocos do mapa, recursos, planos, FAQ, contato, divisores e espinha de onda. Reaproveitar estrutura, 4 blocos como espinha dos capítulos, recursos do Pro, espinha/divisor de onda, mockup que acompanha a rolagem, orbe de números como ideia do anel e perguntas do FAQ — traduzido para a base dourado/escuro. Não reaproveitar preços/teste da landing antiga, texto provisório do hero, paleta/fontes do VibraWeb nem motor divergente sem unificação/QA.

## Handoff de implementação

Ordem de leitura, regras de execução, agrupamento sugerido em issues no Linear (fundação visual → Home → Harmonização página única → landing Mapa → landing Meu Ciclo → dashboard Meu Ciclo → landing Pro → área profissional → análise gratuita → QA transversal), dependências e critérios de aceite: seção "Handoff para o Cleiton" da página de arquitetura no Notion. Quem cria as issues é o Cleiton a partir da leitura; este documento não é fila de implementação.

## Análise da Essência — novo nome e reestruturação (20/12/2026)

O produto antes chamado Análise Gratuita passa a se chamar **Análise da Essência**, primeiro passo da jornada ligada. Coral `#FF7A66` é a cor de destaque da página; tag **"gratuita" em pílula dourada** ao lado do nome na página; CTAs mantêm **"Análise gratuita"**.

Proposta de reestruturação (ideia/plano no Notion, sem Linear ainda): porta de entrada que mostra trechos dos outros produtos — três números resumidos apontando para a Harmonização, trecho do Mapa com restante bloqueado, Dia Pessoal/Dias Favoráveis apontando para o Meu Ciclo, diagnóstico final com próximo passo e CTA — sem entregar demais de graça.
