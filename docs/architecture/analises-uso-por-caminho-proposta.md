# Uso de análises por caminho (proposta técnica)

## Primeiro relatório: conclusões salvas

Preservar a fonte já registrada no Supabase, em vez de criar outro fluxo que salva os mesmos dados. A consulta candidata retorna `dia, caminho, concluidas`, uma linha por dia civil de São Paulo e caminho: harmonização (`dia_a_dia`), artístico, bebê, gratuita, outro e sem classificação. Para `nome_social`, consultar somente `frequencias_numeros.perfilChat.motivo` via SQL: o mesmo produto pode cobrir os três caminhos. Motivos legados `carreira` e `recomeco` pertencem à harmonização. Não inferir a partir de nome ou status de cobrança.

- Filtro: análise `complete` com `completed_at` dentro do período (fim exclusivo); perfis de usuário existentes, nem admin nem `is_test`. Essa filtragem não reconstrói alterações históricas do perfil nem detecta um teste sem marcação. A análise gratuita sem cadastro só aparece aqui se tiver sido materializada em `analyses`; não somar `free_analyses_leads` sem reconciliar duplicidade e significado.
- Unidade: ID de análise persistida, uma linha de origem por análise. Várias análises da mesma pessoa são eventos diferentes. Reutilizar ou baixar de novo a mesma análise não aumenta o total. Dia sem linhas pode ser preenchido com zero pela interface; classificar à parte análise legada sem caminho e não usar a hora de criação em vez da hora de conclusão.
- Performance: prazo máximo de 366 dias, comparar `EXPLAIN` em TESTE antes de sugerir índice; dados brutos não saem do Supabase.
- Acesso: RPC invoker restrita à service role, sem acesso por anon/authenticated. Uma futura rota do painel deve passar pelo guard admin existente antes de usar a credencial de servidor. Nunca oferecer PII ou contagem pública de grupos pequenos. Guardar a UI no painel privado; nenhuma mudança de interface incluída nesta proposta.
- A consulta ainda não é uma migration. Antes de aplicar, fazer aceitação hospedada em TESTE com fixtures e limpeza, confirmar papel admin e janela civil, e aprovar separadamente o rollout. Cobertura local usa PostgreSQL PGlite, não um parser substituto.

## Funil opcional: intenção e abandono

Separar em PostHog os estágios `escolheu` (botão ou entrada automática identificados por enum), `iniciou` (primeira resposta válida processada), `viu resultado` (primeira resposta útil de dados) e `salvou` (artefato persistido). `chat_completed` atual significa fim da coleta, não prova de que as sugestões artísticas/bebê retornaram. `purchase` continua só como marco comercial do Stripe/Webhook; não mede uso.

Para novos eventos, caminho fechado explícito a partir do estado canônico, não inferido da aba. Medir 1 vez por conversa/etapa/caminho em vez de gerar evento por clique, retry ou histórico restaurado. Não emitir em demo, preview, conta admin/teste ou antes de consentimento. Não mandar nome, documento, nascimento, texto ou ID de análise. Nenhuma coleta ou painel PostHog externo faz parte desta proposta inicial, e os eventos de hoje não permitem extrapolar escolha como uso.
