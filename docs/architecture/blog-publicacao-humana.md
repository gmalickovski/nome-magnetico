# DEV-394 · Condições para publicação humana

## Decisão para revisão do Duet

O [PR #279](https://github.com/gmalickovski/nome-magnetico/pull/279) contém o editor e a prévia privada. O [PR #282](https://github.com/gmalickovski/nome-magnetico/pull/282) depende dele e registra o conteúdo exato enviado, o revisor e a data da aprovação. A terceira etapa depende dos dois e fica bloqueada para publicação. Esta entrega é documental, sem botão, endpoint ou migration.

## Evidência no código de f4a63ed

| Caminho | Regra em vigor | Consequência |
| --- | --- | --- |
| [Criação pelo CMS](../../src/pages/api/cms/blog.ts) | O servidor aceita um bearer interno e recebe o estado de publicação. | O registro pode nascer público fora do fluxo de revisão. |
| [Edição por slug no CMS](../../src/pages/api/cms/blog/%5Bslug%5D.ts) | A mesma autenticação permite atualizar conteúdo e visibilidade da linha de blog_posts. | Um rascunho recém-criado pelo admin também está ao alcance desse escritor. A chamada não identifica a pessoa responsável. |
| [Artigo público](../../src/pages/blog/%5Bslug%5D.astro) e [sitemap](../../src/pages/sitemap.xml.ts) | Ambos consultam o estado de publicação de blog_posts. | A visibilidade independe da existência de revisão aprovada ou de um registro de publicação. |
| [Revisões do admin](../../supabase/migrations/20261208130100_dev394_blog_revisions.sql) | A lista de revisores autoriza aprovar uma versão privada. A tabela de aprovações guarda a identidade e o horário dessa ação. | A aprovação não constitui autorização de publicação. |

Não foi feito inventário de portadores de segredo e não se presume que algum agente tenha a credencial hoje. O problema verificável é que esse caminho não distingue agente de humano nem exige revisão. Uma lista de publicadores, uma confirmação no navegador e uma transação apenas no novo endpoint deixariam esse caminho ativo. Restringir o botão a rascunhos novos também deixaria a mesma linha exposta à escrita legada.

## O que precisa mudar para liberar

É necessária uma decisão sobre a fronteira de escrita: restringir a via legada após inventariar seus consumidores, ou isolar a nova fila desde a criação de modo que nenhum outro escritor possa publicar nem substituir o conteúdo público dessa fila. Ambas as opções mudam o comportamento de gravação ou leitura além do recorte atual. A autorização do publicador deve ser independente da autorização para revisar.

Depois dessa decisão, o teste de aceite deve usar editor, revisor, publicador, cliente e identidade de serviço distintos. Para um artigo sintético, verificar em duas conexões que só a revisão atual e aprovada pode ser publicada, que a confirmação aponta para o número de versão exibido e que a repetição retorna o mesmo registro. A mudança de visibilidade e a gravação do ator, horário e revisão devem acontecer na mesma transação. A URL pública e o sitemap precisam ser verificados antes e depois, incluindo o efeito do cache. As 13 publicações de fixture devem conservar conteúdo e URL.

O smoke de revisão existente comprova aprovação privada e negativas de acesso no ambiente descartável. Publicação intencional, idempotência da publicação e atualização pública após publicação continuam como critérios pendentes.

### Proposta de isolamento para revisão humana

Há três caminhos de escrita a considerar, incluindo a skill blog-nome-magnetico, que publica diretamente por SQL. Um controle apenas no painel ou no endpoint legado não cobre esse terceiro escritor. Consumidores externos continuam sem inventário completo.

Propõe-se classificar artigos por fluxo_editorial, com legado como padrão para os escritores existentes e admin atribuído pelo caminho confiável de criação de rascunhos do painel. As 13 publicações existentes conservam conteúdo, visibilidade e URLs. A classificação não concede autorização. Uma trigger deverá impedir mutações públicas das linhas admin, inclusive mudança de visibilidade, conteúdo publicado ou slug, exclusão e recriação, e reclassificação para legado. A única exceção prevista é a futura função transacional de publicação da revisão exata, atual e aprovada, com identidade humana autorizada e registro de autoria, versão e horário. A proposta é conferir na trigger se `current_user` é o papel dedicado `NOLOGIN` que possui a função de publicação `SECURITY DEFINER`. A checagem precisa observar o papel efetivo da operação. Os demais escritores não podem assumir esse papel. A função deve verificar a autorização humana antes de alterar a linha. Um valor definido por `set_config` não comprova autoridade. O dono da tabela pode desativar a trigger. Para esse proprietário, a proteção cobre erros operacionais e não impede uma ação deliberada.

Antes da implementação, revisar privilégios efetivos de tabela, colunas, função e execução, proprietário da trigger e capacidade de contornar ou desativar a proteção. Testar separadamente painel, endpoint legado, SQL direto da skill e identidades sem autorização. Demonstrar isolamento de rascunho e aprovação, bloqueio de reclassificação e substituição de slug, repetição idempotente, rejeição de versão obsoleta e preservação das 13 URLs e do sitemap. Rollback preferencial desabilita a futura publicação e conserva a barreira e a autoria das linhas admin. Remover a barreira só após reconciliar essas linhas e verificar todos os escritores. Esta proposta permanece bloqueada para implementação.

### Compatibilidade com revisões já registradas

O #282 calcula o snapshot e o token a partir da linha inteira. Acrescentar `fluxo_editorial`, mesmo com valor padrão, muda a representação usada na comparação. Antes da mudança, será preciso escolher entre um reenvio explícito para revisão que preserve toda a auditoria e uma comparação versionada cuja equivalência seja demonstrada. A decisão permanece aberta. O ensaio futuro deve criar dois rascunhos em banco descartável antes da mudança, um pendente e outro aprovado. Após acrescentar a coluna, verificar a visibilidade da fila, o comportamento do token antigo e a imutabilidade do histórico até o snapshot original. Verificar também que as 13 URLs legadas permanecem e que uma alteração editorial posterior exige nova aprovação.

A migração 20261208130100_dev394_blog_revisions.sql precisa estar aplicada em produção antes do deploy do editor de #282, que lê o campo calculado `blog_review_token` via PostgREST. Após a migração e antes do deploy, confirmar pela API que a identidade autorizada do editor consegue ler o campo. A rodada atual não executa migrações.

### Ensaio local da DEV-394 em 26/12

Em PGlite descartável, o teste em `scripts/blog/teste-revisoes/revisions.test.mjs` criou uma revisão pendente e outra aprovada. Ao acrescentar somente na fixture a coluna hipotética com valor padrão, a fila deixou de exibir a pendência e o token anterior perdeu a validade. Snapshots, autoria e datas de aprovação permaneceram idênticos. O reenvio explícito voltou a colocar os dois artigos na fila sem transferir aprovações. As 13 linhas públicas conservaram seus valores originais. Essa alternativa continua sujeita a decisão. Antes de qualquer transição, inventariar inclusive as pendências que sairiam da fila.

O teste simula a confirmação de um publicador fictício em memória e deduplica pela revisão. A aplicação continua sem ação de publicação no editor. O ensaio não cobre as permissões efetivas do CMS legado, SQL direto nem publicação concorrente. Até o aceite da política, a função de aprovação deste candidato local recusa o próprio remetente mesmo se constar na lista de revisores. A identidade do remetente representa quem enviou a revisão e não necessariamente quem escreveu o texto.
