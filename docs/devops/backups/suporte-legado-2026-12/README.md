# DEV-431 · Inventário de recuperação do suporte legado

## Recuperação rápida em caso de perda comprovada de entrada

Em 07/12/2026, os três workflows da tabela foram despublicados e o gatilho de leitura do Gmail foi removido. O legado está inativo. Durante as 24 horas de vigia, conferir a continuidade das entradas no Zoho e as contagens de confirmações TKT e de páginas novas no Notion. Diante de uma divergência, reconciliar a entrada pelo identificador da mensagem e pelo protocolo existente antes de considerar qualquer replay.

Se a reconciliação comprovar perda de entrada e o responsável autorizar o rollback, identificar o canal afetado e conferir se outro caminho já processa a mesma mensagem. Para o n8n, usar o histórico nativo do workflow correspondente e a versão exata da tabela abaixo. Conferir o ID e os efeitos antes de republicar apenas o fluxo necessário. Preservar os chamados e o histórico de processamento.

Se a perda for na entrada de e-mail, conferir no projeto **Suporte NomeMag** se já existe um acionador equivalente. Somente se estiver ausente e for necessário recuperar essa entrada, recriar uma única vez o acionador confirmado: função `checkNewSupportEmails`, implantação **Teste**, baseado no tempo, a cada cinco minutos, com notificação de falha diária. Preservar a implantação Web App e o acionador de origem desconhecida. Conferir que a recuperação produziu uma única entrada antes de reconciliar as demais.

### Versões nativas anteriores à despublicação

O inventário parcial de 07/12/2026 registrou os seguintes `activeVersionId` enquanto os workflows estavam publicados. A contagem de conexões considera cada destino de uma saída.

| Fluxo | Versão publicada | Nós | Conexões | SHA-256 do JSON saneado |
|---|---|---:|---:|---|
| Notion e Slack · cG2gg7ZzaCPwnBV3 | fb0dc9ad-cd6d-484d-8606-dfcfde9310ea | 16 | 16 | c4bc43a1b5058a70716407796d8a01fa927dab3bae1a3056ab6d3401dfe6fe36 |
| Reenvio da fila · 93dyDLT0jfhfg3Aw | b2c5baa9-0eae-4257-9b0d-a167a1069dc7 | 5 | 4 | 9d5ce03fd4bbeb7ad9ec0b33055fcdd84082eed1fc4732e3e465737df14bc8b0 |
| Webhook do formulário · q6XPRbg15kBHSTVT | 47214c06-8ef1-4eef-b0f6-e9cc6579c600 | 41 | 44 | 242c3f77cd5b0d14777f72afb4872120816bf32f191c935ad011a85604c5280c |

## O que pode ser recuperado

Os arquivos contêm a topologia no formato JSON de workflow do n8n, tipos e versões dos nós, posições, portas e parâmetros estáticos selecionados. Todos os nós da cópia estão desabilitados. Os nomes foram substituídos por identificadores locais. O saneamento removeu código, expressões, destinos, credenciais, identificadores de webhook, cabeçalhos, notas, dados fixados e exemplos de entrada. Estes arquivos permitem reconstruir e comparar a topologia. O histórico nativo guarda a lógica e os vínculos da versão publicada.

## Plano B se um workflow ou seu histórico estiver indisponível

Conferir o SHA-256 da cópia saneada e importá-la apenas em uma instância de ensaio isolada, como fluxo inativo, com todos os nós desabilitados. Comparar nós, portas e conexões com a tabela. O pacote recupera a topologia. Código, expressões, destinos e vínculos de credenciais foram removidos; a recuperação da lógica completa depende de uma fonte integral verificada. A validação deste inventário foi estrutural e local.

O pacote não inclui o código do Apps Script nem uma exportação de Notion Tickets. O projeto original do script permanece intacto e o Notion conserva o histórico. Guilherme dispensou novas exportações.

## Aceite dos canais Zoho

O #255 fica fora da v1.55.0, com publicação separada. Conferir o widget da fila padrão nas rotas pública e autenticada. Para o e-mail, confirmar o encaminhamento da caixa de suporte e, no teste autorizado, enviar uma mensagem com assunto exclusivo de uma caixa controlada. Verificar que chegou um único chamado na fila padrão Studio MLK. Responder pelo Zoho, conferir a entrega na caixa de teste e responder pela mesma conversa de e-mail. No Zoho, confirmar que a resposta entrou no mesmo ID de chamado e que nenhum segundo chamado foi aberto. Registrar o resultado na DEV-431 e manter a vigia e a reconciliação.
