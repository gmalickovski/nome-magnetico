# DEV-362 · Banco de textos da numerologia

**Situação:** desenho aprovado em 29/11/2026. Fases 1 a 3 prontas, incluídos os textos das telas e dos triângulos (seção 11), banco **somente no TESTE**. Produção não foi alterada.

## 1. Objetivo

Os textos de significado saem do código e vão para uma tabela, com versões por público e por tamanho. PDFs, painel lateral, páginas de resultado e e-mails buscam o texto de um lugar só.

**O banco guarda só texto.** Cálculo, regras das sugestões, pesos de afinidade, listas de nomes, avisos legais e textos de interface (botões, perguntas do chat, títulos de capa) continuam no código.

## 2. Tabela

`public.textos_numerologia`, uma linha por **categoria + chave + público**.

| Coluna | Tipo | Uso |
|---|---|---|
| `id` | uuid, PK | |
| `categoria` | text | ver a seção 3 |
| `chave` | text | o número (`6`, `11`, `55`, `444`) ou `geral` para a introdução de uma seção |
| `publico` | text | `geral`, `bebe` ou `artistico` |
| `titulo` | text | |
| `resumo` | text | versão curta: cards, painel e legenda da estrela |
| `texto` | text (Markdown simples) | versão completa: PDF |
| `blocos` | jsonb | partes com nome, quando o card tem mais de um trecho (seção 3) |
| `publicado` | boolean | só linhas publicadas chegam ao produto |
| `rascunho` | jsonb, nulo | edição ainda não publicada; o texto no ar não muda enquanto se edita |
| `versao` | integer | sobe a cada publicação |
| `origem` | text | controle interno (`codigo`, `novo`, `base_vibraweb`); nunca vai para o cliente |
| `atualizado_por` | uuid, FK `auth.users`, com índice | |
| `created_at`, `updated_at` | timestamptz | |

Único: `(categoria, chave, publico)`.

`public.textos_numerologia_historico`: `texto_id` (FK com índice), `versao`, `conteudo` (jsonb), `publicado_por`, `publicado_em`. É preenchida a cada publicação e permite voltar um texto à versão anterior.

**Acesso:** RLS ligado nas duas tabelas, sem política para `anon` e `authenticated`; `REVOKE ALL` para eles e `GRANT` só para `service_role`, como no `_TEMPLATE.sql`. O navegador nunca lê a tabela direto. A role `support_bot` não recebe acesso.

## 3. Categorias e origem atual no código

| Categoria | Chaves | Públicos | Hoje no código | `blocos` |
|---|---|---|---|---|
| `numero` | 1–9, 11, 22 | geral, bebe, artistico | `NUMERO_NOMES`, `NUMERO_PALAVRAS_CHAVE`, `NUMERO_VIBRACAO`, `QUALIDADE_NUMERO_BEBE`, `SIGNIFICADO_NUMERO_BEBE`, `NUMERO_NA_INFANCIA`, `QUALIDADE_ARTISTICA_POR_EXPRESSAO` | palavras-chave; bebê: infância, família |
| `destino` | 1–9, 11, 22 | geral, bebe, artistico | `DESTINO_DESC`, `DESTINO_TITULO`, `DESTINO_BEBE` | |
| `expressao` | 1–9, 11, 22 | os três | `EXPRESSAO_DESC`, `EXPRESSAO_BEBE` | bebê: como se expressa, como aprende, dicas |
| `motivacao` | 1–9, 11, 22 | os três | `MOTIVACAO_DESC`, `MOTIVACAO_BEBE` | bebê: o que move, como acolher, dicas |
| `impressao` | 1–9, 11, 22 | os três | `IMPRESSAO_DESC`, `IMPRESSAO_BEBE` | bebê: dica |
| `missao` | 1–9, 11, 22 | os três | `MISSAO_DESC`, `MISSAO_BEBE` | bebê: dica |
| `arquetipo` | 1–9, 11, 22 | os três | `archetypes.ts`, `archetype-summary.ts`, `ARQUETIPO_BEBE` e complemento, `ARQUETIPO_NO_PALCO` | geral: flui bem, pede atenção; bebê: floresce, carinho, brincar, como apoiar; artístico: presença, público, cuidado |
| `arcano` | 1–99 | geral, bebe (artistico quando houver) | `ARCANOS`, `ARCANO_BEBE` (só 1–9) | geral: desafio; bebê: tema, observar, como acolher, dom, base |
| `bloqueio` | 111–999 | geral, bebe | `BLOQUEIOS_MAP` | |
| `licao_carmica` | 1–9 | geral, bebe | `LICOES_CARMICAS`, `QUALIDADE_LICAO_BEBE` | |
| `tendencia_oculta` | as do motor | geral | `TENDENCIAS_OCULTAS` | |
| `debito_carmico` | 13, 14, 16, 19 | geral | `DEBITOS_CARMICOS_MAP` | |
| `fases_crescimento` | 1–9 | bebe | `FASES_BEBE` | bebê, infância, adolescência |
| `cores` | 1–9, 11, 22 | geral | `CORES_POR_EXPRESSAO` | lista de cor (nome e amostra) |
| `triangulo` | vida, pessoal, social, destino (anexos: sem vida) | os três | `leitura-telas.ts` | geral: empresa |

