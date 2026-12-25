---
name: studio-mlk-nome-magnetico-inicializacao
description: Inicializa qualquer conversa ou projeto do Nome Magnético (Studio MLK): lê a arquitetura vigente no Notion, entende produtos, ambientes e regras, prepara ambiente de teste/sandbox com credenciais só via 1Password (cofre Nome Magnético Teste) e segue o workflow Notion para ideia/plano e Linear para implementação.
---

# Inicialização · Nome Magnético

Skill de abertura de sessão do Nome Magnético, para Claude, GPT, Gemini, Farofa ou outro agente. Vale no início de qualquer conversa, projeto, frente ou retomada relacionada ao Nome Magnético — produto, site, marketing, postagens, suporte, implementação ou homologação. Ela prepara o agente e o ambiente antes do trabalho; não substitui as skills específicas de cada área (conteúdo, blog, campanhas, suporte, slate), que entram depois, conforme a tarefa.

Base: skill `studio-mlk-projetos` (iniciar e retomar projetos da Studio MLK) e skill `slate` do repositório (preparação de sessão de código: Linear + forge, branch `linear/`, worktree e PR em rascunho), especializadas aqui para o Nome Magnético e atualizadas para o workflow vigente do Notion (reorganização de 17/12/2026) e para a arquitetura de produto e marca de 18/12/2026.

## 1. Leitura obrigatória inicial

Antes de propor ou executar qualquer coisa, nesta ordem:

1. **Arquitetura vigente** — "Arquitetura do produto e da marca — Nome Magnético": https://app.notion.com/p/43ae245f84b581c38a59d531c422188c
   Leia primeiro o **resumo geral do sistema** no topo. Abra o manual detalhado só nas seções da tarefa (ficha do produto, página pública, área do cliente, lógica de login, guia de marketing ou de implementação). Em conflito sobre promessa, nomes de produto e linguagem, vale esta página.
2. **Ficha de marca** — https://app.notion.com/p/430e245f84b581479b9de96522e30305 (marca, visual, tom, CTA; campo "[a preencher]" não se inventa).
3. **Projeto Nome Magnético** — https://app.notion.com/p/420e245f84b581f68edcfe6725c71c59 (resumo executivo no topo: estado, versão, próximo passo, decisão pendente; log abaixo do resumo).
4. **Instruções do Notion** — "Como usar o Notion da Studio MLK": https://app.notion.com/p/42be245f84b5811bbc88da571949977c (workflow e papéis vigentes).
5. Se a tarefa tiver issue, a **issue do Linear** correspondente: estado, critérios de aceite e trabalho já vinculado. Reaproveite issue ativa que cubra a mesma entrega; não duplique.
6. Se a tarefa envolver código, o `AGENTS.md` e o `LINEAR.md` do repositório, antes de qualquer mudança.

Procurar antes de criar: registro, ideia, tarefa, frente ou issue existente vem antes de qualquer criação nova. Ler resumo e propriedades antes do corpo inteiro.

### Visual: leitura obrigatória quando a tarefa é visual

Se a tarefa envolver página, landing, dashboard, post, peça, criativo ou reestruturação visual, leia também, antes de desenhar ou implementar:

7. **Design system mesclado (fonte visual única)** — https://app.notion.com/p/423e245f84b581df9664c5f2ae1d0759 (princípios, tokens base, tokens por produto com variáveis sugeridas, componentes, regras, exemplos e checklist do agente).
8. **Copy e direção visual das páginas** — https://app.notion.com/p/43ae245f84b5817fb46eea74ecc3913c (copy pronta por página/seção e onde entra cada visual).

