# Logos finais — Nome Magnético (aprovados em 20/12/2026)

Cinco logos na linguagem dos **círculos vazados** (anel de borda fina dourada, centro oco,
recorte côncavo na linha), aprovados por Guilherme em 20/12/2026 ("tudo perfeito").
Substituem os pacotes de 19/12/2026. A Análise da Essência **agora tem logo** (decisão nova).

| Produto | Símbolo | Cor de destaque |
|---|---|---|
| Análise da Essência | Onda de um pico só em "A" arredondado sem traço no meio, ponta inicial reta e vazia (pessoa perdida), círculo vazado dourado no final do traço seguindo a direção da linha (ponto de chegada) | **Coral avermelhado `#FF7A66`** — cor padrão/destaque da página da Análise da Essência |
| Harmonização Magnética | Assinatura dourada (traço levemente mais grosso), círculo vazado no fim seguindo a direção do traçado | Dourado `#D4AF37` |
| Mapa Magnético | Onda em degradê contínuo (dourado → coral → magenta → roxo → turquesa), **3 círculos vazados** dourados (começo, meio, final) | Degradê + dourado |
| Meu Ciclo | Anel roxo engrossando até seta triangular, **um único círculo vazado dourado maior no começo da linha**, com recorte côncavo na ponta inicial (versão aprovada em 20/12/2026, substitui a de 3 círculos) | Roxo `#A78BFA` + dourado |
| Nome Magnético Pro | Bússola petróleo, traços curtos tipo relógio (leste/sul/oeste) e círculo vazado dourado maior no Norte | Petróleo `#2A9D8F` + dourado |

Base escura da marca `#111111`; nome em Cinzel Bold na cor do produto (Mapa em degradê).
Não substitui o logo oficial do Nome Magnético.

## Estrutura (por produto, 126 arquivos)
- Layouts: `simbolo` · `nome-ao-lado` · `nome-abaixo` (escrita abaixo, para situações específicas)
- Cores: cor do produto · monocromático `-preto` (`#111111`) · `-branco` (`#FFFFFF`) · `-cinza` (`#8A8A8A`) · `-dourado` (`#D4AF37`, símbolo+texto+círculo, pedido em 21/12/2026)
- SVG transparente de todos os layouts/cores + SVG `-fundo-escuro` (cor e dourado, fundo `#111111`)
- PNG transparente de todos os layouts/cores e PNG `-fundo-escuro` (cor e dourado), larguras 64, 128, 256, 512, 1024 px
- Transparência real: recortes dos círculos vazados por clipPath, sem disco escuro atrás

## Regra de uso
Cada produto é identificado pelo seu logo em página, card, dock, post e peça. Cor do produto
sobre fundo escuro; dourado monocromático para uso neutro/Home; preto sobre fundo claro; branco/cinza onde a aplicação pedir. Nome ao lado
é o padrão; nome abaixo para espaços estreitos/verticais; só símbolo em dock, avatar e ícones.
Coral `#FF7A66` é a cor de destaque da página da Análise da Essência (destaque, nunca fundo inteiro).

## Análise da Essência (renomeada em 20/12/2026)
Produto antes chamado Análise Gratuita; novo nome **Análise da Essência**, primeiro passo da jornada.
Na página, tag **"gratuita" em pílula dourada** ao lado do nome. Nos CTAs, manter **"Análise gratuita"** para chamar atenção.
Coral `#FF7A66` é a cor de destaque da página da Análise da Essência.

## Sistema proporcional (21/12/2026)
Pedido de Guilherme após notar alturas/fonte inconsistentes entre produtos. Vale para
todas as variantes (cor, monocromáticos e dourado), sem redesenhar as formas:
- Nome em **Cinzel Bold 20, letter-spacing 1.2** em todos os produtos e layouts.
- **Altura útil do símbolo = 28** unidades (bbox renderizado) no símbolo solo e no
  nome ao lado; **35 no nome abaixo** (razão fixa 1,25x, símbolo um pouco maior).
