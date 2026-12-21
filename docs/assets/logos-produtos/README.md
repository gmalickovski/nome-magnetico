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
- Transparência real: recortes dos círculos vazados por máscara, sem disco escuro atrás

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
- **Círculo vazado com diâmetro externo 6,5 e traço 1,0** em todos os produtos e
  layouts (recorte côncavo da máscara com raio 4,95).
- **Gap símbolo-texto = 10** no nome ao lado e **14 no nome abaixo** (respiro maior
  entre símbolo e texto, pedido em 21/12/2026), padding externo 8. Canvas: símbolo
  solo 80x64, nome ao lado altura 64, nome abaixo altura 80 (larguras variam pelo nome).
- Antes: alturas do símbolo variavam de 21,2 (Mapa) a 43,2 (Pro) e o círculo de
  5,6 a 8,8. Conferência visual em `folha-qa-proporcao.png` (guias de altura).
- Teste de traço da Harmonização (atual x +15% x +30%) em
  `folha-qa-harmonizacao-traco.png` — prévia, pacote mantém o traço atual até aprovação.
