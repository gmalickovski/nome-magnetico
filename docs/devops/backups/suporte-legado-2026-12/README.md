# DEV-431 · Inventário de recuperação do suporte legado

**Passo 4 parcial, 7 de dezembro de 2026.** O conector do n8n informou que os três fluxos estavam ativos. Cada JSON deriva da versão publicada identificada por `activeVersionId`. A contagem de conexões considera separadamente cada destino de uma saída.

| Fluxo | Versão publicada | Nós | Conexões | SHA-256 do JSON saneado |
|---|---|---:|---:|---|
| Notion e Slack · cG2gg7ZzaCPwnBV3 | fb0dc9ad-cd6d-484d-8606-dfcfde9310ea | 16 | 16 | c4bc43a1b5058a70716407796d8a01fa927dab3bae1a3056ab6d3401dfe6fe36 |
| Reenvio da fila · 93dyDLT0jfhfg3Aw | b2c5baa9-0eae-4257-9b0d-a167a1069dc7 | 5 | 4 | 9d5ce03fd4bbeb7ad9ec0b33055fcdd84082eed1fc4732e3e465737df14bc8b0 |
| Webhook do formulário · q6XPRbg15kBHSTVT | 47214c06-8ef1-4eef-b0f6-e9cc6579c600 | 41 | 44 | 242c3f77cd5b0d14777f72afb4872120816bf32f191c935ad011a85604c5280c |

## O que pode ser recuperado

Os arquivos contêm a topologia no formato JSON de workflow do n8n, tipos e versões dos nós, posições, portas e parâmetros estáticos selecionados. Todos os nós da cópia estão desabilitados. Os nomes foram substituídos por identificadores locais. O saneamento removeu código, expressões, destinos, credenciais, identificadores de webhook, cabeçalhos, notas, dados fixados e exemplos de entrada. Estes arquivos permitem reconstruir e comparar a topologia. A recuperação operacional exige também a lógica e os vínculos da versão publicada, conservados em um backup privado. O histórico da instância é a referência enquanto estiver disponível.

A validação local leu os três JSON, verificou campos permitidos, nomes únicos, destinos, portas, índices, marcação de fluxo inativo e hashes. A compatibilidade foi conferida na estrutura de importação. Não houve importação em instância nem execução para verificar comportamento.

## Pendências para completar o backup

- **n8n integral.** Falta um destino privado com acesso verificado para os responsáveis pelos três fluxos. O responsável deve confirmar os leitores, guardar cada versão publicada nesse destino, registrar seu hash lá e testar a leitura com a identidade de recuperação.
- **Apps Script.** O SOP identifica a integração que chama `/api/internal/support/ingest`. A busca por projetos Apps Script no Drive conectado da Studio MLK não retornou um projeto e o repositório não contém arquivo de fonte do Apps Script. O proprietário da caixa de suporte deve identificar o projeto exato e fornecer acesso de leitura ou exportá-lo diretamente ao destino privado. Conferir o endpoint no código fonte e inventariar os gatilhos por leitura. Preservar também o manifesto e separar valores privados das propriedades. Revisar cada arquivo antes de propor qualquer cópia saneada.
- **Notion Tickets.** A busca restrita a títulos localizou “Tickets”. A correspondência com a base operacional, os leitores efetivos e um destino privado de público igual ou mais restrito ainda precisam ser confirmados pelo responsável. Ele pode usar a exportação nativa em CSV ou Markdown, conferir hash, quantidade agregada e possibilidade de leitura dentro desse destino. Nenhum chamado foi aberto para montar este pacote.

## Roteiro de restauração para uso autorizado

1. Confirmar com o responsável a versão e o público do repositório privado. Conferir os hashes antes de recuperar os arquivos. Verificar os pré-requisitos de corte da DEV-431 e obter autorização separada para qualquer alteração.
2. Em uma instância isolada compatível, importar a cópia como novo fluxo inativo e manter os gatilhos desligados. Comparar nós, conexões e saídas com a tabela. Recuperar lógica e configurações a partir da versão integral verificada. Associar credenciais de teste pelo cofre e conferir os destinos antes de qualquer ensaio.
3. Para o Apps Script, restaurar os arquivos verificados em um projeto isolado, mantendo gatilhos desligados. Para Tickets, ler a exportação em espaço privado de ensaio com as mesmas restrições de acesso. Conferir estrutura e totais sem publicar conteúdo.
4. Registrar o resultado da revisão. Ativação, edição dos fluxos em serviço e mudanças de encaminhamento têm decisão própria no procedimento de corte.

O passo 5 continua condicionado ao teste real com CAPTCHA, à publicação autorizada do PR do widget, à troca validada do encaminhamento, ao backup completo e ao OK do Guilherme.
