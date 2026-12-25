# Meu Ciclo · ensaio local DEV-464 e DEV-468

A branch candidata reaproveita a prévia de #317 (f46a82e1) sobre a interface de #384 (c178e104). O head da #317 não é ancestral de 9ba34ea0. Portanto a atualização da #317 não seria fast-forward. A CI em ci.yml só dispara em push para main ou PR cuja base é main.

## Reproduzir em ambiente descartável

Usar Node 22.13+ com SQLite embutido, worktree sem .env e npm ci. Executar `NM_CICLO_PREVIEW=1 npm start -- --host 127.0.0.1`. Abrir /dev/meu-ciclo em loopback. As rotas exigem DEV, flag e cliente local. O POST exige também a mesma origem e aceita apenas comandos fechados de simulação. Não há integração com auth, catálogo, analytics, cobrança ou hub real.

- Sem parâmetros, ver 01/01/2027. Com ?virada=antes, ver 31/12/2026. O cenário ?perfil=fevereiro mostra 01/02/2027 e ?perfil=marco mostra 01/03/2027.
- Com ?virada=relogio, emular 2027-01-01T02:59:59Z antes da navegação. Escolher Atual. Ocultar a aba, avançar para 03:00:00Z e voltar. Conferir nome, resumo e Hoje. Nenhum timer, chamada ou recarga para mudar o período. Fora do par de dias há uma lacuna explícita.
- Repetir com perfil=janeiro (04–05/01/2023), outubro (14–15/10/2026) ou verao (03–04/11/2018). Essas datas históricas não participam da contagem. Usar perfil=bissexto para o caso pendente. Usar perfil=atual ou gratuita para as alternativas ao adotado. Estados sem leitura usam perfil=descoberta, sem-analise ou expirado.

## Contagem local

1. Abrir janeiro, consentir e abrir o trecho do mês. O observador exige o trecho inteiro no viewport e documento visível. Sem abrir, escondido, fora da tela ou sem consentimento não há envio de abertura. A medição é da visibilidade na abertura, sem inferir que alguém leu ou compreendeu o texto.
2. Em outra aba, adicionar ?sessao=a2. Consentir e abrir janeiro de novo. A sessão a2 acompanha a mesma conta fictícia da a1. Conferir que não contou outra vez. Abrir ?sessao=a2&perfil=fevereiro e repetir. Há um retorno. Recarregar não conta e reabrir em a1 também não duplica.
3. Após consentir na primeira aba, retirar consentimento ou revogar acesso pelo cenário da segunda. A tentativa com o aceite antigo é rejeitada. Encerrar a sessão invalida a respectiva sessão. Restaurar acesso não restaura consentimento nem apaga a coorte.
4. Em ?sessao=b1&perfil=fevereiro a conta B inicia outra coorte. O retorno é em ?sessao=b1&perfil=marco. Nenhum efeito sobre A.

O arquivo descartável .astro/dev-468.sqlite fica na worktree e persiste após recarga, encerramento do navegador e reinício do processo. Há duas linhas sintéticas com estado dos cenários e chaves civis da primeira leitura e do mês seguinte. Cada tentativa abre conexão própria. A transação BEGIN IMMEDIATE revalida sessão, direito, aceite vinculado à sessão e revisão antes da escrita. A troca de estado durante a consulta do destino invalida o aceite anterior. O banco não recebe nomes, contatos, textos nem dados de faturamento. O seletor de cenários e a declaração de visibilidade do cliente só servem ao laboratório. Não são credenciais ou prova de acesso real.

## Verificação local

Executar na candidata, com substitutos locais de ambiente e sem credenciais. A worktree de #386 fornece apenas o resolvedor para o teste opcional. Sem DEV468_ACCESS_FIXTURE o restante da suíte continua independente.

```sh
git worktree add --detach ../direitos-386 9ed6ac68d65e8cb5dad53a8c51d6496d05eb7055
npm run lint:polling
npm run test:guard
DEV468_ACCESS_FIXTURE="$PWD/../direitos-386/src/backend/account/access.ts" npm test
npx astro check
npm run build
```

Verificar 404 no GET /dev/meu-ciclo e POST /dev/meu-ciclo-retorno no servidor do build local mesmo com flag ligada.

O motor recebe apenas o contexto ciclo. Os rótulos de Expressão são marcadores fictícios independentes do cálculo. Não usar o contrato de nome de nascimento do Mapa como se aceitasse lentes. O par de datas de #317 serve somente ao exercício do calendário. Tema, motivo, previsão, relação nome × período e transição incerta de 29/02 aguardam validação. A lista de lentes é efêmera, sem alteração de histórico real.

Para desfazer o ensaio, encerrar o servidor e descartar a worktree experimental e o arquivo SQLite local. Nenhuma reversão de dados compartilhados.