O formato de `blocos` é validado no servidor por categoria e público (Zod), tanto na carga quanto ao salvar.

As frases montadas pelo sistema (como o arcano do bebê cruzado com os cinco números) continuam no código; elas usam as palavras que vêm do banco.

## 4. Qual texto o produto usa

| Público pedido | Ordem de busca |
|---|---|
| `geral` | banco (geral) → reserva do código (geral) |
| `artistico` | banco (artistico) → banco (geral) → reserva do código |
| `bebe` | banco (bebe) → reserva do código **do bebê** → o bloco não aparece |

**No bebê, o texto adulto nunca entra no lugar do texto para os pais.** Um teste automático garante isso.

A **reserva do código** são os textos atuais, usados só se o banco não responder, como no glossário (DEV-307).

## 5. Como cada parte lê os textos

- **Servidor:** `src/backend/textos/textos-service.ts` monta um pacote por público, só com linhas publicadas, com cache de 10 minutos (erro: 30 segundos). Salvar no admin limpa o cache. Mesmo padrão de `glossary-service.ts`.
- **PDFs:** os pontos de entrada atualizam os textos antes de renderizar (ver a seção 9: a entrega por propriedade, prevista no desenho, foi trocada). Sem banco, vale a reserva. **A chave do cache de PDF inclui a versão dos textos.**
- **Páginas de resultado:** leem no servidor, pelo mesmo serviço.
- **Painel do chat:** o cálculo continua no navegador. Um endpoint `GET /api/textos?publico=bebe` devolve o pacote inteiro do público. **O pedido não leva nome, data nem número**, então a privacidade do caminho do bebê não muda. Uma chamada por sessão, sem repetição automática.
- **Acesso ao endpoint:** exige login. O texto completo (`texto` e `blocos`) só vai para quem tem assinatura ativa; sem assinatura, vão apenas `titulo` e `resumo`.
- **Landing:** os mockups continuam com textos de exemplo fixos.

## 6. Regras dos textos

Tamanhos sugeridos, em caracteres:

| Tipo | `resumo` | `texto` geral | `texto` bebê e artístico |
|---|---|---|---|
| Cinco números | até 200 | 900 a 1.600 | 500 a 900 |
| Arquétipo | até 200 | 600 a 1.000 | 400 a 700 |
| Arcano | até 200 | 400 a 700 | 350 a 600 |
| Demais | até 160 | 200 a 600 | 200 a 400 |

Os limites finais são ajustados depois de testar a diagramação.

Valem para todos, com verificação automática na carga e ao salvar:

- sem afirmações de saúde, corpo ou diagnóstico;
- sem citar curso, apostila, VibraWeb ou método;
- sem "incompatível" (usar "Tensão Vibracional") e sem radiestesia;
- só o Triângulo da Vida no texto de divulgação.

No bebê, também: falar com os pais, em tom de tendência; sem temas adultos nem palavras pesadas (a lista do teste cobre, por exemplo, depressão, tentação, libido e ciclo doloroso).

