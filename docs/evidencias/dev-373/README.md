# DEV-373 · Homologação e conteúdo editorial

O chat em localhost usa o Supabase TESTE `kbqrkkltjvmxomrgsrbc`. As capturas mostram escolhas fictícias. Entramos pela seleção do caminho. No Social e no Artístico, uma sessão sintética posiciona a conversa na pergunta anterior ao par manter/evitar. A interface envia as escolhas e os dois textos livres à API local. No Bebê, a entrada abre a coleta dos dados dos pais. Os testes do roteador verificam o salto de ambas as perguntas durante esse percurso.

## Conteúdo servido pelo banco

Leitura do TESTE em 08/12. O PR não grava conteúdo editorial nem altera o esquema. A aplicação continua mostrando a versão publicada no respectivo ambiente.

| Entrada | Proposta para o editor |
| --- | --- |
| FAQ publicada `o-que-sao-bloqueios` | Manter a ressalva sobre a leitura simbólica. Trocar “Ao testar outra forma de assinar o nome” por “Ao testar outra grafia do nome”. O texto atual do TESTE já difere da migração inicial. |
| Glossário `mapa-vibracional` | Trocar “Compare nascimento e assinatura sob o mesmo contexto” por “Compare o nome de nascimento e o nome escolhido no mesmo contexto”. |
| Glossário `numero-de-missao`, `numero-de-expressao` | Nas comparações numéricas, usar “nome escolhido” para a grafia avaliada. |
| Glossário `assinatura-magnetica`, `nome-social` | Distinguir a grafia usada no dia a dia do traçado e do guia de uso, preservando as passagens sobre o ato de assinar. |
| Glossário `grafosofia`, `nome-civil`, `ficha-de-firma`, `assinatura-matematica` | Preservar a terminologia específica de documentos, traçado e método. |
| Texto publicado `arquetipo/1` | Trocar “Entra em cena com iniciativa e assinatura própria” por “Entra em cena com iniciativa e estilo próprio”. |

Antes de qualquer edição pelo admin, reler a versão publicada para preservar edições concorrentes. Conferir a FAQ no site e as leituras no chat e no PDF após publicação editorial autorizada.

## Conferência pelo painel de análises

No Chromium, “Minhas Análises” → “Baixar PDF” chamou a rota autenticada real de geração. A conta dedicada entrou pelo Auth do TESTE. O processo local substituiu apenas os registros de análises por três fixtures sintéticas pertencentes à sessão. O transporte recusou escrita no Supabase TESTE. Os PDFs foram baixados pelo navegador, renderizados por inteiro e inspecionados em ordem. As folhas abaixo mostram todas as páginas.

| Caminho | Páginas A4 | O que foi conferido |
| --- | ---: | --- |
| [Harmonizar o meu nome](pdf-social.jpg) | 39 | Sumário em duas páginas, sugestões, mapa, guia, folha de treino, anexos e cálculo na última página. Na página 14, a legenda do mapa agora identifica o nome escolhido. A página 11 tem bastante espaço livre após a continuação de um card. |
| [Nome artístico](pdf-artistico.jpg) | 16 | Perfil, estrela, sugestões, kit com rodapé de e-mail, anexos e cálculo final. |
| [Nome do bebê](pdf-bebe.jpg) | 20 | Carta, janela de nascimento, nomes, calendário, cores, página para guardar, anexos e cálculo final. |

Não encontramos cortes visíveis nas folhas. O texto extraído dos relatórios Artístico e Bebê não contém a palavra “assinatura”. No Social ela permanece no guia de uso e na folha de treino, inclusive nas referências a essas seções.

## Texto publicado e ensaio editorial isolado

Comparamos dois processos locais, cada um com cache próprio. Ambos leram as linhas publicadas do TESTE pelas consultas da aplicação. No segundo, uma fixture trocou exclusivamente os fragmentos abaixo na resposta de leitura, antes do cache e da renderização. A FAQ pública, as páginas dos três termos do glossário e o pacote autenticado usado pelo painel artístico devolveram os trechos esperados. O ensaio não executou a publicação administrativa nem criou histórico no banco compartilhado.

| Fonte e campo | Texto publicado no TESTE | Substituição verificada |
| --- | --- | --- |
| FAQ `o-que-sao-bloqueios.answer_markdown`, página de perguntas frequentes | Ao testar outra forma de assinar o nome | Ao testar outra grafia do nome |
| Glossário `mapa-vibracional.definition_markdown` | Compare nascimento e assinatura sob o mesmo contexto | Compare o nome de nascimento e o nome escolhido no mesmo contexto |
| Glossário `numero-de-missao.definition_markdown` | ajustar a assinatura | ajustar a grafia do nome |
| Glossário `numero-de-expressao.definition_markdown` | Ao avaliar ou construir uma nova assinatura social ou empresarial | Ao avaliar ou construir um novo nome de uso social ou empresarial |
| `textos_numerologia`, artístico, arquétipo 1, `blocos.presenca` | Entra em cena com iniciativa e assinatura própria. | Entra em cena com iniciativa e estilo próprio. |

No termo `nome-social`, “Guia de uso da nova assinatura” designa o guia. Em `assinatura-magnetica`, a passagem sobre praticar o traçado designa a assinatura manuscrita. A abertura “Toda assinatura sugerida é avaliada por 4 critérios objetivos de escrita” merece conferência editorial quanto ao referente. Caso os critérios tratem da grafia sugerida, a substituição proposta é “Toda grafia sugerida é avaliada por 4 critérios objetivos de escrita”. O ensaio preservou a versão publicada dessa frase e o nome do verbete.
