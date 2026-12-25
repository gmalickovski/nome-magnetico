# Motor único em ensaio · DEV-513 / 462 / 463 / 516 / 528

A branch `gmalickovski/dev-513-motor-candidato` integra a base `6b7ab26e` (v1.58.21) com [#315](https://github.com/gmalickovski/nome-magnetico/pull/315) em `3bb0c668`, preservando os dois históricos e os testes da base. O conflito era a lista de testes em package.json. [#317](https://github.com/gmalickovski/nome-magnetico/pull/317) continua sendo prévia fictícia sobre #315, fora deste candidato. Nenhum consumidor publicado importa o ensaio.

Decisões na [arquitetura do produto](https://app.notion.com/p/43ae245f84b581c38a59d531c422188c) e na [DEV-513](https://linear.app/studio-mlk/issue/DEV-513). Páginas conforme o [índice Studio MLK](https://drive.google.com/file/d/1NDzWV6PXjUjn7-rMjZgw-BQNOwAVmOt9/view), pastas [Fundamentos](https://drive.google.com/drive/folders/1eQntCo35_QbKsPAmvjgwIpQQ4bQHUxIN), [Triângulos](https://drive.google.com/drive/folders/1q_aId3d8Mm8i-R7EAMt7_s5zoNccb4be) e [Meu Ciclo](https://drive.google.com/drive/folders/1PKWiWivByztZbFPst8NnFgAkDyNn6pOa). Referências estruturais do VibraWeb em [numerology.ts](https://github.com/gmalickovski/vibraweb/blob/3875b206b3dadbcc0e185179334c2bc642c2a371/frontend/src/lib/numerology.ts) e [document-builder.ts](https://github.com/gmalickovski/vibraweb/blob/3875b206b3dadbcc0e185179334c2bc642c2a371/frontend/src/lib/document-builder.ts). Nenhum dado, tabela privada, texto integral ou conexão do VibraWeb foi importado.

## Inventário e limites de validação

As linhas de cálculo abaixo usam `curso-letra-v1-candidato` para o Mapa pessoal, com `meu-ciclo-v1` para o tempo. “Conferido” significa exemplo reprodutível local, sem homologação de produto. A versão dos demais módulos segue a base v1.58.21 ou fica pendente quando ausente.

| Módulo | Decisão e evidência |
| --- | --- |
| Conversão e nome de nascimento | Reusar core, NFC e separação por palavra. [Prancha p. 1](https://drive.google.com/file/d/1oohlb7MN0cO5zIx9upRaCbDbMokD8Fad/view) conferida visualmente, X e Ç valem 6, anel soma 7. VibraWeb usa X = 4. Tabela e Gráfico pp. 1–3 mostra Ò = 5, apóstrofo na anterior e grafia de registro. Limite técnico do ensaio de 200 caracteres. Grafias não cobertas geram erro em vez de perder caracteres. |
| Expressão | Adaptar soma por letra. [Expressão pp. 1–2](https://drive.google.com/file/d/141bbgGgph4J9pUAxwckuE_j7g_fnZRs4/view) dá 48 para Antônio Araújo (Ô = 5), contra 57 no NM (Ô = 14). Ambos chegam a 3. Cauê Lima discrimina 4 e 22. O 22 é hipótese de aplicação ao nome sintético. |
| Motivação | Adaptar, p. 1 de Número de Motivação, Maria Rocha e Maria Bonifacio chegam a 11, Cauê Lima permanece 3. Falta confirmar Y como vogal ou consoante. Com Y ou sem vogais o candidato omite o resultado. |
| Impressão e Missão | Manter NM no legado. Impressão p. 1 reduz 11 e 22 (Ana Elias dá 2). Encaminhar à Cláudia o conflito de mestres com outras referências antes de compor Missão e leituras dependentes. |
| Destino | Reusar numbers após validar datas. Número de Destino pp. 1–2, 21/10/1962 dá 22 e 01/08/1948 continua 4. 29/02/1971 é exemplo aritmético civilmente inválido. Controle sintético válido 29/02/1980 resulta em 22. 02/01/1970 passa de 2 para 11. |
| Vida, Pessoal, Social, Destino e bloqueios | Reusar triangle. Vida pp. 1–2, Pessoal/Social/Destino pp. 1–2, seis letras ALBERT com modificadores 0/5/3/8, pares adjacentes e repetição 111. Sem autorização para expor quatro capítulos. Arcano vigente por idade e interpretação de bloqueios ficam fora até validar vigência, limites e referência. |
| Ano, mês, dia, calendário e próximos anos | Adaptar #315, p. 1 de cada apostila. Recalcular no aniversário, sem amostrar o dia 1 para rotular o mês inteiro. 15/10/1990 em 14 e 20/10/2026 dá meses 8 e 9. Mês 9 e dia civil 11 dão Dia 11. Receber ISO civil já resolvido em São Paulo. 29/02 com transição incerta fica pendente. Projeções anuais aguardam definição. |
| Dias favoráveis | Dias Favoráveis do Mês pp. 1–3. Usar par revisado externo, nunca inferido do Dia Pessoal. Sem acesso à tabela em runtime. Ausência de par omite o resultado. |
| Dia natalício, psíquico, números harmônicos, desafios, ciclos de vida e momentos decisivos | Aguardar exemplos, páginas, limites e validação por módulo. Sem derivar do ciclo pessoal. |
| Lições cármicas, tendências ocultas, score e compatibilidade individual | Manter NM em seus produtos atuais. Não importar pesos, regras ou textos do VibraWeb. |
| Débitos cármicos, harmonia conjugal, Talento Oculto, Resposta Subconsciente, Expressão × mês | Aguardar Cláudia. Sem composição, comparação entre pessoas ou preenchimento por IA. |
| Pessoal, Bebê, Empresa e previsões | Adaptar a entrada pessoal do perfil-base. Preservar os três caminhos de Harmonização. Empresa, previsões, editor e Pro fora do recorte. |
| Resolução de textos e relatório | Reaproveitar ideia de valores resolvidos antes dos blocos, capítulos, sumário e paginação. Uma geração por revisão para cards, prévia e PDF. Sem UI ou render novo na DEV-516. |

## Entrega anterior e geração nova

O GET de /api/generate-pdf usa análise e titular fictícios, cache vazio, render real e pdftotext. Com a mesma fixture na tag e na branch, comparar Expressão 4 → 8 e Motivação 3 → 1. A análise antiga não tem versão de método. O Social ainda recalcula via numbers e textos atuais via DEV-362. Preservar esses caminhos é essencial. O teste cobre números dessa fixture, sem garantir bytes, todos os produtos ou texto histórico idêntico.

No POST de /api/analyze, a geração Social continua em nm-dev260. O servidor grava metodoNumerologico no JSON existente e só reaproveita a análise Social se o marcador for compatível. Ausência indica DEV-260. O teste usa o mesmo perfil com revisão ausente, idêntica e diferente, sem aceitar versão enviada pelo navegador. A reutilização da análise gratuita continua separada, pois está vinculada à cota. Verificar essa transição antes de qualquer ativação global.

O ensaio novo recebe somente entrada civil, contexto e perfil, sem ler cache ou aceitar resultados de outra versão. Ao integrar, distinguir método, revisão temporal, entrada, titular, produto/modelo, referência e revisões editoriais do score_version. Antes da troca, verificar o armazenamento e a deduplicação reais, inclusive cache frio, e exigir snapshot imutável da entrega ou caminho legado fixado. Não migrar nem recalcular compras.

DEV-463 usa projeção sintética por revisão sobre campos do catálogo DEV-362. Em main, tipos.ts não lista as quatro categorias temporais. A migração DEV-362 possui histórico e versão, mas o leitor textos-service.ts seleciona conteúdo sem versão por linha. Chaves do ensaio (inclusive geral para dias favoráveis) são locais. Confirmar no TESTE, coordenado com Farofa, chaves, direitos, página, aprovação e revisão individual antes de adaptar o leitor. Não houve alteração no banco. Um catálogo com mais de uma linha publicada para a mesma chave é ambíguo e fica indisponível.

DEV-528 limita o simulador a quatro fatos sintéticos aprovados e dois fechamentos permitidos. Projeta tema, valor e texto, sem identificação. O contrato exige autorização e reserva atômica do repositório. Só o dublê de teste usa memória. Timeout, erro ou resposta fora da lista permitida preservam o fallback. O repositório PostgreSQL abaixo exercita a persistência em ambiente descartável. Faltam integração autenticada no produto, fatos homologados e validação editorial. Não existe provedor real, custo, decisão de modelo ou aprovação de copy.

## Conclusão persistente · DEV-528

O adaptador de servidor em `src/backend/mapa/conclusao-postgres.ts` usa um cliente PostgreSQL restrito, em autocommit, sem importar driver na aplicação. O SQL em `scripts/dev528-postgres/ensaio.sql` existe apenas para o cluster local. O preparador vincula cada login a tenant e titular. A RLS usa session_user e a chave de mapa e versão inclui as duas dimensões. Não usar conexão administrativa, sessão compartilhada ou identidade vinda do navegador. O login por principal é uma representação de teste. A ligação com a sessão autenticada do produto ainda precisa de desenho e validação.

A reserva é um INSERT único confirmado antes do simulador. Em disputa, o segundo processo recebe a entrega existente ou ReservaPendente. A leitura para reabertura e PDF usa somente SELECT. O papel de leitura não cria reservas nem lê pacotes. Não há UPDATE ou DELETE para os papéis de execução. A versão identifica o pacote previamente cadastrado, incluindo a revisão de seus trechos. Uma geração explícita nova exige outra versão. Se houver queda ou falha de gravação após reserva, a versão fica pendente para reconciliação manual. Não há retry automático, cobrança ou garantia de recuperação automática. O teste não renderiza um PDF do Mapa.

Reproduzir em Linux x64 como usuário comum, sem URL ou credenciais. A pasta usa dependências próprias. O teste inicia PostgreSQL 17.10 em socket Unix privado sem TCP, reinicia o servidor e descarta o diretório temporário ao fim. Executar separadamente da suíte padrão do aplicativo.

```sh
npm ci --prefix scripts/dev528-postgres
npm test --prefix scripts/dev528-postgres
```

## Checklist para Cláudia antes de ativar

- [ ] Validar redução por letra em Expressão e Motivação, sobretudo Cauê Lima, sobrenomes, apóstrofos e anel.
- [ ] Definir Y na Motivação e conciliar Impressão 11/22 com as referências divergentes.
- [ ] Definir aniversário de 29/02 em ano comum, transição do arcano e limites dos ciclos.
- [ ] Homologar exemplos, páginas e lacunas de débitos, conjugais, Talento Oculto, Resposta Subconsciente e demais módulos pendentes do inventário.
- [ ] Confirmar par natalício e direitos de uso, Expressão × mês e amostras dos trechos, síntese, tensão e fallback com a curadoria.

## Reprodução e reversão

Com dependências do CI e Poppler, a partir da raiz do checkout isolado, sem credenciais:

```sh
npx tsx --experimental-test-module-mocks --test src/pages/api/{generate-pdf-legado,analyze-chat-pdf}.test.ts src/backend/numerology/{motor-curso,meu-ciclo,curso-dev260,numerology-accent-invariance}.test.ts src/backend/textos/recorte-ciclo.test.ts src/backend/mapa/conclusao.test.ts
npm run lint:polling
npm run test:guard
npm test
npx astro check
npm run build
```

Descartar a branch de integração mantém main e #315/#317 intactos. Nenhum dado, serviço ou configuração requer reversão.