**Uso do VibraWeb:** serve de base e inspiração. Os textos longos dele falam com adultos, e alguns citam doenças, então cada texto é reescrito e revisado antes de publicar. Os textos de arcano dos dois sistemas vêm do mesmo material de curso nos trechos conferidos: **confirmar o direito de uso desse material** antes de ampliar o que é publicado.

## 7. Fases

| Fase | Entrega | Como se prova |
|---|---|---|
| 1 | Migração no **TESTE** e carga dos textos atuais, sem mudar nenhuma palavra | teste de igualdade: cada texto do banco é igual ao do código |
| 2 | Serviço no servidor; PDFs e páginas de resultado leem do pacote | o texto extraído de cada PDF é igual antes e depois |
| 3 | Painéis do chat pelo endpoint | testes do endpoint (login, assinatura, bebê sem texto adulto) e conferência na tela |
| Produção | Publicar as fases 1 a 3, sem mudança visível | OK explícito, backup pelo Infra, migração e carga, depois a tag |
| 4 | Escrever os textos novos: cinco números (geral, bebê e artístico), arquétipos, arcanos 1–22 e depois 23–99 | revisão do dono do método por lote; publicação só do que foi aprovado |
| 5 | Tela `/textos` no admin | editar, ver o rascunho, publicar e voltar versão |

Até a tela do admin existir, a edição segue o procedimento do glossário (`docs/sops/glossario-edicao.md`): por agente, no banco.

**Cópia do TESTE para a produção:** script que compara por categoria, chave e público, mostra as diferenças e não sobrescreve sem aviso uma edição mais nova feita na produção.

**Volta atrás:** nas fases 1 a 3, reverter o código basta, porque a tabela é nova e a reserva continua no código. Um texto publicado com erro volta pelo histórico.

## 8. Fase 1 · o que foi entregue

- Migração `20261129191029_dev362_textos_numerologia.sql`, aplicada no TESTE (`kbqrkkltjvmxomrgsrbc`).
- `src/backend/textos/`: tipos, formato de `blocos` por categoria e público, regras de conteúdo e o catálogo com os textos do código (a futura reserva).
- `scripts/textos-sync.mts`: carga que só insere o que falta e conferência campo a campo. Só aceita o TESTE.
- **341 textos carregados, 0 diferença** em relação ao código; 341 registros no histórico.
- Acesso conferido: `anon`, `authenticated` e `support_bot` não leem. `service_role` não apaga textos nem altera o histórico.
- Versão conferida em transação desfeita: salvar rascunho não muda a versão; mudar o texto publicado sobe a versão e grava no histórico. O verificador de segurança do Supabase não apontou nada nas tabelas novas.

Conferir de novo (com o `.env` do cofre TESTE):

```powershell
npx tsx --env-file=.env scripts/textos-sync.mts --verificar
```

Enquanto a fase 2 não sair, **o produto ainda lê o código**. Uma mudança de texto no código precisa ser repetida no banco; a conferência acima mostra a diferença, e a carga não sobrescreve.

### Regras de conteúdo: avisos nos textos atuais

Os textos foram copiados sem mudança. Três ficam para a revisão editorial (`npx tsx scripts/textos-sync.mts --revisao`):

| Texto | Aviso |
|---|---|
| `missao/6/geral` | usa "saúde" (em "saúde da alma") |
| `arcano/18/geral` | cita depressão |
| `bloqueio/111/geral` | usa "impotente" |

Os textos do bebê passam em todas as regras. Encaminhar a "um profissional de saúde" não conta como afirmação de saúde.

## 9. Fase 2 · o que foi entregue

**Mudança em relação ao desenho:** em vez de passar um pacote como propriedade para cada componente, o servidor aplica os textos publicados sobre os mapas que PDFs, páginas e funções auxiliares já leem (`aplicar-textos.ts`). Os textos são iguais para todas as pessoas; a troca é síncrona e sempre parte da reserva. Com isso há um ponto de troca só, e os componentes quase não mudaram. O banco não cria chaves, porque os cálculos dependem delas. A seção 4 vale linha a linha; um texto do bebê continua em mapas separados dos textos gerais.