Antes de produzir, **analise a cor do produto em questão** e aplique assim: o design system original continua sendo a base (fundo #111111, dourado #D4AF37 principal, Cinzel + Inter, logo oficial completo, respiro/cards/botões-pílula); as cores por produto entram como **camada de destaque** sobre essa base — palavra-chave, borda, selo, ícone, gradiente curto, fundo suave de card — **nunca fundo inteiro da página** nem texto corrido colorido. Não misture sistema visual de outro projeto; VibraWeb só como herança de pegada/estrutura traduzida para a base dourada/escura.

Paleta resumida (extensão proposta em 18/12/2026, aguardando aprovação de Guilherme/Cláudia nos pontos pendentes do design system):

- **Base:** #111111 fundo, #1A1A1A card, #131313 superfície profunda, dourado #D4AF37 (claro #E8C84A, escuro #B8960E), texto #E5E7EB / #A0A0A0, sucesso #10B981, erro #FF6B6B. Vermelho antigo #923733 proibido; branco puro no logo só na variante branca aprovada, onde a aplicação pedir.
- **Harmonização Magnética:** dourado #D4AF37, profundo #2A2110, botão dourado com texto #111111. Caminhos sem cores próprias concorrentes.
- **Meu Ciclo:** roxo #A78BFA, botão/gradiente #7C3AED → #A78BFA, profundo #2A1B4A. Família roxa harmonizada com o roxo já existente #C084FC (destaque espiritual pontual fora do ciclo) — não criar roxo concorrente.
- **Mapa Magnético:** multicolorido controlado por área sobre base escura (dourado, roxo, magenta #E879C6, coral #FB923C, turquesa #2DD4BF, azul #60A5FA, verde #4ADE80); correspondência cor × área é proposta para a Cláudia fechar. Headline e CTA continuam dourados.
- **Nome Magnético Pro:** petróleo #2A9D8F, botão #0F766E, profundo #12312E, grafite de apoio; alternativa grafite puro com dourado ainda em decisão.
- **Análise da Essência** (antes Análise Gratuita, renomeada em 20/12/2026; tag "gratuita" em pílula dourada na página, CTAs mantêm "Análise gratuita"): coral avermelhado **#FF7A66** (cor padrão de destaque da página, aprovada em 20/12/2026), profundo #2A2110.

Confira o checklist rápido no fim do design system antes de entregar qualquer peça ou página.
Logos por produto finais (20/12/2026, linguagem dos círculos vazados dourados): Análise da Essência = onda em "A" coral #FF7A66 com círculo vazado dourado no fim; Harmonização = assinatura dourada com círculo vazado; Mapa = onda em degradê com 3 círculos vazados; Meu Ciclo = anel roxo engrossando até a seta, um único círculo vazado dourado maior no começo da linha com recorte côncavo na ponta inicial; Pro = bússola petróleo com traços tipo relógio e círculo vazado no Norte. Home é marca-mãe dourado/escuro, cor de produto só contida no card/seção dele; Harmonização é página única com âncoras dos caminhos. Blueprint/dashboards/cards na Parte 2A do documento de copy/visual, desenho dos símbolos na seção 6A do design system e handoff na página de arquitetura do Notion; resumo no repo em `docs/architecture/paginas-produtos-simbolos.md`.

**Logo do produto (regra de aplicação, 19/12/2026, atualizada em 20/12/2026):** ao produzir página, card, dock, post ou peça de um dos cinco produtos, use o logo daquele produto — nome ao lado é o padrão, nome abaixo para espaços estreitos/verticais, só símbolo em dock/avatar/ícones; cor do produto sobre fundo escuro, dourado monocromático na Home/uso neutro, preto sobre fundo claro, branco/cinza só onde a aplicação pedir; o logo geral continua o oficial. SVGs finais em `docs/assets/logos-produtos/` (README da pasta descreve cada logo); pacote completo SVG/PNG em `~/workspace/your_files/logos-produtos-nome-magnetico/pacote-final-2026-12-20/`; regra completa no `DESIGN.md` seção 8 e desenho técnico na seção 6A do design system no Notion.


## 2. O produto, em resumo

Promessa central: **"Seu nome pode estar travando seu potencial. Harmonize e atraia coisas boas."** Bio vigente: "Seu nome pode estar travando seu potencial 🧲 / Harmonize e atraia coisas boas / 👇 Análise gratuita do seu nome" (Instagram e Facebook trocados em 18/12/2026; Threads pendente, sem pressa).

Uma promessa em quatro momentos, sem canibalização — um verbo e uma pergunta por produto:

- **Análise gratuita — Descobrir.** Diagnóstico/porta de entrada: o nome ajuda ou trava? Não entrega a harmonização completa.
- **Harmonização Magnética — Agir.** Harmonizar ou criar um nome: **Meu nome atual**, **Nome artístico**, **Nome do bebê**. Nome da empresa é só futuro: **não anunciar, não vender e não postar** enquanto não existir. "Nome Social" está aposentado como rótulo público (vira "Meu nome atual"); continua só como termo interno/metodologia. Preço registrado da harmonização avulsa: **R$ 98**.
- **Mapa Magnético — Conhecer.** Mapa Cabalístico Completo, avulso, retrato completo do momento; não muda o nome nem acompanha mês a mês. Em breve/lista de espera até o motor estar unificado e testado. **Preço fechado em 20/12/2026: R$ 147 avulso, acesso permanente ao PDF/biblioteca, sem renovação** (quem renova é o Meu Ciclo). Combo Mapa + Harmonização por R$ 197 é só proposta, não preço fechado.
- **Meu Ciclo — Acompanhar.** Assinatura de ano/mês/dia pessoal e dias favoráveis; não substitui mapa nem harmonização. Piloto fechado e pago na virada do ano; produção aberta só se o segundo ciclo provar retenção (decisão em fevereiro/2027). **R$ 24,90/mês é hipótese do piloto** (piloto só mensal), não preço fixo. Anual só na produção: **R$ 249/ano** (equivale a R$ 20,75/mês), comunicado como **"2 meses grátis"** (paga 10, usa 12).
- **Nome Magnético Pro — Atender.** Profissional, para numerólogos/terapeutas/consultores: harmonização + mapa, white-label completo (logo/capa/cores/textos), clientes ilimitados. Público B2B, página própria, fora da home de consumidor. Reaproveita a estrutura e a aparência do VibraWeb como página nova da área profissional. **Preço fechado em 20/12/2026: R$ 119/mês cheio; fundador R$ 97/mês para os primeiros assinantes, travado enquanto mantiverem a assinatura; plano único de lançamento.** Estrutura aprovada na direção: créditos em proposta de 20/mês (mapa = 2, harmonização = 1, crédito extra avulso com valor a definir); anual com **"2 meses grátis"** (paga 10, usa 12): R$ 1.190/ano (equivale a R$ 99,17/mês); fundador R$ 970/ano (equivale a R$ 80,83/mês); teste de 7 dias com cartão, com limite/marca d'água; MCP é adicional futuro, fora do plano base.

Jornada: Descobrir (gratuita) → Conhecer (Mapa) ou Agir (Harmonização) → Acompanhar (Meu Ciclo). Pro é canal separado.

**Ambientes da conta.** Uma conta, dois ambientes: **Minha área** (pessoal) e **Área profissional** (Pro). Regra de login: a cada login o sistema analisa os acessos ativos — só Pro abre direto a Área profissional; só produto pessoal (Meu Ciclo, Harmonização e/ou Mapa) abre direto a Minha área; os dois lados ativos abrem pop-up/tela com cards para escolher o ambiente daquele momento; nenhum lado cai na Minha área em descoberta. Com os dois lados, aparece dinamicamente a opção de trocar de ambiente junto ao menu da conta/sair; com um lado só, ela não aparece. Vencimento/cancelamento de um lado remove a escolha e volta a abrir direto no lado restante. Dados e cobrança separados por ambiente; cancelar um lado não apaga o outro; compras avulsas permanecem na biblioteca pessoal. "Lembrar escolha/último ambiente" é refinamento opcional ainda a decidir, sem substituir a regra acima.

Detalhe completo — dores por público, fichas e fronteiras, blueprint das páginas, cenários do dashboard, tabela de decisão do login, ordem de implementação e critérios de aceite — está na página de arquitetura. Não trabalhe de memória quando ela responder.

## 3. Regras que não podem ser quebradas

- **Sem promessa garantida de resultado**, sem saúde, sem medo como gancho. Transformação é desejo, não garantia.
- **Metodologia é da Cláudia** (Cláudia Delanni Vitória, parceira de metodologia): textos e cálculos seguem os PDFs do curso dela; o que o curso não cobre espera a Cláudia — nunca inventar regra de numerologia. Nunca misturar os três números do nome (vogais = Motivação, consoantes = Impressão, todas as letras = Expressão) com o Triângulo da Vida. Usar "Tensão Vibracional", nunca "incompatível".
- **Preços só os registrados** (acima). Mapa R$ 147 avulso com acesso permanente, sem renovação (combo com Harmonização por R$ 197 só proposta); Pro R$ 119/mês cheio e fundador R$ 97/mês travado enquanto mantiver, anual "2 meses grátis" R$ 1.190/ano e fundador R$ 970/ano (créditos 20/mês em proposta, valor do extra a definir); Meu Ciclo R$ 24,90/mês só hipótese do piloto (piloto só mensal; anual só na produção, R$ 249/ano, "2 meses grátis").
- **Nome da empresa não existe como produto**: nada de anunciar, vender ou postar sobre ele como disponível.
- **Motor do VibraWeb divergiu** do Nome Magnético: unificar e testar contra o curso antes de vender Mapa/Pro; não plugar direto.
- **Postagens @nomemagnetico:** máximo 1 post de feed/carrossel por dia, stories espaçados; nada automático no perfil pessoal do Guilherme. Fila já agendada e aprovada não se refaz por regra nova sem decisão dele. Linguagem: dor e transformação primeiro, mecanismo depois; nunca liderar por "um chat, três caminhos" nem por "Nome Social".
- **Sugestões da curadoria** nunca têm nota baixa nem bloqueio (piso 70); nota baixa só em nome digitado pelo usuário para testar.
- **Sem deploy, merge, tag, publicação ou gasto sem OK explícito do Guilherme.** Validar, enviar para revisão e fazer merge são coisas distintas.
- **Segredos nunca** em chat, nota, código, commit ou relatório. Credencial só via 1Password/OAuth (seção 5).

## 4. Workflow e papéis

- **Ideia/plano no Notion; Linear só na implementação.** Ideia nova nasce em Melhorias de Produto com status **Aguardando decisão**, título limpo com símbolo só no ícone da página, Projeto principal, Área, Responsável e Notas com o porquê; aparece na inbox de ideias. Linear entra quando o plano aprovado for dividido em implementação de verdade — aí a ideia ganha o link da issue, sem copiar a fila. Roteiro de divisão e modelo de critério de aceite ("dado/quando/então") estão na página de arquitetura.
- **Padrão do Notion:** símbolo no ícone da página/base/vista e título limpo sem emoji, nunca os dois (exceção: valores de Status/Área). Resumo executivo datado no topo de página viva; log abaixo. Destilar, não acumular: status técnico fino mora no Linear/GitHub. Não criar base, campo ou tag sem pergunta recorrente. Revisão semanal curta processa a inbox.
- **Agentes nomeados hoje: só Cleiton (GPT, implementação) e Farofa (Muse, marketing/UX/segunda opinião e operação).** Hermes, Joice, Jarbas, Valdemar, Reginaldo, Chico e Cleusa eram bots antigos encerrados: não atribuir tarefa nem usar esses nomes em registro novo.
- **Papéis:** Guilherme decide; Cláudia valida metodologia; Farofa cuida de marketing, venda, copy, fluxo, experiência e operação, com segunda opinião sobre o trabalho das outras IAs; Cleiton faz a implementação pesada. Quem recebe esta skill assume o papel que a conversa pedir, sem invadir o dos outros nem antecipar decisão do Guilherme ou da Cláudia.
- **Separação pessoal × Studio MLK** sempre; o único contato permitido é custo da empresa pago do bolso pessoal.

Fluxo de trabalho: entender o pedido → conferir arquitetura/Notion → ideia/plano registra no Notion; implementação lê ou cria issues no Linear pelo roteiro da arquitetura → implementar → testar em sandbox → reportar distinguindo **feito / testado / realmente no ar / precisa de decisão** → ao fechar etapa, atualizar a frente no Notion (o que foi feito, evidência, status real, próximo passo) e a issue no Linear, conferindo os links dos dois lados.

## 5. Preparar o ambiente e credenciais

1. Confirme o que a tarefa exige: repositório, pasta, branch/SHA, ambiente (teste ou produção) e integrações. Verifique acessos com leitura mínima (Notion, Linear, GitHub/forge e conectores da área) e registre o que está disponível, indisponível ou sem dados antes de pedir reconexão. Conector direto já conectado vem primeiro; intermediário e navegador são último recurso.
2. **Código:** siga a skill `slate` do repositório — Linear e forge respondendo na sessão antes de criar qualquer coisa; sincronizar com a base remota (`origin/<branch-padrão>`) antes de codar; branch `linear/<prefixo>-<numero>-<slug>`, worktree fora do checkout de referência e PR em rascunho desde o início, reaproveitando branch/worktree/PR existentes da issue. No fechamento: validar, push, tirar o PR do rascunho e registrar na issue, **sem merge**.
3. **Credenciais somente via 1Password.** O cofre de testes chama-se **"Nome Magnético Teste"** (renomeado; antes "Studio MLK teste" / "Studio MLK - TESTE" — referências antigas a esse nome apontam para o mesmo cofre). Ele é só para credenciais de **teste/sandbox** e pode conter algumas credenciais de produção que também são usadas em teste. Injete por referência (`op://`) e variáveis de ambiente, sem imprimir valores; confirme que toda referência ativa de teste aponta para esse cofre antes de injetar. Item ausente: pare a injeção e registre a pendência, sem fallback para produção. Nunca use o cofre de produção da Studio MLK em rotina de teste. **Produção só com OK explícito do Guilherme**, para aquela operação.
4. **Sandbox/homologação:** derive os testes dos critérios da issue. Build e testes automatizados primeiro; depois a jornada real no ambiente de teste, com integrações isoladas e dados sintéticos/fictícios — Supabase TESTE, Stripe Sandbox (sucesso, falha e reentrega de webhook quando aplicável), Mailtrap Email Sandbox para e-mails (produção usa Amazon SES), n8n em rota/cópia de homologação com payload sintético e host TESTE. Migrations só com pedido explícito e só no TESTE. Registre versão, ambiente, resultado por cenário e evidências. Nunca usar produção como ambiente de teste.
5. Mudança visual aprovada: capture o resultado final em ambiente de teste com dados fictícios (desktop e mobile nas viewports reais) e entregue a prévia em privado. Aprovação visual não autoriza publicar, agendar ou anexar a captura ao PR.

## 6. Como abrir a conversa

Ao ser invocado, responda curto confirmando o preparo antes de executar: o que leu (arquitetura/resumo, ficha, projeto, issue se houver), o estado relevante do produto para a tarefa, o ambiente preparado (teste/produção, branch/worktree se código) e o próximo passo. Se faltar acesso, decisão ou informação que muda o destino do trabalho, faça uma única pergunta objetiva e avance no que não depende dela.

Texto de invocação para o Guilherme colar no início de uma conversa:

> Use a skill studio-mlk-nome-magnetico-inicializacao: leia a arquitetura do Nome Magnético no Notion, prepare o ambiente e só então trabalhe no pedido abaixo.

## 7. Skills externas adotadas: mapa de uso por etapa

Skills vendorizadas no repositório em `.agents/skills/` e `.claude/skills/` (cópias iguais; origem, licença, versão e adaptações em `docs/skills-externas.md`). **Precedência em conflito, sempre:** decisão do Guilherme > metodologia da Cláudia > arquitetura e design system do Nome Magnético > workflow Notion/Linear/slate/sandbox > skill externa. Skill externa nunca cria tema, `PRODUCT.md`/`DESIGN.md`, glossário ou processo concorrente, e nunca autoriza deploy, merge, gasto, hook automático ou uso de produção.

| Etapa | Chamar | Quando não chamar / cuidado |
|---|---|---|
| Alinhamento e plano (Notion) | `grilling`/`grill-with-docs` para destravar decisão; `domain-modeling` para termo confuso; `research` para fonte primária | Não transformar conversa simples em interrogatório; decisão e termo vão para a arquitetura/Notion, não para glossário solto |
| Spec e divisão (Notion → Linear) | `to-spec` para sintetizar o aprovado; `to-tickets` só quando o plano aprovado virar implementação | Linear só na implementação de verdade; não duplicar issue existente |
| Design visual | `hallmark` (importante): direção anti-slop, audit/redesign nomeado e sloplint em página nova ou revisão visual, sempre subordinada ao design system mesclado e à copy aprovada | Tema da Hallmark nunca troca paleta/fontes/logo da marca; sem imagegen, download de foto, instalador ou hook. `impeccable` é só referência/sob demanda (não vendorizada): se Guilherme aprovar instalar, usar critique/audit/polish/harden/adapt com o `DESIGN.md` existente, telemetria desligada e sem `init`/`document` sobrescrevendo contexto |
| Implementação | `ponytail` full por tarefa (lite em mudança delicada; ultra só a pedido), `tdd` em lógica com risco, `prototype` para pergunta descartável, `codebase-design` em interface/módulo novo | Ponytail não corta escopo aprovado, validação, segurança, acessibilidade nem teste necessário; protótipo não vira produção sem revisão |
| Debug | `diagnosing-bugs` em bug difícil/regressão | Bug simples e óbvio: corrigir direto com teste de regressão |
| Revisão e limpeza | `code-review` (padrões × spec) antes de fechar PR relevante; `ponytail-review` quando a lente é risco/simplificação; `ponytail-debt` para colher `shortcut:` a pedido | Não rodar as duas revisões no mesmo diff por rotina; `ponytail-audit` e `improve-codebase-architecture` são sob demanda, com escopo/estimativa aprovados, e achado não vira refactor automático |
| Segurança | `security-audit` (Cloudflare): orientação/threat model quando precisar; diff review em mudança sensível (auth, pagamento, dados pessoais, Supabase/RLS, webhooks) | Auditoria completa é cara (referência do autor: repo médio ~1–2,5 h e US$ 17–51 em esforço médio): só periódica ou antes de lançamento grande, com estimativa e aprovação antes; seis fases só pedido explícito. Não altera código; relatório/baseline privados fora do repo; issue no Linear sanitizada, sem payload/exploit; OSV/baixar fonte de dependência só com OK na hora |
| Documentação para agentes e handoff | `writing-for-agents` ao criar/editar skill, `AGENTS.md`/`CLAUDE.md`; `handoff` ao passar trabalho entre agentes/sessões | Não duplicar a arquitetura em documento novo; apontar para a fonte vigente |

Fora do pacote, de propósito: hooks e modos persistentes automáticos (Ponytail band/hooks, hook da Hallmark/Impeccable), instaladores de terceiros, `ponytail-task-to-pr` (duplica slate/Linear), triage/implement/implement-spec/wayfinder/ask-matt do Matt Pocock (duplicam workflow atual; wayfinder só referência para trabalho gigante), in-progress/misc/deprecated, e a Impeccable vendorizada (binário que baixa, hook, telemetria e contexto concorrente) — ela entra só sob demanda aprovada. Atualizar skill externa é tarefa própria: comparar com a origem, reaplicar o bloco de adaptação local e registrar a nova versão em `docs/skills-externas.md`, sem atualizar no meio de uma implementação.
