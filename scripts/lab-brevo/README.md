# DEV-388, DEV-389 e DEV-390 · proposta para Farofa

Base local de homologação `1a6dc9b3fafc20c64f7d838c5add544e43041a3a`, com #382 `633c829f` e #248 incorporado. Apenas laboratório, sem importação no n8n, alteração de app ou backfill. Descartar a worktree reverte o ensaio.

## Diferenças propostas para o TESTE v2

Leitura de configuração de `cy3bC1oNuv2bl2OQ` inativo, revisão `f7578223-702a-434a-91f7-d59ac2729414`. Nenhuma execução consultada.

| Ponto atual | Mudança a homologar em cópia segregada |
| --- | --- |
| Validar e decidir rota aceita evento ausente e usa hora de entrega se a data falhar | Exigir evento e envelope explícitos. Para a análise pública, cruzar payload com prova pelo ID, e-mail exato com alias, true booleano, origem, versão e instante ISO com fuso. Ver docs/architecture/dev389-prova-aceite-publico.md. Sem prova, ignorar marketing. Manter instante na fonte e enviar só o dia UTC em OPT_IN_DATA. |
| Cadastro e compra podem escrever OPT_IN se vier true | Nos três eventos data, permitir só projeção operacional. Nem false de cadastro revoga, nem compra concede. Estorno não escreve consentimento. Preservar descadastro, blacklist e preferências. |
| Responder 200 precede Rota, erros seguem para alerta | Autenticar e validar, persistir tarefa única antes do 202. Falha de persistência deve retornar erro. Consumidor serial por contato com nova leitura, repetição de escrita idempotente após 1 e 2 segundos no lab e revisão após terceira falha. |
| Upserts acrescentam 21 ou 9 | Consultar estado comercial vigente para todos os produtos, inclusive outra vigência. Aplicar ESTAGIO e incluir o destino, desvincular a lista oposta e conferir ambas. Preservar as demais. Sem leitura confiável não alterar. |
| Lista 7 → DOI template 9 → inclusão na 16 | Simular só a 7. Revalidar supressão antes de escrever. Não repetir DOI se o resultado for incerto. Exigir confirmação específica por produto e ausência explícita de supressão para elegibilidade. Nem 21/9, nem temperatura ou score concedem permissão. |

## Prova reproduzível

Node 24.22.3 com dependências do lockfile e tsx disponível. Na raiz, em Bash, usar

```bash
tsx --experimental-test-module-mocks --test scripts/lab-brevo/receptor.test.mjs src/pages/api/teste-bloqueio{-,.}consent.test.ts src/backend/marketing/*.test.ts src/backend/notifications/{lead-events,free-analysis-payload,notify}.test.ts
```

45 passaram, 7 novos. POST /api/teste-bloqueio com preflight real e integrações simuladas verifica endereço, horário e fluxo transacional. Em prova separada, o transporte real do produtor tem fetch interceptado e entrega os quatro envelopes ao receptor. O teste existente de cadastro usa loopback. Banco SQLite temporário reaberto entre tentativas, contato e acesso em memória. O acesso fica intacto. reconcile só conta diferenças de lista e estágio ou leitura incerta. Nenhuma chamada externa de negócio.

## Limites para aceite

- Um banco por contato fictício e um consumidor. Os eventos operacionais não trazem ID de negócio nem ordem. A revisão crescente por contato é uma hipótese da fonte simulada. Uma notificação apenas solicita projetar a revisão vigente. Duplicatas na mesma revisão convergem. Revisões superadas são descartadas. Validar fonte, autorização, vínculo de identidade, concorrência e ordenação com Farofa antes de implementar no TESTE.
- Sem chegada ao receptor, inclusive falha antes do recibo, não há retentativa garantida pelo produtor. Comparar periodicamente fonte e destino em leitura, inclusive se a notificação mais nova se perder. Reparo e histórico dos 170 exigem autorização separada.
- Prova limitada ao formulário público v1. Origem autenticada requer vínculo próprio antes de liberar. Validar retenção, schema, supressões, semântica de remoção nas listas, limites e erros parciais do provedor e consentimento por produto em sandbox dedicado. O lab não cobre gravação real, DOI, disparos, seleção semanal, score ou automação. Sem aceite ao vivo. Não ativar o workflow compartilhado.