- Ligado em: `generate-pdf.ts` (com a versão na chave do cache), PDF gratuito (`generate-free-lead-pdf.ts` e `download-pdf.ts`), `app/resultado/[id].astro` e o painel inicial `app/index.astro`.
- Análises salvas: `comTextosAtuais` troca título e descrição pelo texto atual, só na leitura.
- Nome artístico: o PDF aceita textos próprios (público `artistico`) para o Destino, os cards dos cinco números e o arcano da Parte 2.
- Edição: [`docs/sops/textos-numerologia-edicao.md`](../sops/textos-numerologia-edicao.md).

**Prova no TESTE:** PDFs gerados antes da mudança, depois com os textos do código e depois com os textos lidos do banco têm o mesmo texto extraído (Nome Social, bebê com e sem registro, nome artístico, gratuito e o modelo antigo de empresa). Com uma marca temporária no banco, ela apareceu nos cinco PDFs que usam o texto marcado, inclusive um texto só do nome artístico; a marca foi removida e a conferência voltou a 0 diferença (o histórico do TESTE guarda essas versões de teste). O modelo antigo de bebê (`NomeBebePDF`) não gerou com os dados de teste, nem antes da mudança, e não foi comparado. Não houve conferência na tela com login.

**Produção:** sem a tabela, o código usa a reserva e registra um aviso no log. Para publicar: backup, migração, carga e depois a tag. A carga em produção ainda precisa ser liberada no script, que hoje recusa tudo que não for TESTE.

## 10. Fase 3 · o que foi entregue

- `GET /api/textos?publico=bebe|artistico`: só aceita o parâmetro `publico`. Sem login, 401. Com assinatura `nome_social` (no bebê, também `nome_bebe`), texto completo; sem ela, só título e resumo. O pacote do bebê não leva texto geral de leitura (só número, arcano e cores, usados como base) nem artístico, e leva só os campos editoriais.
- No navegador (`textos-painel.ts` e `useTextosPainel`): ao entrar no caminho do bebê ou do nome artístico, uma chamada por público em cada carregamento da página, sem repetição. O painel mostra o texto do código até a resposta chegar e se recalcula. Se falhar, segue com o código.
- No servidor, o middleware atualiza os textos antes das rotas de `rotas.ts` (telas `/app` e as APIs que mostram, calculam ou gravam textos). Minhas análises mostra as cópias salvas com o texto atual.
- **Sem assinatura**, o painel combina título e resumo do banco com o restante do código. Os textos do código continuam dentro dos arquivos do navegador, como antes: a restrição vale para os textos novos do banco.

**Provas:** testes do endpoint (login, parâmetros, assinatura), do pacote (bebê sem texto adulto) e do navegador simulado (um pedido, sem dados pessoais, falha mantém o código). Com os dados do TESTE e um usuário sem assinatura, o endpoint devolveu 141 linhas no bebê e 121 no artístico, todas parciais. Num navegador real, com o servidor local: pedido sem login recusado (401) e o cálculo do painel do bebê passou a usar o texto recebido (resposta simulada). **Não houve conferência na tela do chat com login** (o login usa o Supabase hospedado, e o agente não entra nele).

## 11. Textos das telas e dos triângulos

Os textos de significado que estavam escritos dentro de componentes e **aparecem no produto** passaram para `src/shared/textos/leitura-telas.ts` (reserva do código) e para o banco, sem mudar nenhuma palavra.

| Onde aparece | No banco |
|---|---|
| Rótulo de cada número na estrela | `numero/<n>/geral`, bloco `rotuloEstrela` |
| Significado de cada posição da estrela | `destino`, `expressao`, `motivacao`, `missao` e `impressao` gerais, campo `resumo` |
| Arcanos 1 a 22 no painel do triângulo | `arcano/<n>/geral`, bloco `vibracaoCiclo` |
| Explicação de cada triângulo na tela | `triangulo/<k>/geral`: `resumo`; para empresa, bloco `empresa` |
| Anexos de triângulos no PDF do Nome Social | `triangulo/<k>/geral`, campo `texto` (pessoal, social e destino). A frase sobre a posição dos dois nomes é diagramação e fica no código |
| Anexos no PDF do bebê e do nome artístico | `triangulo/<k>/bebe` e `triangulo/<k>/artistico`, campo `texto` |

