/**
 * "Do registrado ao harmonizado" (DEV-359): comparação do manual do bebê já registrado.
 *
 * Segue a lógica do Nome Social (nome de nascimento x nome harmonizado escolhido) no visual pastel
 * do manual. O PDF do Nome Social tem o seu próprio bloco, que não é alterado aqui.
 */
import { View, Text } from '@react-pdf/renderer';
import { PDFDoubleStar } from './PDFDoubleStar';
import { BODY_FONT, BODY_FONT_BOLD } from './PDFFonts';
import type { AvaliacaoCandidato } from '../../../../backend/numerology/products/shared/avaliar-candidato';
import { arquetipoBebe } from '../../../../backend/numerology/products/nome-bebe-chat/temperamento-pais';

interface TemaComparativo {
  texto: string;
  tinta: string;
  corpo: string;
  suave: string;
  linha: string;
}

const RELACAO: Record<AvaliacaoCandidato['compatibilidade'], string> = {
  favoravel: 'Em harmonia',
  neutro: 'Neutra',
  desfavoravel: 'Tensão Vibracional',
};

const listaBloqueios = (a: AvaliacaoCandidato) =>
  a.bloqueios.filter((b) => b.triangulos.includes('vida')).map((b) => b.codigo).join(', ') || 'Nenhum';

export function PDFBebeComparativo({
  registrado,
  harmonizado,
  manual = false,
  tema,
}: {
  registrado: AvaliacaoCandidato;
  harmonizado: AvaliacaoCandidato;
  manual?: boolean;
  tema: TemaComparativo;
}) {
  const linhas: Array<[string, string, string]> = [
    ['Nota', String(registrado.score), String(harmonizado.score)],
    ['Bloqueios na Vida', listaBloqueios(registrado), listaBloqueios(harmonizado)],
    ['Expressão com o Destino', RELACAO[registrado.compatibilidade], RELACAO[harmonizado.compatibilidade]],
    ['Expressão', String(registrado.expressao), String(harmonizado.expressao)],
    ['Motivação', String(registrado.motivacao), String(harmonizado.motivacao)],
    ['Missão', String(registrado.missao), String(harmonizado.missao)],
    ['Impressão', String(registrado.impressao), String(harmonizado.impressao)],
    ['Arquétipo', arquetipoBebe(registrado.expressao).nome, arquetipoBebe(harmonizado.expressao).nome],
  ];
  const celula = { fontFamily: BODY_FONT, fontSize: 10.5, color: tema.corpo } as const;
  const cabecalho = {
    fontFamily: BODY_FONT_BOLD,
    fontSize: 10,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: tema.texto,
  } as const;

  return (
    <View>
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: 18, paddingVertical: 6, alignItems: 'center', marginBottom: 8 }} wrap={false}>
        <PDFDoubleStar
          nascimento={registrado}
          harmonizado={harmonizado}
          scoreNascimento={registrado.score}
          scoreHarmonizado={harmonizado.score}
          rotuloNascimento="Registrado"
          rotuloHarmonizado={manual ? 'Testado' : 'Harmonizado'}
          svgWidth={420}
        />
      </View>

      <View style={{ backgroundColor: '#FFFFFF', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 7, marginBottom: 8 }} wrap={false}>
        <View style={{ flexDirection: 'row', paddingBottom: 5 }}>
          <Text style={{ ...cabecalho, width: 150 }}>O que olhar</Text>
          <Text style={{ ...cabecalho, flex: 1 }}>Registrado</Text>
          <Text style={{ ...cabecalho, flex: 1 }}>{manual ? 'Testado' : 'Harmonizado'}</Text>
        </View>
        {linhas.map(([rotulo, antes, depois]) => (
          <View key={rotulo} style={{ flexDirection: 'row', borderTopWidth: 0.8, borderTopColor: tema.linha, paddingVertical: 3 }}>
            <Text style={{ ...celula, width: 150, fontFamily: BODY_FONT_BOLD, color: tema.tinta }}>{rotulo}</Text>
            <Text style={{ ...celula, flex: 1 }}>{antes}</Text>
            <Text style={{ ...celula, flex: 1, fontFamily: antes === depois ? BODY_FONT : BODY_FONT_BOLD, color: tema.tinta }}>
              {depois}
            </Text>
          </View>
        ))}
      </View>

      <View style={{ backgroundColor: tema.suave, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 }} wrap={false}>
        <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10.5, color: tema.tinta, marginBottom: 3 }}>O que não muda</Text>
        <Text style={{ ...celula, lineHeight: 1.4 }}>
          O registro, a data de nascimento e o Destino {harmonizado.destino}. {manual
            ? 'A grafia testada serve só para comparação.'
            : 'O nome harmonizado é a forma que a família escolheu para usar e apresentar o nome.'}
        </Text>
      </View>
    </View>
  );
}
