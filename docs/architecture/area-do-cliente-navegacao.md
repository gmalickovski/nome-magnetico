# Área do cliente — hub, navegação dinâmica e dados-base

> Resumo operacional para implementação. **Fonte vigente: Notion** — "Arquitetura do produto e da marca — Nome Magnético", seção "Área do cliente — hub, navegação dinâmica e dados-base · aprovado em 20/12/2026" (https://app.notion.com/p/43ae245f84b581c38a59d531c422188c). Em conflito, vale o Notion. Design: design system mesclado seção 6A (logos finais 20/12/2026) e `DESIGN.md` seção 8. Meu Ciclo: `docs/architecture/meu-ciclo.md` seção 14 do documento no Notion.
>
> Status: direção do hub **aprovada por Guilherme em 20/12/2026**. Itens marcados **[proposta]** aguardam aprovação dele; **[Cláudia]** aguardam validação de metodologia. Preços só os registrados (Harmonização R$ 98; Meu Ciclo R$ 24,90/mês é hipótese do piloto (piloto só mensal; anual só na produção R$ 249/ano, equiv. R$ 20,75/mês, "2 meses grátis": paga 10, usa 12); Mapa R$ 147 avulso com acesso permanente ao PDF/biblioteca, sem renovação (combo com Harmonização R$ 197 só proposta); Pro R$ 119/mês cheio, fundador R$ 97/mês travado enquanto mantiver). Sem promessa garantida de resultado.

## 1. Decisão central

A **Minha área** é um **hub de cards grandes por produto**: logo do produto, cor de destaque contida, resumo vivo de 1–2 linhas e selo **Ativo / Conhecer / Assinar / Renovar**. Tocar no card entra no **ambiente próprio** daquele produto; voltar ao hub ou trocar pela navegação. **Não** mesclar as ferramentas de todos os produtos numa página só (papéis diferentes: descobrir × agir × conhecer × acompanhar; rolagem infinita no mobile).

Cenários de entrada (após a regra de login Minha área × Área profissional já registrada):

| Cenário | Destino |
|---|---|
| Nenhum produto | Hub em descoberta, Análise da Essência em destaque como primeiro passo |
| Só um produto ativo | Abre direto dentro dele, com "voltar para Minha área" (sem clique à toa) |
| Dois ou mais ativos | Hub, ativos primeiro na ordem de uso vivo: Meu Ciclo, Harmonização, Mapa, Essência; não adquiridos discretos abaixo |
| Expirado | Card com selo Renovar; biblioteca/PDFs/histórico preservados |
| Pro | Ambiente separado (Área profissional), fora do hub pessoal |

Resumo vivo por card: Meu Ciclo = "Dia pessoal N · próximo dia favorável: <data>"; Harmonização = nome harmonizado adotado + acesso a PDF/histórico; Mapa = data da leitura + capítulos/PDF; Essência = resultado e recomendação do próximo passo.

## 2. Navegação atual no código (inventário 20/12/2026, somente leitura)

Correção à lembrança: são 4 botões, mas **Início (= Dashboard) → Minhas análises → Glossário → Suporte**, iguais no dock mobile e na sidebar desktop (`src/frontend/components/app/app-client-nav-shared.ts`). **Blog** só no rodapé da sidebar desktop; **Configurações** fica no menu do avatar (modal Meu Perfil / Assinatura / Notificações), não embaixo.

- **Dock mobile** (`app-mobile-nav.ts`, `AppMobileDock.tsx`, montado em `AppLayout.astro`): só ícones 44×44, sem texto visível (tooltip + `aria-label`), ativo dourado com pontinho, barra flutuante arredondada, some com teclado aberto. Minhas análises sempre aparece, desabilitada sem acesso pago/histórico. Ações contextuais da página (Recomeçar/PDF/Painel) entram na mesma barra após divisor nas rotas de análise/resultado.
- **Sidebar desktop** (`AppShellSidebar.astro`): ≥1024px, fixa, recolhida `w-20` só ícones, expande `w-60` no hover/foco sobrepondo o conteúdo. Rodapé: Blog (nova aba) e Sair. Ativo: fundo dourado translúcido + barra lateral.
- **Header**: logo centralizado → `/app`; mobile com CTA condicional "+ Nova Análise"; avatar com Configurações/Sair.
- **Rotas logadas atuais**: `/app`, `/app/analises`, `/app/glossario`, `/app/suporte`, `/app/analise/nome-social|nome-artistico|nome-bebe|nome-empresa`, `/app/resultado/[id]`, `/app/analise-gratuita`, `/app/questionario`, `/app/renovar`, `/app/reembolso`. (Nota: `nome-empresa` existe no código como legado; produto de empresa **não** se anuncia/vende enquanto não existir.)

## 3. Mobile — dock inferior dinâmico por contexto **[proposta de detalhe]**

Regras gerais: máximo **5 botões**; ícone = símbolo final do produto (20/12/2026, círculos vazados dourados) ou ícone de sistema; rótulo curto visível sob o ícone (a pessoa não deve adivinhar símbolo); alvo mínimo 44×44; ativo = cor do produto + indicador; selo pequeno quando Renovar/novidade; respeitar área segura inferior; conteúdo ganha respiro inferior para o dock nunca cobrir CTA; no chat, dock some com teclado aberto (comportamento atual preservado) e a barra de digitar fica acima da área segura.

| Contexto | Dock mobile |
|---|---|
| Hub (Minha área) | Início · Ciclo · Harmonização · Mapa · Conta |
| Dentro do Meu Ciclo | Início · Hoje · Calendário · Histórico · Conta |
| Dentro da Harmonização | Início · Chat · Análises · Conta (+ ação contextual PDF/Painel após divisor, como hoje) |
| Dentro do Mapa | Início · Números · Capítulos · PDF · Conta |
| Essência (resultado) | Início · Resultado · Conta |
| Pro | Início · Clientes · Gerar · Biblioteca · Conta |
| Conta | Início · Perfil base · Assinatura · Conta |

- Tocar num produto não adquirido no dock do hub leva à descoberta daquele produto dentro da área logada (nunca tela de erro), com selo Conhecer/Assinar.
- **Blog, Suporte, Glossário e Configurações saem do dock** e moram em **Conta** (e Blog/Suporte também como links discretos no fim do hub). Justificativa: dock é para uso vivo diário; Blog/Suporte são ocasionais e ocupariam o lugar dos produtos que a pessoa pagou. Glossário continua acessível de dentro das leituras (autolinker) e em Conta.
- Transições: entrar num produto troca o dock com animação curta de deslize/fade dos itens contextuais, mantendo Início e Conta fixos nas pontas (âncoras espaciais); voltar restaura o dock do hub; trocar de produto pelo dock do hub não passa pelo hub. Respeitar `prefers-reduced-motion` (troca instantânea).
- Um só produto ativo: abre direto nele com dock interno + Início levando ao hub (descoberta dos demais continua a um toque).

## 4. Desktop — sidebar esquerda dinâmica **[proposta de detalhe]**

- Recolhida só com símbolos (largura atual `w-20` serve de base), expande com texto no hover/foco e por botão de fixar; preferência de fixada lembrada por conta/dispositivo **[proposta]**.
- Seções de cima para baixo: logo oficial; **Produtos** (Essência, Harmonização, Mapa, Meu Ciclo — símbolo + nome + selo Ativo/Conhecer/Assinar/Renovar); ao entrar num produto, **submenu contextual** abre sob ele com as abas internas (ex.: Harmonização → Chat, Minhas análises; Mapa → Números, Capítulos, PDF; Ciclo → Hoje, Calendário, Histórico; Pro → Clientes, Gerar, Biblioteca, Minha marca) sem esconder os outros produtos; rodapé inferior fixo: Blog, Suporte, Glossário, Configurações, Conta, **Trocar para Área profissional/Minha área** (só com os dois lados ativos, regra já registrada) e Sair.
- Item ativo: fundo translúcido na cor do produto + barra lateral (padrão atual dourado generalizado por produto); produto pai continua marcado quando o submenu está aberto.
- Movimentação dinâmica: trocar de produto fecha o submenu anterior e abre o novo com animação de altura curta; trocar de ambiente (pessoal × Pro) troca o conjunto inteiro de itens, mantendo rodapé. `prefers-reduced-motion`: sem animação.
- Tablet (768–1023px): sidebar recolhida só símbolos, sem expansão por hover (toque expande como overlay) **[proposta]**; abaixo disso, dock mobile.

## 5. Ambientes por produto

- **Harmonização — fazer.** Abas Chat (Meu nome atual / Nome artístico / Nome do bebê, painel lateral com os números) e Minhas análises (histórico, nomes salvos, PDFs). Candidatos testados no chat são livres dentro do produto.
- **Mapa — ler.** Sem chat e sem edição: dashboard de preview com cards de todos os números (cada card abre o capítulo), preview paginado do documento, baixar/imprimir PDF com capa pré-definida padrão da marca (**Estilo Magnético** [proposta de nome, substituindo "estilo VibraWeb"]). Personalização de capa/logo/cores é só do Pro.
- **Meu Ciclo — acompanhar.** Hoje, dias favoráveis, mês/ano, arcano vigente, pergunta e histórico (seção 14; design do card do Cleiton + infos da proposta aprovada).
- **Análise da Essência — descobrir.** Resultado, o que ajuda/trava e recomendação única do próximo passo.
- **Pro — atender.** Clientes, gerar mapa/harmonização, biblioteca, minha marca. Ambiente separado.

## 6. Dados-base: uma pessoa por conta pessoal

Separar três camadas de nome:

1. **Nome completo de nascimento + data de nascimento** — base da pessoa, informada uma vez, usada em Mapa, Harmonização e Meu Ciclo.
2. **Nome atual/em uso/assinatura** — editável; é o objeto da Harmonização.
3. **Candidatos testados no chat** — livres, não viram base.

Workflow **[proposta, pendente de aprovação]**:

- Onboarding na primeira compra/assinatura: captura leve com tela de conferência e confirmação explícita ("confirme: estes dados serão a base dos seus produtos") antes de travar. Quem já fez a Essência não redigita: a base é reaproveitada e só confirmada.
- Correção de erro de digitação self-service limitada: antes da primeira geração final/PDF **ou** 1 correção em até 7 dias da confirmação, o que vier primeiro **[valores propostos, a aprovar]**. Depois, base travada: só via suporte, com motivo, registro e auditoria (quem, quando, valor anterior/novo).
- Efeitos de uma correção aprovada: Mapa já gerado é snapshot versionado — PDF antigo não muda retroativamente; gera-se nova versão. Análises antigas da Harmonização preservadas como histórico. Meu Ciclo recalcula daí para frente; histórico registra a base vigente em cada período.
- Anti-abuso: conta pessoal é de **uma pessoa**; testar vários nomes/pessoas é uso do Pro (clientes) ou dos candidatos livres do chat — não da base. Explicar isso na tela de confirmação, sem tom punitivo.
- Privacidade/LGPD mínima: coletar só nome de nascimento + data; mostrar em Conta → Perfil base com selo "travado" e botão "Solicitar correção"; não exibir a base em telas públicas/compartilháveis sem necessidade.
- Essência gratuita usa a mesma base (captura leve), sem travar nada antes da confirmação no onboarding pago **[proposta]**.

## 7. Ligação entre produtos: fonte da verdade por dado

| Dado | Fonte da verdade | Quem lê |
|---|---|---|
| Nome de nascimento + data | Perfil base (travável) | Essência, Harmonização, Mapa, Meu Ciclo |
| Destino, ciclos temporais, dias favoráveis, arcano vigente | Calculados da base (data) | Mapa, Meu Ciclo |
| Nome atual/em uso | Harmonização (editável) | Harmonização, Meu Ciclo (seletor) |
| Nome harmonizado adotado / artístico adotado | Harmonização (ao concluir/adotar) | Meu Ciclo (nome acompanhado), hub |
| Mapa gerado | Snapshot versionado da base da época | Mapa, biblioteca |
| Clientes e variantes de outros nomes/pessoas | Pro | Só Área profissional |

- **Meu Ciclo — nome acompanhado selecionável**: nome de nascimento, nome atual harmonizado adotado ou nome artístico adotado (lente carreira). Trocar muda em tempo real só a camada do nome/Expressão e a visão "seu nome neste ciclo"; **não** muda ano/mês/dia pessoal nem dias favoráveis (vêm da data). Padrão: harmonizado adotado se houver, senão nome atual, senão nascimento. Sem harmonização, o Ciclo aparece só com a base + CTA discreto para harmonizar. Ao adotar uma harmonização, oferecer "acompanhar este nome no Meu Ciclo" e atualizar seletor e card do hub. Histórico do Ciclo registra qual nome estava selecionado em cada período/pergunta.
- **Nome do bebê** é de outra pessoa: não entra no Ciclo do titular. Perfil acompanhado futuro só se decidido **[pendente, não inventar]**.
- **Mapa sempre da base**: Mapa Magnético de consumidor é gerado do nome completo de nascimento + data (retrato/essência/destino/triângulo/ciclos). Nome harmonizado **não** substitui a base nem gera mapa completo alternativo na conta pessoal. Se houver nome adotado, seção comparativa "nome em uso × nascimento" só se a Cláudia validar a metodologia **[Cláudia]**. Gerar mapas de outros nomes/pessoas e variantes é Pro.
- **Expressão × Mês/Ano** segue pendência da Cláudia, sem regra inventada **[Cláudia]**.

| Produto | Nome usado | Pode trocar? | Efeito da troca |
|---|---|---|---|
| Essência | Base | Na captura, antes de confirmar | Recalcula o resultado |
| Harmonização | Base (leitura) + atual/candidatos | Atual e candidatos livres | Produz nome adotado |
| Mapa | Base, snapshot | Não (só correção de base aprovada → nova versão) | PDF antigo preservado |
| Meu Ciclo | Base + nome acompanhado | Seletor entre nascimento/atual adotado/artístico adotado | Só camada do nome; tempo não muda |
| Pro | Clientes (vários) | Sim, por cliente | Isolado do pessoal |

## 8. Fluxo de venda e retenção (marketing/UX) **[proposta]**

Descoberta (Instagram/blog/tendência) → Análise da Essência gratuita (captura leve nome de nascimento + data; resultado parcial: ajuda/trava, sem entregar a harmonização) → **recomendação única** por resultado (agir = Harmonização, conhecer = Mapa; sem vitrine confusa de quatro produtos) → checkout → onboarding confirma a base uma vez → hub como casa. Cross-sell só em momento natural: pós-harmonização adotada → acompanhar o nome no Meu Ciclo; pós-Mapa → harmonizar se houver tensão, ou Ciclo para viver o mapa no tempo; sem produto → Essência. Retenção: dias favoráveis como agenda, avisos de virada, pergunta mensal. Fricções a evitar: pedir os mesmos dados de novo, travar a base sem explicar, vender mapa de outro nome na conta pessoal, promessa garantida. Métricas por etapa: visita → Essência iniciada/concluída → recomendação clicada → checkout → base confirmada → primeiro uso no hub → adoção de nome → assinatura/renovação do Ciclo.

## 9. Rotas sugeridas **[proposta, coerentes com as aprovadas]**

Públicas aprovadas: `/`, `/harmonizacao`, `/mapa-magnetico`, `/meu-ciclo`, `/pro`, análise gratuita (rota atual `/analise-gratuita`; renomear para Essência é decisão à parte). Logadas sugeridas mantendo o prefixo atual: `/app` (hub), `/app/essencia`, `/app/harmonizacao` (+ `/chat`, `/analises`), `/app/mapa` (+ `/capitulos`, `/pdf`), `/app/ciclo` (+ `/calendario`, `/historico`), `/app/conta` (perfil base, assinatura, configurações, suporte, glossário, blog), `/app/pro/...` para a Área profissional. Redirects das rotas antigas (`/app/analise/nome-social` etc.) a mapear na implementação; "Nome Social" não volta como rótulo público.

## 10. Critérios de aceite (dado/quando/então)

- Dado usuário sem produto, quando entra, então vê hub em descoberta com Essência em destaque e nenhum erro.
- Dado um só produto ativo, quando faz login, então abre direto nele com voltar ao hub visível.
- Dado dois+ ativos, quando entra, então hub lista ativos primeiro na ordem Ciclo, Harmonização, Mapa, Essência, com resumo vivo e selo.
- Dado produto expirado, quando abre o hub, então card mostra Renovar e PDFs/histórico seguem acessíveis.
- Dado que está dentro de um produto no mobile, quando olha o dock, então vê no máximo 5 botões do contexto, com Início e Conta nas pontas, sem Blog/Suporte ocupando o dock.
- Dado desktop, quando entra num produto, então a sidebar abre o submenu contextual dele mantendo os demais produtos e o rodapé.
- Dado base confirmada e travada, quando tenta editar nome de nascimento/data, então vê selo travado e caminho de solicitação via suporte; candidatos do chat seguem livres.
- Dado nome harmonizado adotado, quando abre o Meu Ciclo, então o seletor oferece nascimento/atual adotado/artístico adotado e trocar não altera ano/mês/dia pessoal nem dias favoráveis.
- Dado Mapa gerado, quando a base é corrigida via suporte, então o PDF antigo permanece e uma nova versão é gerada.
- Dado conta pessoal, quando tenta gerar mapa de outro nome/pessoa, então é direcionado ao Pro, sem gerar o mapa alternativo.

## 11. Pendências

- **[proposta]** Detalhe do dock/sidebar, janela/valores de correção self-service, nome Estilo Magnético, rotas logadas, fluxo de venda/métricas.
- **[Cláudia]** Expressão × Mês/Ano; seção comparativa nome em uso × nascimento no Mapa; cor × área do Mapa; demais pontos de metodologia já listados na arquitetura.
- Preços fechados em 20/12/2026: Mapa R$ 147 avulso com acesso permanente ao PDF/biblioteca, sem renovação (combo com Harmonização R$ 197 só proposta); Pro plano único R$ 119/mês cheio, fundador R$ 97/mês travado enquanto mantiver, clientes ilimitados, white-label completo (logo/capa/cores/textos), harmonização + mapa; créditos 20/mês em proposta (mapa 2, harmonização 1, extra avulso com valor a definir), anual "2 meses grátis" (paga 10, usa 12) R$ 1.190/ano (equiv. R$ 99,17/mês), fundador R$ 970/ano (equiv. R$ 80,83/mês), teste 7 dias com cartão e limite/marca d'água, MCP adicional futuro fora do base.
