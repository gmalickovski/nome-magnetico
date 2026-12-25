# DEV-476 · Leitores de assinatura

Base auditada em `6b7ab26e`, com #309, #314 e #313 integrados em `dc8dd1b1`. As origens abaixo são as definições do histórico Git. A instalação hospedada ainda requer comparação de catálogo.

## Alterações de acesso

A migration adicional [20261225010000](../../../supabase/migrations/20261225010000_dev476_refund_readers.sql) vem depois de 20261214213500. Nenhuma das quatro anteriores muda. `refund_blocked IS NOT TRUE` preserva o legado nulo. `refunded_at` continua sendo uma revogação independente. Início inclusivo, término exclusivo. Os dois lookups que historicamente permitem término nulo conservam esse tratamento, assim como o token vinculado.

| Leitor | Última definição antes desta revisão | Comportamento verificado |
| --- | --- | --- |
| `public.subscription_is_active` | 001, caminho de busca fixado na 051 | O cálculo por linha ignora compras futuras, expiradas, bloqueadas e revogadas. |
| `public.user_status` | 003, produto renomeado na 005, invoker na 20261108191009 | Antes a view só buscava o nome antigo. O plano principal aceita `nome_social` e o nome legado. Filtra antes de ordenar por vencimento e ID. Um bloqueio longo não esconde outra compra curta. Mantém uma linha por perfil e RLS do chamador. Sem plano válido, os campos da assinatura ficam nulos. |
| `public.redeem_access_trial` | 20261109000041 | Só produto vigente da mesma conta entra em `v_active`. Mantidos locks, controle de uso, escopo do código e exclusividade do backend. |
| `support_faq.support_lookup_contact` | 033 | Restringe a assinatura ao perfil canônico devolvido pelo lookup, inclusive em colisão de e-mails normalizados. Mantém o escopo multiproduto. O handler de suporte do #314 continua específico de Nome Social. |
| `mcp_admin.get_lead_status`, `get_lead_360` | 053 substitui 044 e 045 | Mesma escolha de perfil por criação e ID. O 360 mantém histórico, corrige `is_active`, contagem e `is_subscriber`. Sem mudança financeira ou de consentimento. |
| `client_mcp.verify_client_access` | 046 → 20261214145240 → 20261214151631 | Exige titular e início válidos na própria compra vinculada. Não troca o vínculo por outra compra. Preserva tokens sem vínculo, locks de token/assinatura, saldo, expiração e revogação. |

A migration exige a view invoker e os locks da DEV-478. Recria as funções existentes por assinatura, alterando apenas trechos com a quantidade de ocorrências esperada. Divergência nesses trechos ou segunda aplicação aborta a transação. Essa guarda não compara o corpo inteiro. Antes de qualquer janela autorizada, comparar `pg_get_functiondef`, `pg_get_viewdef`, owners, grants, políticas, configuração e versões instaladas. Suspender diante de drift. Não reaplicar a versão de cota instalada em TESTE.

## Ensaio reproduzível

Use **exclusivamente um cluster local descartável** PostgreSQL 17, sem TCP, socket privado `/tmp/dev476pg`, porta 55476 e superusuário local `localtest`. O ensaio cria roles nesse cluster e ajusta a role local service_role para BYPASSRLS. Cria um banco com nome aleatório e o descarta ao terminar. Use Node 24, pg 8 no NODE_PATH, dependências instaladas em nm-client-mcp e um binário local do PostgREST. Na raiz do projeto execute

```sh
npm --prefix nm-client-mcp run build
POSTGREST_BIN=/caminho/local/postgrest node docs/snippets/dev476-reconciliation/readers.cjs
```

Sem POSTGREST_BIN roda só SQL. [Esquema reduzido](reader-schema.sql), [casos SQL](readers.cjs) e [transporte HTTP](reader-http.cjs). O ensaio extrai os corpos históricos, instala o módulo 046 e as quatro migrations no banco novo, reproduz os falsos positivos antes da correção e testa a nova versão. Compara OID, dono, ACL, SECURITY DEFINER, configuração das funções e privilégios da view. Exercita os bots sem leitura direta das assinaturas.

Com PostgreSQL 17.9 e PostgREST 16.8, as consultas anon/authenticated às duas tabelas de reembolso e às RPCs de reconciliação e trial retornaram 401/403 e SQLSTATE 42501. A conta autenticada só viu seu perfil e a coluna computada acompanhou a transição. service_role leu estado e aplicou integral e falha pela RPC, sem INSERT direto em refund_state. As três roles não executam a RPC do cliente MCP neste catálogo.

O servidor compilado e o cliente SDK usam SSE e POST reais em loopback. Uma camada local remove o prefixo Supabase `/rest/v1`. A resposta do app para score é simulada com conferência HMAC e titular. O transporte recusa titular divergente e período futuro. Abrir duas sessões não debita. Bloquear a assinatura após conexão impede acesso sem chamar o app. Após reversão, duas chamadas disputam uma unidade, com um resultado, um débito, uma auditoria de sucesso e 429 ao reconectar sem saldo.

**Limite hospedado.** O teste emite JWTs efêmeros locais e simula as políticas de titular. O cliente atual lê `SUPABASE_ANON_KEY`, mas a role anon não executa a RPC de 046. A fixture fornece nesse campo um JWT local restrito de `nm_client_mcp_bot` e expõe o schema apenas em loopback. Confirmar em Infra o caminho privado para o schema, identidade efetiva e permissões próprias do serviço. Não abrir acesso público, ampliar grants ou entregar credencial de bot ao navegador. O ensaio não comprova gateway, JWT ou políticas do Supabase hospedado.

## Decisões comerciais pendentes

| Consumidor | Evidência e proposta para decisão |
| --- | --- |
| `public.reserve_access_coupon` | 20261207190200 substitui 20261122231848. O histórico verifica `refunded_at IS NULL`. A pré-validação em prices.ts voltou à mesma condição da main. A fixture executa a reserva real e recusa novo cliente no integral e após falha, aceitando o controle sem compra. Decidir se o integral deve restaurar elegibilidade e como tratar uso intermediário antes de mudar ambas as camadas. |
| `public.ops_dashboard_sales` | 20261207210000 substitui 20261207194500. A venda de 9.800 centavos permanece no total sob bloqueio e após reversão. Separar bruto, estornos e líquidos por data do evento exige regra aprovada. |
| `mcp_admin.get_funil_metrics` (045), total pago do 360 (053), `stripe-resumo.ts` e `getCouponUsage` | Os relatórios usam histórico financeiro. O 360 conserva 9.800 centavos com zero direitos ativos. O resumo de Stripe acopla a quantidade de assinaturas ao MRR estimado e ainda pode incluir a compra bloqueada. Não usar esses indicadores para autorizar acesso. Decidir se o MRR acompanha vigência ou eventos financeiros antes de separar indicadores. |
| `nm_ops_alerts.incidents` | 20261109025428. A fixture executa a view e observa um alerta de compra sem análise após 24 h mesmo bloqueada. Definir com operação se deve suprimir ou classificar separadamente em revisão. Sem mudança na DEV-248. |

## Reversão

Antes de uma promoção autorizada, guardar os corpos e ACL efetivos. Em erro durante a transação, fazer rollback e conferir o catálogo. Após uso, pausar pedidos, consumo e eventos com retenção para replay. Preservar os bloqueios, reservas, recibos, vínculo e a cota. Corrigir adiante ou restaurar definições previamente verificadas apenas quando nenhuma conta puder voltar a receber acesso indevido. Não apagar estado de reembolso nem restaurar o leitor anterior à DEV-478.
