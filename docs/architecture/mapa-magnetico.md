# Mapa Magnético — conclusão híbrida (resumo operacional)

> Aprovado por Guilherme em 20/12/2026. **Fonte vigente: Notion** — arquitetura (https://app.notion.com/p/43ae245f84b581c38a59d531c422188c). Em conflito, vale o Notion. Metodologia é da Cláudia (textos do curso); o que o curso não cobre não se inventa. Produto ainda não implementado neste código; este documento é especificação, não disponibilidade.

## Princípio

A conclusão do Mapa é **híbrida**: cálculo e significados são determinísticos e vêm das fontes do curso; a IA só costura a narrativa. Nenhuma camada pode assumir o papel da outra.

## Pacote fechado de entrada

Antes de qualquer geração, o sistema monta um pacote fechado e versionável com:

- números principais já calculados pelo motor;
- maior força e tensão central identificadas a partir desses números;
- arcano vigente e ciclo/momento aplicáveis na data de referência do mapa;
- trechos dos textos do curso da Cláudia, lidos do Supabase, selecionados de forma determinística para os números e temas do pacote (mesma entrada → mesmos trechos).

Só esse pacote entra na geração. Nada fora dele pode virar afirmação na conclusão.

## Papel da IA

- Provedor: OpenAI, apenas para costurar **4–5 parágrafos** a partir do pacote fechado.
- Proibido: calcular números, inventar ou reinterpretar significados, acrescentar números, arcanos ou temas que não estejam no pacote.
- Proibido misturar os três números do nome com o Triângulo da Vida; são leituras distintas e a conclusão não as funde.
- Sem promessa garantida, sem afirmação de saúde e sem linguagem de medo. A tensão central é tratada como **Tensão Vibracional**, em tom de leitura e próximo passo, não de ameaça.

## Estrutura da conclusão

1. Síntese da essência.
2. Força e tensão (maior força × Tensão Vibracional).
3. Momento (arcano vigente e ciclo/momento).
4. Próximo passo.

## Geração, snapshot e cache

- A conclusão é gerada **uma vez** por mapa e gravada como snapshot versionado (cache do resultado).
- Reabrir o mapa ou o PDF lê o snapshot; **não rechama a API**.
- Regeneração só como **nova versão** do snapshot, preservando a anterior; nunca sobrescrever silenciosamente a versão entregue.

## Fallback determinístico

- Se a API falhar, demorar além do limite definido na implementação ou retornar conteúdo inválido, usa-se um template determinístico montado do mesmo pacote fechado.
- Nunca entregar página ou conclusão vazia por falha da IA.
- O fallback segue a mesma estrutura, as mesmas proibições e também é gravado como snapshot versionado, identificado como fallback.

## Validação automática

Antes de gravar o snapshot, validar a saída da IA:

- todo número citado existe no pacote fechado e está associado ao tema certo;
- nenhum termo proibido (promessa garantida, saúde, medo) e nenhuma mistura dos três números do nome com o Triângulo da Vida;
- estrutura presente: 4–5 parágrafos cobrindo síntese → força/tensão → momento → próximo passo.

Falhou em qualquer item → descarta a saída e usa o fallback determinístico. Não tentar "consertar" com nova chamada em loop.

## Versionamento e métricas

Cada snapshot registra:

- versão do prompt e modelo usado (ou `fallback` quando for template);
- versão do pacote de entrada / dos trechos selecionados;
- métricas por geração: custo, tokens de entrada e saída e latência;
- resultado da validação (aprovada ou motivo do fallback).

## Privacidade

- Enviar à API só os dados mínimos do pacote fechado necessários para costurar os parágrafos.
- Nunca enviar dados de conta, pagamento ou identificação além do necessário à leitura.

## Qualidade, Pro e cross-sell

- QA com amostra revisada pela Cláudia antes de considerar a conclusão pronta; divergência de metodologia volta para ela, sem regra inventada.
- No Nome Magnético Pro (white-label), a mesma conclusão é entregue com a marca do profissional (logo/capa/cores/textos dele), sem mudar cálculo, significados nem estrutura.
- Cross-sell discreto ao fim, conforme o mapa: Meu Ciclo quando o momento pedir acompanhamento, Harmonização quando a tensão apontar para o nome atual. Sem pressão e sem promessa.

## Critérios de aceite

- **Dado** um mapa com pacote fechado montado, **quando** a conclusão é gerada pela primeira vez, **então** ela tem 4–5 parágrafos na estrutura síntese → força/tensão → momento → próximo passo, citando só números e significados do pacote.
- **Dado** um snapshot já gravado, **quando** o cliente reabre o mapa ou baixa o PDF de novo, **então** nenhuma chamada à API é feita e o texto é idêntico ao da versão entregue.
- **Dado** falha, lentidão ou saída inválida da API, **quando** a geração termina, **então** a conclusão entregue é o fallback determinístico completo, nunca vazia, e o snapshot registra o motivo.
- **Dado** uma saída da IA com número fora do pacote, termo proibido ou mistura dos três números do nome com o Triângulo da Vida, **quando** a validação roda, **então** a saída é descartada e vale o fallback.
- **Dado** uma regeneração solicitada, **quando** ela conclui, **então** nasce uma nova versão do snapshot e a anterior continua acessível no histórico.
- **Dado** um mapa gerado no Pro, **quando** o PDF é entregue, **então** a conclusão é a mesma do fluxo padrão, apenas com a marca do profissional aplicada.
- **Dado** qualquer geração, **quando** o snapshot é gravado, **então** prompt, modelo, custo, tokens e latência ficam registrados e nenhum dado de conta ou pagamento foi enviado à API.

## Pendências

- Modelo exato da OpenAI e teto de custo por geração (definir antes da implementação; registrar aqui e no Notion quando fechados).
- Limite de latência que dispara o fallback e tamanho da amostra de QA da Cláudia.
