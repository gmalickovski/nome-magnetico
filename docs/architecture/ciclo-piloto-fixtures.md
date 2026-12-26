# Meu Ciclo · piloto local DEV-465 e DEV-466

Execute `npm run test:profile` no candidato #386 com os dois arquivos
`src/backend/account/ciclo-pilot*.ts`. Não há import em rotas. Cada instância
simula uma conta e um vínculo de assinatura em memória. Reiniciar descarta
preferências, eventos e revisões. Nenhuma constante identifica produtos reais.

- O adaptador de conta fornece compra, análise e consentimento de e-mail
  explícito. Classificar por titular com `invite`, sem emitir mensagens.
  Comprador precisa de Harmonização ativa para o painel. Lead precisa de
  análise gratuita e da flag. Recusa encerra as tentativas na instância.
  Visto, aceito e recusado são eventos locais. Nenhuma ação registra marketing.
- O aceite habilita somente a simulação do checkout mensal de cartão, R$ 24,90.
  O cliente e o vínculo reservado são sintéticos. Em uma integração futura,
  validar a sessão e reconciliar o identificador de assinatura no servidor.
  O contrato de cancelamento escolhe a assinatura do titular inclusive em
  atraso. A configuração do portal e a data efetiva precisam de prova separada.
- `receive` consome retratos normalizados por um adaptador confiável. O modo
  e o produto vêm do vínculo verificado, inclusive para faturas. A revisão
  monotônica identifica uma reconciliação por assinatura, não um campo Stripe.
  O adaptador deve obter a situação atual e serializar atualizações. Nunca
  incrementar a revisão simplesmente na ordem de chegada. Uma revisão tem
  um único conteúdo. Sem vínculo válido, repetir depois da reconciliação.
  O recibo de checkout não avança a revisão nem libera leitura.
- Uma única janela vigente representa pagamento e estado da assinatura.
  Fim exclusivo em milissegundos UTC. Cancelamento agendado mantém o período,
  reativação desfaz o agendamento. Atraso exige pagamento prévio contíguo e
  limite de graça explícito para estender a leitura. O valor de teste não
  define política comercial. A fonte base preserva os direitos independentes
  e não deve projetar esta mesma assinatura outra vez.

## Prova integrada opcional

Em uma worktree descartável da homologação 1a6dc9b3 já montada, copie os dois
arquivos acima para o mesmo caminho. Com Node 24, dependências da homologação
e Chromium em /usr/bin/chromium, use dois terminais sem segredos.

```sh
NM_CICLO_PREVIEW=1 node_modules/.bin/astro dev --host 127.0.0.1 --port 4650
NM_PILOT_SMOKE=1 npx tsx --test src/backend/account/ciclo-pilot.test.ts
```

O teste escolhe o cenário do #317 a partir de `entry`, clica em Abrir leitura
do mês e confere janeiro e fevereiro. O painel continua uma prévia fictícia.
Não autoriza acesso de usuários nem cria endpoint. Não ativar em ambiente
compartilhado. O motor #384 permanece inalterado.

Antes de qualquer oferta, revisar DEV-461/515 e obter aceite. Faltam decisão
de graça, fonte auditável de consentimento e persistência, receptor isolado
DEV-496 com assinatura verificada, concorrência, relógio Sandbox, portal,
pagamento e cancelamento efetivos. Sem autorização para convites ou publicação.
