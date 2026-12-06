# DEV-326 — Caminho do bebê no chat do Jev

Base: [DEV-320](dev-320-nome-artistico-motivo.md) (pergunta de motivo), [DEV-321](dev-321-nome-artistico-motor.md) (desenho de módulos separados) e [DEV-324](dev-324-chat-botao-voltar.md) (Voltar). Plano de lançamento no Notion (Growth).

## 1. O que o usuário vê

### Primeira pergunta: o caminho (antes de qualquer confirmação de nome)

A **primeira mensagem do chat** é "O que você quer fazer hoje?", com três caminhos. Nada de nome é pedido antes. Só para assinantes e com o fluxo ligado (o fluxo gratuito continua começando pela certidão).

| Caminho | O que pede em seguida |
| --- | --- |
| **Harmonizar o meu nome** (o caminho que já existia) | a confirmação da certidão do usuário e o questionário de sempre |
| **Criar um nome artístico** | a certidão do usuário e o ramo artístico (DEV-320 e DEV-321) |
| **Escolher o nome do meu bebê** | **o nome de nascimento da mãe e do pai** (basta um, para mães e pais solos). A certidão do usuário **não** é pedida |

Os rótulos evitam a palavra "assinatura" (DEV-325). A pergunta de motivo da DEV-320 foi **absorvida**: a escolha do caminho é o motivo, e o questionário não repete a pergunta. Os motivos antigos "carreira" e "novo ciclo" não mudavam nada no motor e deixaram de ser oferecidos.

### Caminho do bebê (sem palpite, roda inteiro no navegador)

| Passo | Quando aparece | Opções |
| --- | --- | --- |
| `bebe_pais` | sempre | **formulário**: nome completo de nascimento da mãe e do pai, pelo menos um. Só aceita nome e sobrenome, só letras |
| `bebe_situacao` | sempre | Ainda não nasceu · Já nasceu, ainda não foi registrado · Já nasceu e já foi registrado |
| `bebe_data_tipo` | ainda não nasceu | Tenho a data marcada · Só tenho a data prevista |
| `bebe_sexo` | não registrado | Menina · Menino · Ainda não sei |
| `bebe_dados` | sempre | **formulário**: data (máscara dd/mm/aaaa), sobrenomes (**já sugeridos a partir da mãe e do pai: o último sobrenome de cada**, editáveis) e até 5 nomes que os pais já pensaram (opcional). Para o bebê registrado: data e nome completo |
| `bebe_estilo` | não registrado | Clássico, Moderno, Curto, Bíblico, Internacional, Tanto faz (até 2) |

Quem já nasceu vê um **aviso só informativo** (cartório e advogado), **sem prazos em número**: os prazos legais só entram depois de confirmados com advogado.

### Resultado (seções no chat)

| Seção | Conteúdo |
| --- | --- |
| Os nomes que vocês pensaram | a leitura de cada nome dos pais, **mesmo quando não passa nas regras**, com a explicação ("pede atenção") |
| Sugestões para menina / menino | até 4 (menina ou menino escolhido) ou 3 de cada (ainda não sei) |
| Nomes neutros | até 2 |

Cada cartão mostra "Bom em X dos Y dias possíveis para o nascimento" quando a data é prevista. "Gerar outras opções" traz mais, sem repetir. O bebê registrado vê a leitura do nome registrado e formas harmonizadas dele, com a lógica do Nome Social (DEV-359, ver [fontes e caminhos](dev-359-fontes-do-curso.md)). O registro não muda. Não há botão de PDF no caminho do bebê (DEV-322).

## 2. Motor (`products/nome-bebe-chat/`)

Separado do Nome Social, do artístico e do `nome-bebe.ts` antigo. Só compartilha o avaliador neutro (`products/shared/avaliar-candidato.ts`).

