# Componentes de PDF compartilhados (DEV-359)

## Estrela padrão
- `pdf/shared/PDFEstrelaNome.tsx`: `PDFEstrelaNome` (um nome) e `PDFEstrelaLegenda` (cards da legenda). Proporção aprovada no canvas "PDF Nome Social - layout base", prancheta "Estrela padrão": estrela de fora grande, a de dentro com cerca de metade, círculos de raio 13 e 10,5, números de 15 e 12 pt. Sem texto no desenho.
- `pdf/shared/PDFDoubleStar.tsx`: versão comparativa (fora = nome novo, dentro = nascimento) usada no Nome Social e no bebê registrado.
- Na web, `landing/ProductResultFrame.tsx` (`ProductHarmonyStar`) segue o mesmo padrão, com legenda em cards.

## Anexos de um nome
`pdf/shared/PDFAnexosNome.tsx`: triângulos Pessoal, Social e do Destino (um por página, largura inteira) e os ciclos como "Fases do crescimento" (bebê, até o começo da vida adulta) ou "Fases da carreira" (artístico, fase atual e as duas seguintes).

**Regra do bebê:** o texto geral dos arcanos fala com adultos e não é mostrado. Usa-se o texto escrito para os pais (`ARCANO_BEBE`); para arcanos acima de 9, o tema do número que resume o arcano, até existirem textos próprios (próxima fase: textos no banco).

## Regras de layout
- Triângulo sempre na largura inteira; quadros de arcano e bloqueio embaixo, nunca ao lado.
- Card de arcano abaixo de triângulo traz o significado completo.
