### Revisão das leituras SQL antes de ativar

A migration 20261214145240 atualiza a autorização de consumo de cota vinculada a uma assinatura. Validar a definição instalada, privilégios e comportamento por token antes de qualquer rollout. A revogação por reembolso pode coexistir com vencimento antecipado por substituição, fim natural e revogação administrativa.

Outros consumidores no histórico de migrations consultam vencimento ou refunded_at diretamente. Suas definições instaladas e respectivos chamadores precisam ser reconciliados antes do rollout.

| Consumidor | Impacto da leitura antiga |
| --- | --- |
| public.subscription_is_active, public.user_status | Função computada via PostgREST e filtro administrativo de plano ativo podem exibir acesso ativo durante o bloqueio. |
| public.redeem_access_trial | Um período bloqueado pode impedir o resgate legítimo de um código. |
| support_faq.support_lookup_contact, mcp_admin.get_lead_status, mcp_admin.get_lead_360 e métricas administrativas | Atendimento pode informar acesso ativo ou reportar valores de reembolso desatualizados. |
| public.reserve_access_coupon | A elegibilidade de novo comprador usa refunded_at como histórico. Definir a regra comercial para estorno integral revertido antes de alterar a função. |
| nm_ops_alerts.incidents e views de vendas | As métricas podem incluir ou omitir compras em reconciliação. Validar o significado financeiro e o acesso de operadores. |

A migration 003 escolhe o período de maior vencimento na view user_status. Apenas alterar uma flag no resultado pode esconder outro período legítimo. Conferir seleção, permissões e escopo de produto nas versões instaladas. Os ensaios locais do fluxo de pagamento não validam os relatórios, o serviço de suporte nem a elegibilidade de cupons.
