# Servidor MCP de Clientes e Parceiros do Nome Magnético (`nm-client-mcp`)

Este documento descreve a arquitetura, modelo de segurança, regras de compliance e guia de uso do **servidor MCP voltado para clientes e parceiros (`nm-client-mcp`)**, implementado na issue [DEV-208](https://linear.app/studio-mlk/issue/DEV-208/mcp-de-geracao-de-nomes-para-clientesparceiros-futuro).

---

## 1. Visão Geral e Arquitetura

O `nm-client-mcp` é um serviço isolado em Node.js (TypeScript) que implementa a especificação oficial Model Context Protocol (MCP) com transporte HTTP Streamable (Server-Sent Events / SSE).

Seu objetivo é permitir que agentes de atendimento ao cliente (como o bot de Suporte) e integrações de parceiros autorizados prestem assistência a **usuários compradores com assinatura ou compra ativa** (explicar pontuação, reavaliar candidatos a nome social e fornecer orientações de assinatura), com controle estrito de cota e isolamento absoluto de ferramentas administrativas.

```text
Agente de Suporte / Integração Parceiro
         │  (Bearer Token do Cliente/Compra)
         ▼
  [nm-client-mcp :8766] (127.0.0.1)
   ├── Rate Limiter & Token Auth (SHA-256)
   ├── Verificação de Cota e Assinatura Ativa ──► [client_mcp.verify_client_access]
   ├── Auditoria Append-Only ──────────────────► [client_mcp.mcp_client_audit]
   └── Execução Sanitizada ────────────────────► [POST /api/internal/client-mcp/*] (HMAC-SHA256) ──► App Principal
                                                       │
                                                       ▼
                                            Higienização e Compliance:
                                            - Zero pesos crus / fórmulas
                                            - Zero dados médicos / saúde
                                            - Zero menções a provedores de IA
                                            - "Tensão Vibracional" (nunca "incompatível")
                                            - Aviso Legal Obrigatório
```

### Premissas de Isolamento e Segurança
1. **Porta e Processo Independentes:** O `nm-client-mcp` escuta estritamente em `127.0.0.1:8766` (o MCP administrativo `nm-mcp` opera em `127.0.0.1:8765`).
2. **Zero Ferramentas Administrativas:** O cliente MCP não possui acesso nem carrega qualquer ferramenta de gestão interna (sem Stripe, sem lista de leads, sem reprocessamento de lote, sem cupons).
3. **Sem Acesso Direto de Escrita no Banco:** Toda alteração de estado e consulta é intermediada por RPC seguro no Postgres (`client_mcp.verify_client_access`) e endpoints Astro internos autenticados por HMAC-SHA256 (`/api/internal/client-mcp/*`).
4. **Validação de Assinatura Ativa:** Nenhuma consulta ou geração é realizada para usuários sem compra válida (`ends_at > now()`, `refunded_at IS NULL` e `refund_blocked IS NOT TRUE`).
5. **Cota Atômica por Compra:** Cada token possui limite de utilizações debitado atomicamente na transação da RPC. Com saldo esgotado, uma nova conexão SSE recebe HTTP 429. Em sessão aberta, a ferramenta devolve erro de cota pelo canal MCP.

---

## 2. Regras Rígidas de Compliance e Higienização

O serviço aplica uma camada obrigatória de sanitização (`src/backend/client-mcp/sanitize.ts` e `nm-client-mcp/src/utils/sanitize.ts`):

1. **Proteção de Propriedade Intelectual (Fórmulas e Pesos):**
   - É estritamente proibido expor tabelas de dedução de pontos, pesos de bloqueios, penalidades de arcanos ou multiplicadores do algoritmo.
   - O cliente recebe apenas a pontuação final (0 a 100) e o nível de harmonia (`N5` a `N1`).
2. **Proteção de Saúde e Diagnósticos Médicos:**
   - Nenhum campo de `aspectoSaude`, correlações com órgãos ou alertas médicos da tradição cabalística é retornado ao cliente.
3. **Neutralidade de Infraestrutura:**
   - Nenhuma menção a provedores de inteligência artificial (Anthropic, Claude, Groq, OpenAI) ou menções ao Studio MLK é permitida nas saídas voltadas ao cliente.
4. **Linguagem Harmoniosa do Produto:**
   - O termo "incompatível" nunca é exibido ao cliente; substitui-se obrigatoriamente por **"Tensão Vibracional"**.
5. **Aviso Legal Obrigatório:**
   - Toda e qualquer resposta das ferramentas do cliente MCP inclui a seguinte declaração institucional:
   > *"Aviso Legal: O cálculo numerológico baseia-se em critérios formais e objetivos de harmonização de nomes. As interpretações têm finalidade de autoconhecimento e planejamento pessoal/profissional, não substituindo orientação médica, psicológica ou jurídica."*

---

## 3. Modelo de Banco de Dados (`046_client_mcp.sql`)

A infraestrutura no Supabase utiliza o schema isolado `client_mcp` com a role restrita `nm_client_mcp_bot` (`NOLOGIN`, `NOINHERIT`):

### Tabela `client_mcp.client_tokens`
- `id`: UUID da chave.
- `user_id`: Referência ao usuário comprador (`auth.users`).
- `subscription_id`: Referência à assinatura/compra ativa (`public.subscriptions`).
- `token_hash`: Hash SHA-256 do token do cliente (tokens em texto puro nunca são persistidos).
- `quota_limit`: Total de operações permitidas pelo plano/compra.
- `used_count`: Total de operações já consumidas.
- `expires_at`: Data limite de validade do token (alinhada à validade da compra).

### Função RPC `client_mcp.verify_client_access`
Executa em nível transacional no banco:
- Valida o hash do token.
- Verifica se a assinatura vinculada ainda é válida (`ends_at > now()`, `refunded_at IS NULL` e `refund_blocked IS NOT TRUE`).
- Confirma se a cota não foi excedida (`used_count + p_cost <= quota_limit`).
- Serializa por token e incrementa atomicamente `used_count`. A auditoria é uma operação separada do servidor MCP.

### DEV-478 · Unidade de consumo e teste HTTP

A conexão SSE, a reconexão e a inicialização do protocolo consultam a autorização sem consumir saldo. Cada uma das três ferramentas exige uma unidade por resultado autorizado. Após validação dos parâmetros e limite de frequência, o servidor consulta o saldo com custo zero, executa a leitura ou cálculo local e exige novo sucesso da RPC com custo um antes de liberar a resposta. Valida identidade e vínculo da sessão nas duas etapas. O saldo do token não é reiniciado por reembolso ou restauração.

Duas leituras simultâneas podem calcular em paralelo. Só uma pode liberar resultado com a última unidade. Este modelo exige operações internas sem efeitos colaterais nem custos externos. Uma futura integração paga ou com escrita exigirá reserva durável antes da execução. O contrato não tem chave idempotente por chamada. Uma nova invocação válida pode consumir outra unidade. Se a conexão cair depois do commit, o débito pode persistir sem entrega ao cliente. Não repetir automaticamente diante de resultado incerto.

Para reproduzir em ambiente descartável, usar PostgreSQL com as tabelas sintéticas, migration 046 e revisões de DEV-476/478 na ordem do [roteiro](../snippets/dev476-reconciliation/README.md). Servir o PostgREST somente em loopback, com papel restrito do bot para o serviço e acesso separado do app à base fictícia. A API hospedada de TESTE retornou PGRST106 para o esquema privado. Não expor o esquema privado na API pública nem conceder a função a anon. Antes de homologar no ambiente hospedado é necessário um caminho privado aprovado para o papel do bot, incluindo auditoria.

1. Abrir duas conexões `GET /sse` e inicializar o MCP em cada endpoint recebido. Com 4 de 5 unidades usadas, confirmar que o contador permanece em 4. Entrada inválida e análise inexistente também devem preservar o saldo.
2. Disputar a última unidade com dois `tools/call` para `consultar_score_comprador`. Conferir os resultados pelo SSE. HTTP 202 no POST indica apenas o aceite da mensagem. Esperar um score e um erro de cota, contador 5 e HTTP 429 em nova conexão.
3. Em outra compra, testar bloqueio integral e falha atribuída com uma sessão já aberta. Conferir bloqueio independente, expiração e preservação do consumo. Simular rollback do débito e confirmar que nenhum resultado sai e nenhum consumo persiste.
4. Rodar `npm run test:client-mcp` e `npm --prefix nm-client-mcp run build` além da suíte do app. A CI padrão do app não cobre o subprojeto isolado.

### Tabela `client_mcp.mcp_client_audit`
- Registro append-only com `token_id`, `user_id`, `tool_name`, `cost`, `status` e timestamp.
- Não armazena dados sensíveis nem PII em texto não mascarado.

---

## 4. Ferramentas Disponíveis no Servidor

| Ferramenta | Descrição | Parâmetros |
|---|---|---|
| `consultar_score_comprador` | Consulta a pontuação de harmonização, nível vibracional e compatibilidade de uma análise ativa do comprador. | `{ analysisId?: string }` |
| `gerar_analise_social` | Reavalia ou gera novas opções de harmonização de nome social com base no nome original, data de nascimento e lista de nomes candidatos. Debita cota da compra. | `{ nomeCompleto: string, dataNascimento: string, nomesCandidatos?: string[] }` |
| `explicar_score` | Fornece explicação pedagógica do nível vibracional e orientações práticas para a assinatura do cliente, sem revelar detalhes matemáticos do cálculo. | `{ score: number }` |

---

## 5. Endpoints Internos do App (`/api/internal/client-mcp/*`)

Os endpoints Astro que fornecem a computação numerológica são protegidos com autenticação **HMAC-SHA256**:

- `POST /api/internal/client-mcp/score`: Valida a assinatura do usuário e devolve o score higienizado com o aviso legal.
- `POST /api/internal/client-mcp/generate`: Executa `analisarNomesSocial`, formata os candidatos válidos e higieniza todas as propriedades antes de responder.
- `POST /api/internal/client-mcp/explain`: Retorna a interpretação descritiva do nível harmônico e as boas práticas de assinatura.

Cabeçalhos exigidos:
- `X-Internal-Signature`: `sha256=<hex>`
- `X-Internal-Timestamp`: Epoch em milissegundos (janela de tolerância de 5 minutos contra replay attacks).

---

## 6. Como Rodar e Testar Localmente

### Testes Unitários de Isolamento e Conformidade
```bash
# Executa todos os testes do client MCP (Auth, Quota, Isolation e Sanitização)
npm --prefix nm-client-mcp test

# Executa os testes de integração dos endpoints internos no app Astro
npm test -- src/pages/api/internal/client-mcp/client-endpoints.test.ts
```

### Inicialização do Servidor
```bash
# Compilar TypeScript
npm --prefix nm-client-mcp run build

# Executar serviço
npm --prefix nm-client-mcp start
```

O servidor iniciará em `http://127.0.0.1:8766/sse` aguardando requisições SSE com cabeçalho `Authorization: Bearer <client_token>`.
