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

## Handoff de implementação (Cleiton)

Backend já em configuração; esta seção é o contrato pronto para implementar, sem código neste PR. Vale tudo acima; aqui só o desenho técnico mínimo.

### Contrato de entrada (JSON)

O chamador monta o pacote fechado e passa um único objeto; a geração não busca nada fora dele além dos trechos já selecionados:

```json
{
  "mapa_id": "uuid",
  "snapshot_id": "uuid",
  "snapshot_versao": 1,
  "data_referencia": "2026-12-20",
  "numeros_principais": [
    { "tema": "expressao", "valor": 8 }
  ],
  "maior_forca": { "tema": "expressao", "valor": 8 },
  "tensao_central": { "tema": "tensao_vibracional", "valor": 4 },
  "arcano_dominante_vigente": { "numero": 12, "vigencia": { "inicio": "2026-01-01", "fim": "2031-01-01" } },
  "ciclo_momento_atual": { "ciclo": "…", "momento": "…", "desafio": "…" },
  "trechos_curso": [
    { "id": "id-na-tabela", "tema": "expressao", "valor": 8, "texto": "…", "versao_tabela": "…" }
  ],
  "marca": { "tipo": "nome_magnetico | pro_white_label", "profissional_id": null }
}
```

- `numeros_principais`, `maior_forca` e `tensao_central` já vêm calculados pelo motor; a geração nunca recalcula.
- `trechos_curso` é a seleção determinística dos textos da Cláudia no Supabase, cada trecho com `id` e `versao_tabela` para rastreabilidade no snapshot.
- Sem dados de conta, pagamento ou identificação além de `mapa_id`/`snapshot_id`.

### Endpoint e segredo

- Endpoint interno **somente servidor** (rota de API server-side, autenticada/autorizada no servidor); o client nunca chama a OpenAI nem recebe a chave.
- Chave OpenAI só no servidor, via 1Password/env do ambiente, sem expor em código, log, resposta ou bundle.
- Modelo e prompt são versionados no código/configuração (`modelo`, `prompt_versao`) e gravados no snapshot a cada geração; trocar modelo ou prompt gera nova versão de snapshot, não reescreve a anterior.

### Saída estruturada

Resposta interna em JSON, nunca texto livre solto:

```json
{
  "paragrafos": ["síntese…", "força/tensão…", "momento…", "próximo passo…"],
  "origem": "ia | fallback",
  "metadados": {
    "modelo": "…",
    "prompt_versao": "…",
    "versao_tabela_trechos": "…",
    "tokens_entrada": 0,
    "tokens_saida": 0,
    "custo_estimado": 0,
    "latencia_ms": 0,
    "validacao": { "aprovada": true, "motivos_reprovacao": [] }
  }
}
```

4–5 parágrafos na ordem síntese da essência → força/tensão → momento → próximo passo.

### Validação e fallback

Validar antes de gravar o snapshot:

- números citados ⊆ números do pacote de entrada, cada um no tema certo; nenhum número, arcano ou tema novo;
- termos proibidos ausentes (promessa garantida, saúde, medo) e sem mistura dos três números do nome com o Triângulo da Vida;
- estrutura e tamanho: 4–5 parágrafos, ordem das seções e limites de tamanho por parágrafo/total definidos na implementação.

Reprovou, deu timeout ou a API errou → **fallback**: template determinístico montado do mesmo pacote, mesma estrutura e mesma saída JSON com `origem: "fallback"` e o motivo registrado. Nunca página/conclusão vazia, nunca loop de novas chamadas para "consertar".

### Cache no snapshot

- Geração grava o resultado no snapshot versionado (`snapshot_id` + `snapshot_versao`); reabrir mapa/PDF lê o snapshot e **não rechama** a API.
- Regeneração explícita cria nova versão preservando a anterior.
- Chave de idempotência por `mapa_id` + versão do pacote: repetir a mesma geração não duplica chamada nem custo.

### Logs e métricas

