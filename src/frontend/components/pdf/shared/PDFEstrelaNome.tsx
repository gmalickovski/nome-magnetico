import { View, Text, Svg, Circle, Polygon, Text as SvgText } from '@react-pdf/renderer';
import { getScoreTierVisual } from '../../landing/score-tier-visual';
import { BODY_FONT, BODY_FONT_BOLD, TITLE_FONT } from './PDFFonts';
import { faixaNotaPapel } from '../layout/pdfLayoutTheme';

/**
 * Estrela padrão (DEV-359): círculos com o número em cada ponta, sem texto no desenho. O nome e o
 * significado de cada ponta ficam nos cards da legenda, logo abaixo.
 */

export interface PontaEstrela {
  rotulo: string;
  numero: number;
  /** Número do nome de nascimento (versão comparativa: estrela de dentro). */
  antes?: number | null;
  texto?: string;
}

const ORDEM = ['Destino', 'Expressão', 'Motivação', 'Missão', 'Impressão'];

function pontos(cx: number, cy: number, rOut: number, rIn: number) {
  const pts: string[] = [];
  const pontas: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 5; i++) {
    const a = ((-90 + i * 72) * Math.PI) / 180;
    const x = cx + rOut * Math.cos(a);
    const y = cy + rOut * Math.sin(a);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    pontas.push({ x, y });
    const b = ((-54 + i * 72) * Math.PI) / 180;
    pts.push(`${(cx + rIn * Math.cos(b)).toFixed(1)},${(cy + rIn * Math.sin(b)).toFixed(1)}`);
  }
  return { pts: pts.join(' '), pontas };
}

export function PDFEstrelaNome({
  score,
  destino,
  expressao,
  motivacao,
  missao,
  impressao,
  nascimento,
  scoreNascimento,
  largura = 302,
}: {
  score: number;
  destino: number;
  expressao: number;
  motivacao: number;
  missao: number;
  impressao: number;
  /** Versão comparativa: números do nome de nascimento na estrela de dentro. */
  nascimento?: { destino: number; expressao: number; motivacao: number; missao: number; impressao: number } | null;
  scoreNascimento?: number | null;
  largura?: number;
  /** Mantido por compatibilidade; o desenho não tem mais texto. */
  corRotulo?: string;
}) {
  const tier = getScoreTierVisual(score);
  const faixa = faixaNotaPapel(score);
  const W = largura;
  const cx = W / 2;
  // DEV-359 (proposta aprovada no canvas): estrela de fora grande e a de dentro com folga.
  // Mesma proporção da proposta aprovada no canvas: estrela de fora com raio 130 e círculos de 13.
  const rOut = W * 0.43;
  // Altura exata da estrela: ponta de cima até as pontas de baixo (sen 54°), com folga para os círculos.
  const H = Math.round(rOut + rOut * 0.809 + 56);
  const cy = rOut + 28;
  const valores = [destino, expressao, motivacao, missao, impressao];
  const fora = pontos(cx, cy, rOut, rOut * 0.4);
  const dentroDesenho = nascimento ? pontos(cx, cy, rOut * 0.52, rOut * 0.52 * 0.4) : null;
  const nasc = nascimento ? [nascimento.destino, nascimento.expressao, nascimento.motivacao, nascimento.missao, nascimento.impressao] : [];
  const tierNasc = scoreNascimento != null ? getScoreTierVisual(scoreNascimento) : null;
  const faixaNasc = scoreNascimento != null ? faixaNotaPapel(scoreNascimento) : null;

  return (
    <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <Polygon points={fora.pts} fill={tier.stroke} fillOpacity={0.14} stroke={tier.stroke} strokeWidth={2.2} />
      {dentroDesenho && tierNasc && (
        <Polygon points={dentroDesenho.pts} fill={tierNasc.stroke} fillOpacity={0.14} stroke={tierNasc.stroke} strokeWidth={1.6} />
      )}
      {fora.pontas.map((pt, i) => (
        <Circle key={`c-${i}`} cx={pt.x} cy={pt.y} r={13} fill="#FFFFFF" stroke={tier.stroke} strokeWidth={1.6} />
      ))}
      {fora.pontas.map((pt, i) => (
        <SvgText key={`t-${i}`} x={pt.x} y={pt.y + 5.5} textAnchor="middle" fill={faixa.texto} style={{ fontFamily: TITLE_FONT, fontSize: 15 }}>
          {String(valores[i])}
        </SvgText>
      ))}
      {dentroDesenho && tierNasc && faixaNasc && dentroDesenho.pontas.map((pt, i) => (
        <Circle key={`cn-${i}`} cx={pt.x} cy={pt.y} r={10.5} fill="#FFFFFF" stroke={tierNasc.stroke} strokeWidth={1.3} />
      ))}
      {dentroDesenho && faixaNasc && dentroDesenho.pontas.map((pt, i) => (
        <SvgText key={`tn-${i}`} x={pt.x} y={pt.y + 4.5} textAnchor="middle" fill={faixaNasc.texto} style={{ fontFamily: TITLE_FONT, fontSize: 12 }}>
          {String(nasc[i])}
        </SvgText>
      ))}
    </Svg>
  );
}

/** Cards da legenda: número grande no círculo, nome da ponta e o significado. */
export function PDFEstrelaLegenda({
  pontas,
  cor,
  fundoNumero,
  tinta,
  corpo,
  colunas = 1,
}: {
  pontas: PontaEstrela[];
  cor: string;
  fundoNumero: string;
  tinta: string;
  corpo: string;
  colunas?: 1 | 2;
}) {
  const ordenadas = [...pontas].sort((a, b) => ORDEM.indexOf(a.rotulo) - ORDEM.indexOf(b.rotulo));
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {ordenadas.map((p) => (
        <View
          key={p.rotulo}
          wrap={false}
          style={{ width: colunas === 2 ? '49%' : '100%', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 14, paddingVertical: 6, paddingHorizontal: 10 }}
        >
          <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 1.6, borderColor: cor, backgroundColor: fundoNumero, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: TITLE_FONT, fontSize: 15, color: cor }}>{p.numero}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10.5, color: tinta }}>
              {p.rotulo}
              {p.antes != null && p.antes !== p.numero ? `  ·  era ${p.antes}` : p.antes != null ? '  ·  igual' : ''}
            </Text>
            {p.texto ? <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.4, color: corpo }}>{p.texto}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}
