# Minha área · prévia local de navegação

DEV-514, DEV-524 e DEV-525. Dependência explícita do contrato de servidor
[#386](https://github.com/gmalickovski/nome-magnetico/pull/386) em 9ed6ac68.
A base do draft é `linear/dev-511-direitos-isolados`. Rever a base após a
integração do contrato. Esta prévia não substitui o hub de #380.

## Como revisar

Na raiz, com dependências instaladas, rode `npm run preview:area`. Acesse
[Minha área](http://127.0.0.1:4514/previa-area?caso=todos) no próprio computador.
Sem credenciais. A configuração usa outra árvore de páginas, escuta em
loopback e recusa build. O servidor normal e o build normal não registram
`/previa-area`. Para desfazer, encerre o processo e descarte a branch.

Troque o parâmetro `caso` na URL local.

| Caso | Resultado esperado |
| --- | --- |
| nenhum, pro | Descoberta com Essência em destaque. Pro desligado |
| ciclo, harmonizacao, mapa | Um ativo. Com `&tela=login`, entrada direta |
| ciclo-harmonizacao, ciclo-mapa, harmonizacao-mapa | Par ativo no topo, demais abaixo |
| todos | Ciclo, Harmonização, Mapa e Essência |
| expirado | Harmonização expirada, histórico simulado sem PDF |
| cancelado | Ciclo cancelado, Mapa preservado |

- Use `?caso=mapa&tela=capitulo` para o link autorizado. Volte pelo logo
  ou por Início. Recarregar mantém o hub. Voltar retorna ao destino anterior.
- Em Minhas análises, a biblioteca só mostra as entradas permitidas pelo
  contrato. Não há dados de leitura, arquivos, venda nem geração de PDF.
- Confira 404 com `?caso=nenhum&tela=capitulo` ou
  `?caso=todos&tela=capitulo&titular=outro`. O parâmetro de teste apenas
  restringe a fixture. Não há sessão, banco ou política RLS real.
- `npm run test:profile` inclui os testes de entrada e biblioteca. Na CI atual,
  o workflow de PR só dispara com destino main. Reproduzir localmente com
  `npm ci`, `npm run lint:polling`, `npm run test:guard`, `npm test`,
  `npx astro check` e `npm run build`.

## Limites da revisão

A prévia usa os SVGs oficiais, AppMobileDock e AppShellSidebar com os
metadados compartilhados. Mantém os quatro itens atuais e Conta no cabeçalho.
AppLayout exigiria sessão e leituras de perfil e assinaturas. Por isso a
moldura é local e Suporte, Glossário e Conta são destinos demonstrativos.

A prévia desliga as ações contextuais do chat na resolução dos módulos para
evitar a inicialização indireta de autenticação e PDF.
Até validar com Guilherme, o tablet mantém a dock abaixo de 1024 px.
Abas por produto, rótulos, organização da navegação, fixação da sidebar,
layout final e rotas públicas continuam em aberto.