- Telas: `GET /api/textos?publico=geral`, pedido só dentro de `/app`, com o texto completo para quem tem `nome_social`, `nome_bebe` ou `nome_empresa`. No servidor e na primeira renderização valem os textos do código; o banco entra quando a resposta chega. Uma resposta parcial não substitui o texto completo que outro público já trouxe.
- Fora de `/app` (landing e análise do admin), a estrela e o triângulo usam o texto do código.
- TESTE: 351 textos (10 novos de triângulo e 88 linhas completadas com `textos-sync.mts --completar`, que só preenche o que está vazio), 0 diferença.

**Provas:** os seis PDFs comparados têm o mesmo texto extraído antes da mudança, com os textos do código e com os do banco. O HTML da estrela (11 números) e do painel do triângulo (99 arcanos, resumo e abas) gerado no servidor é idêntico ao de antes. Numa página temporária, em navegador real, com a área logada e a resposta simuladas: um pedido, nenhum erro no console, e os textos da estrela e do triângulo foram trocados. O endpoint com os dados do TESTE e um usuário sem assinatura devolveu 169 linhas, todas parciais. Não houve conferência com login.

### O que continua no código

- **Textos de interface e de método:** nomes dos arcanos no painel, rótulos, legendas, explicações do mapa de alinhamento (radar), "como calculamos", caixas sobre a harmonização e frases de reserva usadas quando um número não tem texto.
- **Sobras que não aparecem no produto** (não foram migradas nem apagadas): em `PDFKarmicBlock.tsx`, `BLOQUEIOS_EXPANDIDOS`, `CUSTO_INERCIA_MAP` (só com `showAntidoto={false}`, que ninguém usa) e as versões compactas de débitos e lições (ninguém pede `compact`); `SUGESTOES_AMENIZAR` em `NomeAtualPDF.tsx`; `utils/blockageInterpretations.ts` (a função é importada e nunca chamada); `backend/data/arcanos.ts`; `NomeSocialResultado.astro`, `NomeAtualResultado.astro`, `LiveNameTester.tsx` e `CalculadoraGratis.tsx`, que nenhuma página usa. O endpoint `/api/calcular-numero` (textos próprios por número) segue publicado, mas sem tela que o chame.

### Prova com o banco marcado (29/11/2026, TESTE)

Todos os 351 textos receberam um marcador temporário, e depois foram restaurados (mesma impressão digital de antes). Com a conta de teste logada, nos PDFs gratuito, Nome Social, bebê registrado, bebê que ainda não nasceu e artístico, e nos painéis salvos e do chat dessas rotas, nenhum texto de 40 caracteres ou mais que exista no banco apareceu sem o marcador. Frases curtas e montadas com o nome da pessoa não entram nessa busca. A prova achou uma exceção, já corrigida: o PDF artístico usava nos cartões a frase gravada no momento da análise.

### Produção (30/11/2026)

Ativado a pedido do dono do produto, com o backup do Infra dispensado por ele para esta mudança, que só acrescenta. Executado por Claude pelo conector do Supabase:

1. Migration `20261129191029_dev362_textos_numerologia.sql` aplicada (2 tabelas novas; nenhuma tabela existente alterada).
2. Carga dos 351 textos em um único `INSERT`: o arquivo gerado do código publicado (`38e9b64`) foi buscado pelo próprio banco com `pg_net` numa branch temporária, já apagada, e só gravado com o MD5 conferido. Nenhuma chave de produção foi usada.
3. Conferência: 351 publicados, mesma impressão digital do TESTE, 351 linhas de histórico, RLS ligada, acesso só do `service_role`, sem alerta novo de segurança. Os registros mostram o site lendo a tabela com resposta 200.

Rollback: apagar `textos_numerologia_historico` e `textos_numerologia` (o produto volta aos textos do código). `scripts/textos-sync.mts` continua aceitando só o TESTE.

## 12. Decisões

Aprovadas em 29/11/2026:

1. **Análises antigas:** ao baixar de novo, usam o texto publicado mais recente.
2. **Tela no admin:** na fase 5. Até lá, a edição é por agente, no banco.
3. **Revisão:** o dono do método aprova os textos novos, por lote.