Por geração, registrar: `mapa_id`, `snapshot_id`/versão, origem (IA/fallback), modelo, `prompt_versao`, tokens, custo estimado, latência, resultado da validação e código de erro quando houver. Sem dados sensíveis, sem chave, sem texto integral da conclusão ou dos trechos quando não for necessário para depurar.

### Testes (sandbox, dados fictícios)

Cobrir no mínimo, só em sandbox/teste com dados fictícios:

1. Sucesso: pacote válido → 4–5 parágrafos estruturados, snapshot gravado com modelo/prompt/métricas.
2. Timeout/erro da API → fallback determinístico completo, snapshot com `origem: "fallback"` e motivo.
3. Validação reprovada (número inventado, termo proibido, estrutura/tamanho fora) → saída descartada e fallback entregue.
4. Cache: reabrir mapa/PDF do mesmo snapshot não chama a API; regeneração cria nova versão sem apagar a anterior.
5. Pro white-label: mesma conclusão e mesmo snapshot lógico, só a marca do profissional aplicada na entrega.

### Critérios de aceite do handoff

- **Dado** um pacote de entrada válido, **quando** o endpoint interno é chamado pelo servidor, **então** retorna o JSON estruturado com 4–5 parágrafos e metadados completos, sem a chave aparecer em resposta, log ou client.
- **Dado** timeout, erro ou validação reprovada, **quando** a geração termina, **então** o cliente recebe a conclusão de fallback completa e o snapshot registra origem e motivo.
- **Dado** um snapshot existente, **quando** o mapa/PDF é reaberto, **então** nenhuma chamada à OpenAI ocorre e o texto é o da versão entregue.
- **Dado** o fluxo Pro, **quando** o mapa white-label é entregue, **então** a conclusão é idêntica à do fluxo padrão, mudando só a marca.
- **Dado** qualquer geração, **quando** os logs são inspecionados, **então** há custo/tokens/latência/erro registrados e nenhum dado sensível nem texto integral desnecessário.

## DEV-516 · Laboratório local de leitura

Após `npm ci`, use Chromium local (variável de processo opcional `CHROMIUM`, padrão Linux `/usr/bin/chromium`). Comandos a partir da raiz em dois terminais, sem carregar credenciais:

```sh
NODE_ENV=development npx tsx scripts/mapa/local.ts --amostra-local
# Em outro terminal, com Poppler e diretório de evidências já existente:
npx tsx scripts/mapa/aceite.ts /caminho/fora-do-repositorio
```

Abra http://127.0.0.1:4516/ e passe por Números, capítulo, Prévia A4 e Baixar PDF. O botão Imprimir A4 chama a impressão do navegador. Encerrar com Ctrl+C. Sem a flag ou fora de development o processo deve falhar fechado. Nenhuma rota Astro, formulário, gravação, analytics ou chamada ao motor. O script aceita somente GET local em caminhos fixos. Não expor em rede ou usar com dados de pessoas.

A fachada `renderizar` valida e congela uma cópia em memória. A versão da conclusão deve coincidir com a da edição. Os parágrafos simulados representam só a projeção de leitura da DEV-528. Não há texto aprovado, interpretação do Destino, cálculo temporal ou comparação com outro nome. O limite de blocos curtos é do laboratório e não define o tamanho do produto.

Adaptação dos blocos, medição no DOM e folhas de impressão do [VibraWeb](https://github.com/gmalickovski/vibraweb/tree/3875b206b3dadbcc0e185179334c2bc642c2a371/frontend/src/lib) (document-builder, measure-document e print-document). Cada título fica com seu texto. Os números de página são preenchidos após a medição. Se um bloco ultrapassar uma folha, a geração falha em vez de cortar texto. O HTML paginado e o PDF saem da mesma instância Chromium com fontes locais. A capa usa a marca e o símbolo oficial do repositório.

Antes de entrega real, DEV-515 deve verificar sessão, titular e direito permanente a cada acesso e download, vinculando o documento e suas revisões à geração autorizada. Uma nova edição não substitui a anterior. A integração com o motor e os textos depende de validação metodológica e curadoria.
