# Admin: consumo de IA (DEV-470)

Rota privada no host administrativo: `/uso-ia` (implementação `/ops/uso-ia`) (“Uso de IA”). O guard da equipe autoriza antes da consulta e a resposta não usa cache compartilhado. A migration adiciona índice de data e RPC de janela civil de São Paulo, com máximo de 31 dias, executável só pela service role. O retorno é um JSON único (não está sujeito a truncamento pelo limite de linhas do PostgREST), com dia/provedor/modelo/tarefa e contadores agregados. Não há prompts, identificadores de usuários/análises, polling ou consulta a provedor.

## Configuração server-side

- `OPS_AI_PRICE_BOOK_JSON`: catálogo aprovado em USD/1M tokens, com `version`, `source` (HTTPS), `asOf` (data ISO não futura) e `usdPerMillion`, onde cada chave é `provedor/modelo` em minúsculas e cada valor é `{input, output}`. Use revisão aplicável ao mês e modelos realmente registrados. O valor não vem da fatura.
- USD é o valor principal. BRL é uma aproximação pela média aritmética das três últimas PTAX de venda em dias distintos, consultadas diretamente no [Banco Central](https://dadosabertos.bcb.gov.br/dataset/dolar-americano-usd-todos-os-boletins-diarios), com janela de 14 dias e cache em memória de uma hora (um minuto em caso de indisponibilidade). Sem três observações válidas ou com falha da fonte, preserva USD e não inventa BRL. Não há polling, nem dados de clientes/consumo na consulta externa. Sem catálogo aprovado, não mostra estimativa monetária.
- A cobertura de custo é chamadas precificadas / chamadas registradas. Tokens ausentes ou parciais, taxas ausentes e modelos desconhecidos não viram custo zero. Dia sem registro não prova consumo zero. O cálculo realizado no mês é uma estimativa dos registros cobertos, não uma fatura (não integrada).
- Para a previsão, usar pelo menos três dias civis encerrados, chamadas registradas e cobertura integral dos registros encerrados; excluir o dia atual. A previsão é pro rata, não inclui contratos fixos, taxas, cache, créditos ou consumo ausente da aplicação.

## Verificação

`node --test scripts/sql/ops-ai-usage-by-day.test.mjs` com o módulo descartável PGlite disponível (opcionalmente `PGLITE_MODULE` apontando para ele). Mais de 1.000 grupos, mês/fuso, aliases, cobertura de tokens, ACL negativa. Testes TypeScript de cálculo via `test:extra`. Não aplicar migration remota junto de deploy não relacionado.
