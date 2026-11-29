import { View, Text } from '@react-pdf/renderer';
import { getScoreTierVisual } from '../../landing/score-tier-visual';
import { PDF_COLORS } from './PDFTheme';
import { BODY_FONT } from './PDFFonts';
import { PDFEstrelaNome, PDFEstrelaLegenda } from './PDFEstrelaNome';
import { faixaNotaPapel } from '../layout/pdfLayoutTheme';
import { NUMERO_NOMES } from '../../../../backend/numerology/interpretations';

export interface DoubleStarNumbers {
  destino: number | null;
  expressao: number | null;
  motivacao: number | null;
  missao: number | null;
  impressao: number | null;
}

interface PDFDoubleStarProps {
  nascimento: DoubleStarNumbers;
  harmonizado: DoubleStarNumbers;
  scoreNascimento?: number | null;
  scoreHarmonizado?: number | null;
  /** Largura de referência do bloco (padrão 440). */
  svgWidth?: number;
  /** Omite a legenda em cards (quando a página já explica cada número). */
  compact?: boolean;
  rotuloNascimento?: string;
  rotuloHarmonizado?: string;
}

const PAPEL: Record<keyof DoubleStarNumbers, { rotulo: string; papel: string }> = {
  destino: { rotulo: 'Destino', papel: 'o caminho, vem da data' },
  expressao: { rotulo: 'Expressão', papel: 'como você se apresenta' },
  motivacao: { rotulo: 'Motivação', papel: 'o que move por dentro' },
  missao: { rotulo: 'Missão', papel: 'os talentos' },
  impressao: { rotulo: 'Impressão', papel: 'a primeira impressão' },
};

/**
 * Estrela comparativa, padrão de todos os PDFs (DEV-359): círculos com os números nas pontas,
 * estrela de fora = nome novo, estrela de dentro = nome de nascimento. Sem texto no desenho:
 * o nome de cada ponta, o antes e depois e o significado ficam nos cards da legenda.
 */
export function PDFDoubleStar({
  nascimento,
  harmonizado,
  scoreNascimento,
  scoreHarmonizado,
  svgWidth = 440,
  compact = false,
  rotuloNascimento = 'Nome de nascimento',
  rotuloHarmonizado = 'Nome novo',
}: PDFDoubleStarProps) {
  const novo = scoreHarmonizado ?? 0;
  const faixaNovo = faixaNotaPapel(novo);
  const tierNovo = getScoreTierVisual(novo);
  const tierNasc = getScoreTierVisual(scoreNascimento ?? 0);
  const v = (n: number | null) => n ?? 0;
  const chaves = Object.keys(PAPEL) as (keyof DoubleStarNumbers)[];

  return (
    <View style={{ alignItems: 'center', width: '100%' }}>
      <View wrap={false} style={{ alignItems: 'center' }}>
      <PDFEstrelaNome
        score={novo}
        destino={v(harmonizado.destino)}
        expressao={v(harmonizado.expressao)}
        motivacao={v(harmonizado.motivacao)}
        missao={v(harmonizado.missao)}
        impressao={v(harmonizado.impressao)}
        nascimento={{
          destino: v(nascimento.destino),
          expressao: v(nascimento.expressao),
          motivacao: v(nascimento.motivacao),
          missao: v(nascimento.missao),
          impressao: v(nascimento.impressao),
        }}
        scoreNascimento={scoreNascimento ?? 0}
        largura={302}
      />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 10, marginBottom: compact ? 0 : 12 }}>
        {[
          { cor: tierNasc.stroke, texto: `Dentro · ${rotuloNascimento}${scoreNascimento != null ? ` · nota ${scoreNascimento}` : ''}` },
          { cor: tierNovo.stroke, texto: `Fora · ${rotuloHarmonizado}${scoreHarmonizado != null ? ` · nota ${scoreHarmonizado}` : ''}` },
        ].map((l) => (
          <View key={l.texto} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: l.cor, backgroundColor: '#FFFFFF' }} />
            <Text style={{ fontFamily: BODY_FONT, fontSize: 10, color: PDF_COLORS.gray }}>{l.texto}</Text>
          </View>
        ))}
      </View>
      {!compact && (
        <View style={{ width: '100%' }}>
          <PDFEstrelaLegenda
            colunas={2}
            cor={faixaNovo.texto}
            fundoNumero={faixaNovo.fundo}
            tinta="#2A2620"
            corpo="#5C5548"
            pontas={chaves.map((k) => ({
              rotulo: PAPEL[k].rotulo,
              numero: v(harmonizado[k]),
              antes: nascimento[k],
              texto: `${PAPEL[k].papel}${harmonizado[k] ? ` · ${NUMERO_NOMES[harmonizado[k]!] ?? ''}` : ''}`,
            }))}
          />
        </View>
      )}
    </View>
  );
}
