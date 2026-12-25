# Contratos de conta em TESTE · DEV-511, DEV-526 e DEV-525

Recorte de [Área do cliente](area-do-cliente-navegacao.md) e da
[decisão de 20/12](https://app.notion.com/p/43ae245f84b581c38a59d531c422188c).
Executar `npm run test:profile`. Nenhuma rota importa estes módulos.

## Leitura e entrada

`resolveEntry` recebe sessão verificada, titular do recurso, fonte do servidor,
intenção validada e relógio em milissegundos UTC. Sem titular correspondente
nega antes da consulta. Sem opt-in devolve o fluxo legado sem buscar direitos.
Falhas da fonte devem interromper a operação. Não aceitar grants, flags, dono
ou intenção de compra do navegador sem validação no servidor.

A fonte entrega apenas registros do titular. Cada janela de Harmonização
representa um período de 30 dias, inclusive em renovação. Ciclo usa o fim
exclusivo do período vigente. Cada edição do Mapa possui direito permanente
à biblioteca e ao PDF enquanto válido. Pausa, cancelamento e estorno aqui são
**revogações já efetivadas**. A interpretação de pagamentos e estornos fica
no #309. Preservar o adaptador legado por análise e por operação para histórico
e PDF, inclusive V1. Revalidar titular, recurso, edição e autorização a cada
leitura ou download. O destino lógico não concede uma sessão nem assina URLs.

| Fixture pessoal | Entrada comum | Ordem dos ativos |
| --- | --- | --- |
| Nenhum | Hub com destaque da Essência | — |
| Ciclo | Ciclo | Ciclo |
| Harmonização | Harmonização | Harmonização |
| Mapa | Mapa | Mapa |
| Ciclo e Harmonização | Hub | Ciclo, Harmonização |
| Ciclo e Mapa | Hub | Ciclo, Mapa |
| Harmonização e Mapa | Hub | Harmonização, Mapa |
| Todos | Hub | Ciclo, Harmonização, Mapa |

Em simulação, Pro sozinho abre o ambiente profissional. Ambos oferecem
escolha no login e troca. Um link autorizado tem destino próprio. Uma
intenção passiva não inicia compra. Preservar a distinção de pré-compra e
retomada concluída de `src/frontend/lib/utm.ts` e `src/pages/app/index.astro:60-68`.
Aplicar entrada automática uma vez no login. Início, logo, reload e histórico
do navegador devem resolver o destino solicitado sem repetir o login.

## Escritas a reconciliar antes da integração

Inventário da main em 6b7ab26. O par atual vive em
`profiles.birth_name` e `profiles.birth_date`.

- `src/pages/app/index.astro:117-212` busca o lead mais recente por e-mail
  quando falta análise gratuita, tenta criar a análise e atualiza o perfil
  sem conferir divergência. A gravação não depende do sucesso da inserção.
- `src/frontend/components/app/chat/NomeSocialChat.tsx:824-830,1012` envia
  a confirmação para `src/pages/api/user/save-base-profile.ts`. O POST
  valida, converte a data e grava no titular autenticado. Também revisar
  `OnboardingNomeSocialModal.tsx:66` e `AvatarMenu.tsx:174` (configurações).
- `src/pages/api/auth/register.ts:137` recebe o par opcional no cadastro.
  `src/pages/api/analyze.ts:271-297` atualiza campos divergentes para
  nome_social ou análise gratuita, com exceção do fluxo Bebê.

`reviewProfile` simula um par salvo ou uma sugestão de lead do próprio
titular. Um adaptador futuro deve representar ausência total por null e
preservar pares incompletos para revisão. Perfil persistido não implica
confirmação. Abrir, cancelar e reabrir preservam o estado. Conflito impede
confirmação automática e substituição. Só a confirmação explícita do par
revisado sem conflito o projeta como confirmado. Nome em uso muda apenas a
lente, enquanto candidato e Bebê não geram transição. Manter esses dados
no servidor, fora de URL, logs e analytics.

Pendentes a precedência e identificação segura do lead, onboarding, trava,
canal e limites de correção. Não assumir prazo ou quantidade. Correção futura
exige controle de concorrência, nova versão do Mapa ao gerar e efeito apenas
prospectivo no Ciclo. Nenhum histórico ou PDF é reclassificado aqui.

## Limites e rollback

#380 cobre os caminhos da Harmonização atual. Cards e biblioteca multiproduto
seguem na DEV-514, navegação e layout na DEV-524. Faltam integração com
sessão e fontes reais, validação de downloads, snapshots e QA visual.
Descartar a branch ou reverter o commit. Não há migração, flag de ambiente
ou configuração externa para desfazer.
