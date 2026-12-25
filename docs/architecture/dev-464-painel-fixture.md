# Meu Ciclo · ensaio local DEV-464 e DEV-468

O painel reaproveita a prévia e o catálogo fictício de #317 (f46a82e1) sobre a interface de #384 (c178e104). O candidato isolado evita reescrever a pilha de #317 ou mesclar branches. A CI em ci.yml só dispara em push para main ou PR cuja base é main.

## Reproduzir

Em worktree sem .env, após npm ci, executar `NM_CICLO_PREVIEW=1 npm start -- --host 127.0.0.1`. Abrir /dev/meu-ciclo em loopback. A rota exige DEV, flag e cliente local. Os exemplos estão fechados em dois dias por cenário. Sem integração com auth, catálogo, analytics, cobrança ou hub real.

- Sem parâmetros, ver 01/01/2027. Com ?virada=antes, ver 31/12/2026.
- Com ?virada=relogio, emular 2027-01-01T02:59:59Z antes da navegação. Escolher Atual, simular consentimento e abrir o mês. Ocultar a aba, avançar para 03:00:00Z e voltar. Conferir nome, resumo e Hoje. Nenhum timer, chamada ou recarga para mudar o período. Fora do par de dias há uma lacuna explícita.
- Repetir com perfil=janeiro (04–05/01/2023), outubro (14–15/10/2026) ou verao (03–04/11/2018). Usar perfil=bissexto para o caso pendente. Usar perfil=atual ou gratuita para as alternativas ao adotado. Estados sem leitura usam perfil=descoberta, sem-analise ou expirado.
- Com a leitura fechada ou sem consentimento, a mudança de período não conta. Simular consentimento novamente, abrir e exibir o trecho por inteiro. Conferir um retorno, repetir a abertura e recarregar. O registro local dev-468:fixture:v1 guarda só as chaves civis da primeira leitura e do mês seguinte para uma pessoa fictícia por sessão de aba. O teste de agregação inclui convite sem abertura. Não mede retenção real nem deduplica entre dispositivos.

O motor recebe apenas o contexto ciclo. Os rótulos de Expressão são marcadores fictícios independentes do cálculo. Não usar o contrato de nome de nascimento do Mapa como se aceitasse lentes. O par de datas de #317 serve somente ao exercício do calendário. Tema, motivo, previsão, relação nome × período e transição incerta de 29/02 aguardam validação. A lista de lentes é efêmera, sem alteração de histórico real.

Para desfazer o ensaio, encerrar o servidor e descartar a branch candidata. Nenhuma reversão de dados.