- **Círculo vazado com diâmetro externo 6,5 e traço 1,1** em todos os produtos e
  layouts (recorte côncavo com raio 5,05 na altura 28; ver corte padrão abaixo).
- **Gap símbolo-texto = 10** no nome ao lado e **14 no nome abaixo** (respiro maior
  entre símbolo e texto, pedido em 21/12/2026), padding externo 8. Canvas: símbolo
  solo 80x64, nome ao lado altura 64, nome abaixo altura 80 (larguras variam pelo nome).
- Antes: alturas do símbolo variavam de 21,2 (Mapa) a 43,2 (Pro) e o círculo de
  5,6 a 8,8. Conferência visual em `folha-qa-proporcao.png` (guias de altura).
- Teste de traço da Harmonização (atual x +15% x +30%) em
  `folha-qa-harmonizacao-traco.png` — prévia, pacote mantém o traço atual até aprovação.

## Molde único de tamanho e linhas (21/12/2026, tarde)
Regra do sistema pedida por Guilherme ao usar os dourados na sidebar: os cinco
logos são feitos no mesmo molde de tamanho e linhas, mudando só o formato da
linha e os elementos internos; os círculos vazados em comum são idênticos.
- Altura útil do símbolo 28 (35 no nome abaixo) em todos; símbolos lineares
  (Essência, Harmonização, Mapa) com largura útil ~40 nessa altura; redondos
  (Meu Ciclo, Pro) centrados no mesmo molde.
- Espessura visual da linha principal 2,3 na altura 28 em todos (Meu Ciclo
  mantém o afunilamento aprovado do anel dentro dessa faixa; traços secundários
  do Pro 1,5). Antes variava de ~1,3 (Harmonização) a ~4,2 (Mapa).
- Círculo vazado idêntico: diâmetro externo 6,5, traço 1,1.
- Harmonização sem o risco/underline: só a assinatura + círculo, em todas as
  variantes e layouts.
- Conferência em `folha-qa-molde.png` (símbolos dourados ampliados com molde,
  em tamanho de sidebar e os cinco logos nome ao lado).

## Corte padrão linha × círculo vazado (21/12/2026)
Pedido de Guilherme: círculo vazado no meio (centro oco/transparente) e a linha
**não encosta** na borda do círculo, com espaçamento padrão em todos os produtos,
layouts e variantes.
- **Gap livre de 1,80** entre a borda externa do círculo (raio 3,25) e qualquer
  linha/elemento que cruza, na altura 28 do símbolo (símbolo solo e nome ao
  lado): recorte côncavo com **raio 5,05**. No nome abaixo (altura 35) o gap é
  proporcional: **2,25, raio 5,50** (o Ø do círculo continua 6,5).
- Vale para os 7 círculos: Essência 1, Harmonização 1, Mapa 3, Meu Ciclo 1 e
  Pro 1 (inclusive o aro da bússola; ticks e agulha não encostam). Um único
  furo de recorte por círculo, sem duplicados.
- Antes: Essência/Mapa/Meu Ciclo tinham gap 1,70 (raio 4,95), Harmonização e
  Pro gap 0 (recorte de raio 2,70, linha/aro encostando no anel) e o Mapa
  tinha furos duplicados. Pior: o recorte era máscara dentro de grupo
  transformado, que o renderizador de PNG (cairosvg) ignora/desloca — nos PNGs
  a linha atravessava o centro do círculo na Essência e no Mapa. Agora o
  recorte é **clipPath evenodd em coordenadas locais**, que corta igual no
  navegador e no PNG, com transparência real no centro (sem disco).
- Conferência ampliada em `folha-qa-circulos-vazados.png` (todos os encontros
  em fundo escuro, claro, xadrez de transparência e com guias do gap).
  Geradores: `../gerar-pacote-proporcional.py` e `../gerar-folhas-qa.py`.