- **Janela de datas** (`janela.ts`): com data prevista, o motor primeiro avalia o catálogo na data central e calcula a janela inteira (14 dias antes e 14 depois) apenas para os melhores de cada fase de seleção, até três vezes a cota do grupo por rodada. Data inválida (31/02) é rejeitada.
- **Catálogo de nomes** (`pool.ts`): centenas de prenomes de menina, menino e neutros. A seleção reúne nomes simples do [ranking do Censo 2022 do IBGE](https://censo2022.ibge.gov.br/nomes/) e nomes de bebês dos [registros publicados pela Arpen-Brasil](https://arpenbrasil.org.br/press_releases/ranking-nacional-apos-sete-anos-nome-feminino-lidera-preferencia-no-brasil/), com [compostos registrados](https://blog.registrocivil.org.br/cartorios-divulgam-os-nomes-mais-registrados-no-brasil-em-2018/) e combinações editoriais. Os estilos são etiquetas editoriais. Nomes como Maria Clara e João Pedro são calculados com os dois prenomes e os sobrenomes em conjunto.
- **Ordem dos sobrenomes** (`index.ts`): testa as permutações (até três sobrenomes) e prioriza zero bloqueio e a nota na data de referência. Quando a ordem muda, o cartão informa. Se a sugestão também omitir sobrenomes, o aviso de ordem compara apenas os que ficaram.
- **Estilo é preferência, não filtro**: prioriza a seleção de candidatos, sem eliminar os outros (com certos sobrenomes, poucos nomes passam nas regras). O cartão avisa "Fora do estilo escolhido, mas combina com o mapa do bebê".
- **Sexo escolhido sem nenhuma sugestão**: o chat avisa (ex.: "Não encontrei nomes de menina que combinem com o mapa do bebê com esses sobrenomes").
- **Regras das sugestões**: zero bloqueio nos 4 triângulos, sem tensão vibracional com o Destino e **nota mínima de 80** (regra geral de 21/11/2026 para nomes novos), e **bom (nota 80 ou mais, sem bloqueio) em pelo menos metade dos dias** da janela. No cartão, a ordem é da maior nota central para a menor. Em empate de nota central, vem primeiro a sugestão cuja Expressão tenha compatibilidade favorável com mais responsáveis informados (zero, um ou dois), usando a tabela numerológica já adotada. A média da janela e a ordem alfabética resolvem os empates restantes. A afinidade familiar é aplicada depois de selecionar os finalistas. Só reordena finalistas de mesma nota e preserva o conjunto, os pontos e a elegibilidade. Nomes digitados (dos pais ou já registrado) não são sugestões: o usuário quer saber se há bloqueio, então a regra de zero bloqueio não se aplica a eles. Passam só pelo cálculo padrão, sem IA, igual em todos os caminhos, e mostram o bloqueio quando houver. Motor separado do Nome Social, que não muda.
- **Nomes dos pais**: analisados sempre, com a etiqueta própria, sem repetir nas sugestões. Texto inválido (números, símbolos) é ignorado e avisado.
- **Sobrenome que bloqueia tudo**: se todos os nomes testados formam bloqueio por causa do sobrenome, o motor devolve `motivoSemSugestoes: sobrenomes_bloqueiam` e o chat explica, em vez de uma lista vazia sem explicação.

Sem IA e sem banco: só cálculo, determinístico.

## 3. Onde está o código

| Arquivo | Papel |
| --- | --- |
| `shared/interactive-engine/ramos/bebe.ts` | opções, rótulos, máscara e validações do formulário, avisos, títulos das seções |
| `shared/interactive-engine/questionnaire-adaptive.ts`, `router.ts` | passos novos, regras de pular e o bebê sem palpite (só importam do `ramos/bebe.ts`) |
| `backend/numerology/products/nome-bebe-chat/` | motor (`index.ts`, `janela.ts`, `pool.ts`) e testes |
| `pages/api/baby-names.ts` | endpoint (Zod, limite por visitante em memória, sem log de nomes) |
| `backend/env/chat-flags.ts` | `isFluxoMotivoAtivo()`: o servidor lê a flag e passa ao chat pela prop `caminhoInicialAtivo` |
| `chat/BabyParentsForm.tsx` | formulário da mãe e do pai |
| `chat/baby-suggestions-client.ts`, `chat/BabyDataForm.tsx` | cliente e formulário do chat |
| `chat/SuggestionPicker.tsx` | seções do bebê |

Mexer no bebê não exige mexer no Nome Social nem no artístico.

## 4. Privacidade e contrato

- **O caminho do bebê não chama o `/api/decide-live`.** O roteador é código puro compartilhado e roda no navegador (`routeBabyLocally`). Nomes da mãe e do pai, sobrenomes, data e nomes em mente vão **só** para `/api/baby-names`, que não grava nem registra em log.
- No chat, a resposta dos pais aparece só como "Mãe e pai informados" (ou "Só a mãe/o pai"); a dos dados, como data, sobrenomes e a **quantidade** de nomes em mente.
- `/api/baby-names`: 40 chamadas por 10 minutos por visitante (hash em memória, sem IP em claro).

## 5. Limitações conhecidas

- O desempate familiar usa apenas os nomes completos já informados. Os dados são opcionais para chamadas ao endpoint, calculados em memória e não aparecem na resposta.
- O painel lateral do nome do usuário fica escondido enquanto o caminho não foi escolhido e durante todo o caminho do bebê (até um nome ser selecionado). O teste "Teste um nome da sua escolha" não aparece no caminho do bebê (usa o nome de nascimento do usuário).
- A partir da **DEV-328**, o perfil e os nomes gerados dos caminhos `dia_a_dia`, `artistico` e `bebe` são salvos em `analyses.frequencias_numeros` (`perfilChat`, `nomesArtisticos`, `nomesBebe`), sem migration. Enquanto os PDFs dedicados da DEV-329 e DEV-330 não entram, `/api/generate-pdf` seleciona a variante via `resolvePdfVariant` (`src/shared/pdf-format.ts`) com fallback seguro em `NomeSocialPDF` e header `X-PDF-Variant`.
- No caminho do bebê em `/api/analyze`, a gravação não altera `profiles.birth_name`/`profiles.birth_date` do usuário nem insere em `social_name_inputs`, mantendo `motivoNaoOfertavel` desligado para escolhas de `artistico`/`bebe`.
- O Jev não escolhe o caminho: a escolha é sempre por toque.

## 6. Liga e desliga

Mesmo interruptor da DEV-320: `NM_CHAT_MOTIVO_ARTISTICO=false` desliga a pergunta de caminho (volta a certidão como primeira mensagem) e, com ela, o nome artístico e o caminho do bebê.

## 7. Rollback

Sem migration. Reverter o PR remove o caminho do bebê.
