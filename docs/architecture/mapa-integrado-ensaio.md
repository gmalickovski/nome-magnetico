# Mapa pessoal · candidato de integração local

Recorte de DEV-515, DEV-525, DEV-516 e DEV-528. Não publicar. Não altera o fluxo da aplicação. As três bases estão na ancestralidade desta branch.

| Dependência | Revisão | Interface exercitada |
| --- | --- | --- |
| #384 | c178e104351f190290eda0d10ea2fc95b3025a8b | calcularCurso, concluirEnsaio, repositorioPostgres, lerConclusao |
| #386 | 9ed6ac68d65e8cb5dad53a8c51d6496d05eb7055 | owns, resolveEntry e reviewProfile |
| #385 | 196355c1b098773a7849f1003a3f59ce2354090f | validar, renderizar e leitor da amostra |

A integração conserva o endpoint analyze.ts da base 6b7ab26e e seu teste. A mudança de identificação da revisão no chat é exclusiva do #384. A junção de package.json preserva as três listas de testes.

## Executar na raiz em Linux x64

Requer Node com suporte aos testes do projeto, Chromium e Poppler. Sem arquivo de ambiente. Os pacotes do PostgreSQL estão isolados no subprojeto do #384.

```sh
npm ci
npm ci --prefix scripts/dev528-postgres
npm test
npm run lint:polling
npm run test:guard
npx astro check
npm run build
npm test --prefix scripts/dev528-postgres
NODE_ENV=test NM_MAPA_ENSAIO=1 scripts/dev528-postgres/node_modules/.bin/tsx --test scripts/dev528-postgres/integrado.test.mjs
```

Para guardar os dois PDFs fictícios e as capturas, acrescente ao último comando NM_EVIDENCIAS apontando para uma pasta existente fora do repositório. O servidor dura só durante o teste. Exige contexto do executor de testes, NODE_ENV=test e flag explícita. Usa porta aleatória em 127.0.0.1, cookie opaco de teste, origem local, URLs sem identidade e respostas sem cache. O cluster temporário usa socket privado sem TCP, sem URL externa ou credenciais do app.

## Fronteira e evidência esperada

- O servidor aceita somente o titular configurado no ensaio. A sessão simulada é injetada pelo teste. Outra conta deve falhar antes da fonte. Sem formulário de login ou endpoint de sessão.
- O conjunto de edições liberadas para leitura e o direito explícito de preparar a versão atual são fixtures separadas. Para ler, exige-se também direito ativo à edição no resolvedor. Para preparar e confirmar exige-se ainda a permissão de geração. Ausência ou revogação na fixture fecha o acesso sem apagar o histórico. Isso não determina a política comercial.
- POST /preparar lê o par natal confirmado e a referência civil fixa de 14/10/2026. Apenas Motivação, Expressão e Destino viram cards. A conclusão usa a simulação DEV-528. Tensão e arcano são valores sintéticos do ensaio original, sem cálculo, interpretação ou aprovação de conteúdo. O rótulo “Motor fictício” do #385 sinaliza a amostra. A revisão experimental efetiva está no pacote do retrato.
- A prévia em memória usa o leitor de #385. O adaptador substitui a ação de baixar por confirmação e falha fechado se o marcador não existir. Não há rota de download da prévia. A impressão nativa continua possível. POST /abandonar descarta os dados temporários. Sair da página não persiste dados no servidor.
- POST /confirmar verifica a chave de uso único da sessão, versão e direitos. A transação local grava pacote, reserva, retrato e documento juntos. A geração já ocorreu em memória. As consultas posteriores usam apenas a edição salva. GET /edicao/{versao} e GET /pdf/{versao} revalidam o titular e retornam HTML e bytes do PDF sem rodar o motor ou o simulador.
- O ensaio cobre descarte, confirmação, falha de escrita com rollback, replay, sessão retomada, outra conta, produto expirado, legado, edição diferente, revogação, falta de permissão e correção de perfil. A versão 1 continua idêntica byte a byte. A versão 2 depende de pedido e permissão próprios. As duas versões são cenários, não cota.

## Limites

O processo serializa preparação e confirmação para o escritor isolado. Não é um serviço multiusuário. O isolamento SQL do laboratório complementa a checagem do servidor. O banco é destruído ao final. Não há persistência de produção, autenticação real, renovação, política de reembolso/revogação, autorização de correção, checkout ou IA. Permanecem pendentes metodologia, curadoria, regra de novas gerações, política de PDF após revogação, guarda dos arquivos e integração real de sessão e titular.

## Contrato da conclusão na candidata

A projeção explícita `projetarConclusao` entrega apenas versão, origem e uma cópia congelada dos parágrafos. Pacote, trechos brutos, motivo de falha, identificadores e metadados de simulação ficam no servidor. O leitor aceita as origens `simulado` e `fallback` e preserva cada parágrafo até 800 caracteres. Os resumos e leituras dos cards mantêm o limite de 320. A fixture original do #385 permanece igual.

O ensaio executa quatro vezes o percurso completo. Há uma resposta curta, um timeout que ativa o fallback determinístico e dois parágrafos longos. Na fixture de arcano com dois dígitos, a composição inclui 27 caracteres além dos trechos. Por isso, 318 + 319 produz 664 e 319 + 319 produz 665. Os casos longos são gerados pelo contrato original, sem preencher lacunas de interpretação. Não gravam capturas. A conclusão fica inteira em uma folha ou passa à próxima, sem corte. Se um bloco não couber nem sozinho, a geração falha antes da entrega.

A comparação usa os parágrafos do DOM, o retrato no PostgreSQL, o texto extraído com Poppler (normalizando espaços de diagramação) e os bytes do PDF reaberto. O contador de chamadas ao simulador não pode aumentar durante confirmação, leitura ou download. O ensaio sem flag e o ensaio com NODE_ENV=production devem recusar a inicialização.
