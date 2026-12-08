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
