/**
 * Seções modulares do novo PDF pago do Nome Social (DEV-327 / DEV-322).
 *
 * Implementa:
 *  - PDFResumoNomeSocial (resumo de 1 página após o Sumário)
 *  - PDFParte2OQueMuda (O veredito + Estrela/Teia + Antes e depois + Saiu/Entrou/Continua)
 *  - PDFParte3NomeNovo (números que mudaram e arquétipo do nome novo)
 *  - PDFAnexoTriangulos (uma página por nome e dimensão complementar)
 *  - PDFAnexoCiclosDoNome (Ciclos do nome com os arcanos de trânsito, período aproximado)
 *
 * Tudo lê tokens de `pdfLayoutTheme.ts` e usa os blocos de `PDFLayoutBlocks.tsx`.
 */
import { textoArcanoNoPdf } from '../shared/pdfTextoArcano';
import { Link, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import type { ContextualRadarAxis } from '../../../../shared/interactive-engine/motor-radar';
import { resolveRadarContext } from '../../../../shared/interactive-engine/radar-context';
import type { TipoCompatibilidade } from '../../../../backend/numerology/harmonization';
import type { TodosTriangulos, Bloqueio, Triangulo } from '../../../../backend/numerology/triangle';
import type { DebitoCarmicoInfo, LicaoCarmica, TendenciaOculta } from '../../../../backend/numerology/karmic';
import type { Arquetipo } from '../../../../backend/numerology/archetypes';
import { getArcano } from '../../../../backend/numerology/arcanos';
import {
  DESTINO_DESC,
  EXPRESSAO_DESC,
  MOTIVACAO_DESC,
  IMPRESSAO_DESC,
  MISSAO_DESC,
  NUMERO_NOMES,
  NUMERO_PALAVRAS_CHAVE,
} from '../../../../backend/numerology/interpretations';
import { PDFPageHeader } from '../shared/PDFPageHeader';
import { PDFFooter } from '../shared/PDFFooter';
import { agruparTriangulosComplementares, DIMENSAO_TITULO, DIMENSOES_COMPLEMENTARES } from '../shared/pdfTriangulosIguais';
import { PDFSectionAnchor } from '../shared/PDFSectionAnchor';
import { PDFDoubleStar, type DoubleStarNumbers } from '../shared/PDFDoubleStar';
import { PDFMapaVibracional } from '../shared/PDFMapaVibracional';
import { TrianguloPiramideInline } from '../shared/PDFMarkdownRenderer';
import {
  COR_FIXA,
  LAYOUT_THEME_PADRAO,
  faixaNotaPapel,
  rotuloCompatibilidade,
  type PdfLayoutTheme,
} from './pdfLayoutTheme';
import { Card, Chip, H1, H2, H3, H4, Nota, P, SeloParte } from './PDFLayoutBlocks';
import { LEITURA } from '../../../../shared/textos/leitura-telas';

export interface CincoNumerosSnapshot {
  destino: number | null;
  expressao: number | null;
  motivacao: number | null;
  impressao: number | null;
  missao: number | null;
}

export interface NomeSocialSharedLayoutProps {
  nomeNascimento: string;
  nomeParaExibir: string;
  isDifferentName: boolean;
  cincoNumNasc: CincoNumerosSnapshot;
  cincoNumSocial: CincoNumerosSnapshot;
  scoreNasc: number;
  scoreSocial: number;
  compatNasc: TipoCompatibilidade;
  compatSocial: TipoCompatibilidade;
  triangulosNasc: TodosTriangulos;
  triangulosSocial: TodosTriangulos;
  bloqueiosNasc: Bloqueio[];
  bloqueiosSocial: Bloqueio[];
  bloqueiosEliminados: Bloqueio[];
  bloqueiosRestantes: Bloqueio[];
  debitosNasc: DebitoCarmicoInfo[];
  debitosSocial: DebitoCarmicoInfo[];
  debitosAliviados: DebitoCarmicoInfo[];
  debitosFixos: DebitoCarmicoInfo[];
  licoesNasc: LicaoCarmica[];
  licoesSocial: LicaoCarmica[];
  licoesEliminadas: LicaoCarmica[];
  licoesNovas: LicaoCarmica[];
  tendenciasNasc: TendenciaOculta[];
  tendenciasSocial: TendenciaOculta[];
  tendenciasEliminadas: TendenciaOculta[];
  tendenciasNovas: TendenciaOculta[];
  arquetipoNasc: Arquetipo;
  arquetipoSocial: Arquetipo;
  arquetipoHarmonizadoNota: string;
  nascStarNumbers: DoubleStarNumbers;
  socialStarNumbers: DoubleStarNumbers;
  radarBirth: ContextualRadarAxis[];
  radarSelected: ContextualRadarAxis[];
  radarContext: ReturnType<typeof resolveRadarContext>;
  letrasNomeBatismo: string[];
  letrasNome: string[];
  theme?: PdfLayoutTheme;
}

const pageStyles = StyleSheet.create({
  page: {
    paddingTop: 48,
    paddingBottom: 68,
    paddingHorizontal: 46,
  },
});

function firstSentence(text?: string | null): string {
  if (!text) return '';
  const match = text.match(/^[^.!?]+[.!?]/);
  return match ? match[0].trim() : text.trim();
}

function formatArcanoShort(n: number | null | undefined): string {
  if (n == null) return '—';
  const arc = getArcano(n);
  return `${n} · ${arc.nome}`;
}

function compatRank(c: TipoCompatibilidade): number {
  return c === 'favoravel' ? 2 : c === 'neutro' ? 1 : 0;
}

type SignalKind = 'melhorou' | 'igual' | 'mudou' | 'atencao';

interface ComparisonRow {
  item: string;
  antes: string;
  depois: string;
  antesColor?: string;
  depoisColor?: string;
  sinal: SignalKind;
  sentido: string;
}

function buildComparisonRows(props: NomeSocialSharedLayoutProps): ComparisonRow[] {
  const {
    scoreNasc,
    scoreSocial,
    bloqueiosNasc,
    bloqueiosSocial,
    compatNasc,
    compatSocial,
    cincoNumNasc,
    cincoNumSocial,
    triangulosNasc,
    triangulosSocial,
    tendenciasNasc,
    tendenciasSocial,
    debitosNasc,
    debitosSocial,
    licoesNasc,
    licoesSocial,
    licoesNovas,
    licoesEliminadas,
  } = props;

  const faixaNasc = faixaNotaPapel(scoreNasc);
  const faixaSocial = faixaNotaPapel(scoreSocial);

  const scoreSinal: SignalKind =
    scoreSocial > scoreNasc ? 'melhorou' : scoreSocial < scoreNasc ? 'atencao' : 'igual';
  const scoreSentido =
    scoreSocial > scoreNasc
      ? 'O nome novo combina melhor com a sua data de nascimento.'
      : scoreSocial < scoreNasc
        ? 'A nota caiu em relação ao nome de nascimento.'
        : 'Mesma pontuação geral em relação ao nascimento.';

  const bNasc = bloqueiosNasc.filter((b) => b.triangulos.includes('vida')).length;
  const bSocial = bloqueiosSocial.filter((b) => b.triangulos.includes('vida')).length;
  const bloqSinal: SignalKind = bSocial < bNasc ? 'melhorou' : bSocial > bNasc ? 'atencao' : 'igual';
  const bloqSentido =
    bSocial === 0 && bNasc > 0
      ? 'Nenhuma sequência repetida no Triângulo da Vida.'
      : bSocial < bNasc
        ? `Reduziu de ${bNasc} para ${bSocial} ${pl(bSocial, 'sequência repetida', 'sequências repetidas')}.`
        : bSocial === 0
          ? 'Segue sem sequências repetidas no Triângulo da Vida.'
          : `${bSocial} ${pl(bSocial, 'sequência repetida ainda ativa', 'sequências repetidas ainda ativas')}.`;

  const cRankNasc = compatRank(compatNasc);
  const cRankSocial = compatRank(compatSocial);
  const compatSinal: SignalKind =
    cRankSocial > cRankNasc ? 'melhorou' : cRankSocial < cRankNasc ? 'atencao' : 'igual';
  const compatSentido =
    compatSocial === 'favoravel'
      ? 'Expressão e Destino conversam em harmonia.'
      : compatSocial === 'neutro'
        ? 'Relação neutra entre Expressão e Destino.'
        : 'Expressão e Destino em Tensão Vibracional.';

  const expChanged = cincoNumNasc.expressao !== cincoNumSocial.expressao;
  const expSinal: SignalKind = expChanged ? 'mudou' : 'igual';
  const expKw = cincoNumSocial.expressao ? NUMERO_PALAVRAS_CHAVE[cincoNumSocial.expressao] : '';

  const motKw = cincoNumSocial.motivacao ? NUMERO_PALAVRAS_CHAVE[cincoNumSocial.motivacao] : '';
  const impKw = cincoNumSocial.impressao ? NUMERO_PALAVRAS_CHAVE[cincoNumSocial.impressao] : '';

  const arcNasc = triangulosNasc.vida?.arcanoRegente ?? null;
  const arcSocial = triangulosSocial.vida?.arcanoRegente ?? null;
  const arcChanged = arcNasc !== arcSocial;
  const arcSocialObj = arcSocial != null ? getArcano(arcSocial) : null;

  const tNasc = tendenciasNasc.length;
  const tSocial = tendenciasSocial.length;
  const tendSinal: SignalKind = tSocial < tNasc ? 'melhorou' : tSocial > tNasc ? 'atencao' : 'igual';
  const tendSentido =
    tSocial < tNasc
      ? `Reduziu de ${tNasc} para ${tSocial} ${pl(tSocial, 'excesso de repetição', 'excessos de repetição')}.`
      : tSocial > tNasc
        ? `Subiu para ${tSocial} ${pl(tSocial, 'tendência oculta', 'tendências ocultas')}.`
        : tSocial === 0
          ? 'Sem excessos numéricos no nome.'
          : `Mantém ${tSocial} ${pl(tSocial, 'tendência oculta', 'tendências ocultas')}.`;

  const dNasc = debitosNasc.length;
  const dSocial = debitosSocial.length;
  const debSinal: SignalKind = dSocial < dNasc ? 'melhorou' : dSocial > dNasc ? 'atencao' : 'igual';
  const debSentido =
    dSocial < dNasc
      ? `Aliviou de ${dNasc} para ${dSocial} ${pl(dSocial, 'débito kármico', 'débitos kármicos')}.`
      : dSocial > dNasc
        ? 'Surgiu um débito kármico novo para trabalhar com consciência.'
        : dSocial === 0
          ? 'Sem débitos kármicos ativos.'
          : `Mantém ${dSocial} ${pl(dSocial, 'débito kármico', 'débitos kármicos')}.`;

  return [
    {
      item: 'Nota do nome',
      antes: String(scoreNasc),
      depois: String(scoreSocial),
      antesColor: faixaNasc.texto,
      depoisColor: faixaSocial.texto,
      sinal: scoreSinal,
      sentido: scoreSentido,
    },
    {
      item: 'Bloqueios na Vida',
      antes: String(bNasc),
      depois: String(bSocial),
      sinal: bloqSinal,
      sentido: bloqSentido,
    },
    {
      item: 'Compatibilidade',
      antes: rotuloCompatibilidade(compatNasc),
      depois: rotuloCompatibilidade(compatSocial),
      sinal: compatSinal,
      sentido: compatSentido,
    },
    {
      item: 'Expressão',
      antes: String(cincoNumNasc.expressao ?? '—'),
      depois: String(cincoNumSocial.expressao ?? '—'),
      sinal: expSinal,
      sentido: expChanged
        ? `Nova forma de agir: ${expKw.toLowerCase()}.`
        : `Mantém o perfil ${expKw.toLowerCase()}.`,
    },
    {
      item: 'Motivação',
      antes: String(cincoNumNasc.motivacao ?? '—'),
      depois: String(cincoNumSocial.motivacao ?? '—'),
      sinal: cincoNumNasc.motivacao === cincoNumSocial.motivacao ? 'igual' : 'mudou',
      sentido: motKw ? `Impulso interno voltado a ${motKw.toLowerCase()}.` : 'Sem alteração relevante.',
    },
    {
      item: 'Impressão',
      antes: String(cincoNumNasc.impressao ?? '—'),
      depois: String(cincoNumSocial.impressao ?? '—'),
      sinal: cincoNumNasc.impressao === cincoNumSocial.impressao ? 'igual' : 'mudou',
      sentido: impKw ? `Primeira impressão ligada a ${impKw.toLowerCase()}.` : 'Sem alteração relevante.',
    },
    {
      item: 'Arcano regente',
      antes: arcNasc != null ? String(arcNasc) : '—',
      depois: arcSocial != null ? String(arcSocial) : '—',
      sinal: arcChanged ? 'mudou' : 'igual',
      sentido: arcSocialObj
        ? arcChanged
          ? `${arcSocialObj.nome} passa a reger o Triângulo da Vida.`
          : `${arcSocialObj.nome} segue como força central.`
        : 'Sem alteração.',
    },
    {
      item: 'Tendências ocultas',
      antes: String(tNasc),
      depois: String(tSocial),
      sinal: tendSinal,
      sentido: tendSentido,
    },
    {
      item: 'Lições kármicas',
      antes: licoesNasc.map((l) => l.numero).join(', ') || 'Nenhuma',
      depois: licoesSocial.map((l) => l.numero).join(', ') || 'Nenhuma',
      sinal: licoesNovas.length ? 'atencao' : licoesEliminadas.length ? 'melhorou' : 'igual',
      sentido: licoesNovas.length ? `Novas: ${licoesNovas.map((l) => l.numero).join(', ')}.`
        : licoesEliminadas.length ? 'O nome passou a ter letras correspondentes às lições removidas.' : 'São as mesmas lições.',
    },
    {
      item: 'Débitos kármicos',
      antes: String(dNasc),
      depois: String(dSocial),
      sinal: debSinal,
      sentido: debSentido,
    },
  ];
}


/** Plural simples por quantidade (evita "(s)" no texto). */
function pl(n: number, um: string, varios: string): string {
  return n === 1 ? um : varios;
}

// ── 1. RESUMO DE 1 PÁGINA ────────────────────────────────────────────────────

export function PDFResumoNomeSocial(props: NomeSocialSharedLayoutProps) {
  const {
    nomeNascimento,
    nomeParaExibir,
    cincoNumNasc,
    cincoNumSocial,
    scoreNasc,
    scoreSocial,
    compatNasc,
    compatSocial,
    bloqueiosNasc,
    bloqueiosSocial,
    theme = LAYOUT_THEME_PADRAO,
  } = props;

  const faixaNasc = faixaNotaPapel(scoreNasc);
  const faixaSocial = faixaNotaPapel(scoreSocial);
  const bloqueiosVidaNasc = bloqueiosNasc.filter((b) => b.triangulos.includes('vida')).length;
  const bloqueiosVidaSocial = bloqueiosSocial.filter((b) => b.triangulos.includes('vida')).length;

  const numRows: Array<{ nome: string; antes: number | null; depois: number | null; sentido: string }> = [
    {
      nome: 'Expressão',
      antes: cincoNumNasc.expressao,
      depois: cincoNumSocial.expressao,
      sentido: cincoNumSocial.expressao
        ? `${NUMERO_NOMES[cincoNumSocial.expressao] ?? ''} — como você se manifesta no mundo.`
        : '',
    },
    {
      nome: 'Motivação',
      antes: cincoNumNasc.motivacao,
      depois: cincoNumSocial.motivacao,
      sentido: cincoNumSocial.motivacao
        ? `${NUMERO_NOMES[cincoNumSocial.motivacao] ?? ''} — o que move suas escolhas por dentro.`
        : '',
    },
    {
      nome: 'Impressão',
      antes: cincoNumNasc.impressao,
      depois: cincoNumSocial.impressao,
      sentido: cincoNumSocial.impressao
        ? `${NUMERO_NOMES[cincoNumSocial.impressao] ?? ''} — como as pessoas tendem a perceber você.`
        : '',
    },
    {
      nome: 'Missão',
      antes: cincoNumNasc.missao,
      depois: cincoNumSocial.missao,
      sentido: cincoNumSocial.missao
        ? `${NUMERO_NOMES[cincoNumSocial.missao] ?? ''} — direção prática do primeiro nome.`
        : '',
    },
    {
      nome: 'Destino',
      antes: cincoNumNasc.destino,
      depois: cincoNumSocial.destino,
      sentido: 'Igual: vem da data de nascimento.',
    },
  ];

  const frase1 =
    bloqueiosVidaSocial === 0 && bloqueiosVidaNasc > 0
      ? `1. ${pl(bloqueiosVidaNasc, 'A sequência repetida', `As ${bloqueiosVidaNasc} sequências repetidas`)} do Triângulo da Vida não ${pl(bloqueiosVidaNasc, 'aparece', 'aparecem')} no nome novo.`
      : bloqueiosSocial.length < bloqueiosNasc.length
        ? `1. As sequências repetidas (Triângulo da Vida e leituras complementares) caem de ${bloqueiosNasc.length} para ${bloqueiosSocial.length}.`
        : bloqueiosSocial.length === 0
          ? '1. Sem sequências repetidas no Triângulo da Vida nem nas leituras complementares.'
          : `1. O nome mantém ${bloqueiosSocial.length} ${pl(bloqueiosSocial.length, 'sequência repetida', 'sequências repetidas')} entre o Triângulo da Vida e as leituras complementares.`;

  const frase2 =
    cincoNumNasc.expressao !== cincoNumSocial.expressao
      ? `2. A Expressão passa de ${cincoNumNasc.expressao ?? '—'} para ${cincoNumSocial.expressao ?? '—'} em relação ao seu Destino ${cincoNumNasc.destino ?? '—'} (${rotuloCompatibilidade(compatSocial).toLowerCase()}).`
      : `2. A Expressão segue em ${cincoNumSocial.expressao ?? '—'} diante do seu Destino ${cincoNumNasc.destino ?? '—'} (${rotuloCompatibilidade(compatSocial).toLowerCase()}).`;

  const frase3 = '3. O Destino e os débitos da data de nascimento continuam os mesmos: o nome não muda a data.';

  return (
    <Page size="A4" style={[pageStyles.page, { backgroundColor: theme.paginaFundo, fontFamily: theme.fonteTexto, color: theme.tintaSuave }]}>
      <PDFSectionAnchor id="pdf-resumo" bookmark={{ title: 'Resumo em 1 página', fit: true }} />
      <PDFPageHeader subtitle={`${nomeParaExibir} — Resumo`} />

      <View style={{ marginBottom: 12 }}>
        <H3 theme={theme}>Seu relatório em 1 página</H3>
        <H1 theme={theme}>{nomeParaExibir}</H1>
        <P theme={theme} size={9.5}>
          O nome escolhido para assinar no dia a dia, comparado ao seu nome de nascimento, {nomeNascimento}.
        </P>
      </View>

      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
        <Card theme={theme} style={{ flex: 1 }}>
          <Nota theme={theme}>NOTA DO NOME</Nota>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 4, marginBottom: 2 }}>
            <Text style={{ fontFamily: theme.fonteTitulo, fontSize: 21, color: faixaNasc.texto }}>{scoreNasc}</Text>
            <Text style={{ fontFamily: theme.fonteTexto, fontSize: 10, color: theme.apagado, marginHorizontal: 5 }}>para</Text>
            <Text style={{ fontFamily: theme.fonteTitulo, fontSize: 21, color: faixaSocial.texto }}>{scoreSocial}</Text>
          </View>
          <Nota theme={theme}>{faixaNasc.rotulo} para {faixaSocial.rotulo}</Nota>
        </Card>

        <Card theme={theme} style={{ flex: 1 }}>
          <Nota theme={theme}>BLOQUEIOS NA VIDA</Nota>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 4, marginBottom: 2 }}>
            <Text style={{ fontFamily: theme.fonteTitulo, fontSize: 21, color: bloqueiosVidaNasc > 0 ? COR_FIXA.bloqueioTexto : theme.tinta }}>{bloqueiosVidaNasc}</Text>
            <Text style={{ fontFamily: theme.fonteTexto, fontSize: 10, color: theme.apagado, marginHorizontal: 5 }}>para</Text>
            <Text
              style={{
                fontFamily: theme.fonteTitulo,
                fontSize: 21,
                color: bloqueiosVidaSocial > 0 ? COR_FIXA.bloqueioTexto : theme.tinta,
              }}
            >
              {bloqueiosVidaSocial}
            </Text>
          </View>
          <Nota theme={theme}>Triângulo da Vida</Nota>
        </Card>

        <Card theme={theme} fundo={COR_FIXA.arcanoFundo} style={{ flex: 1 }}>
          <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 7.5, color: COR_FIXA.arcanoTexto, letterSpacing: 0.8, textTransform: 'uppercase' }}>
            COMPATIBILIDADE
          </Text>
          <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 11, color: COR_FIXA.arcanoTexto, marginTop: 5, marginBottom: 3, lineHeight: 1.25 }}>
            {rotuloCompatibilidade(compatSocial)}
          </Text>
          <Text style={{ fontFamily: theme.fonteTexto, fontSize: 8, color: COR_FIXA.arcanoTexto }}>
            antes: {rotuloCompatibilidade(compatNasc)}
          </Text>
        </Card>
      </View>

      <View style={{ marginBottom: 12 }}>
        <H2 theme={theme}>Os 5 números, antes e depois</H2>
        <View style={{ gap: 5 }}>
          {numRows.map((n) => {
            const changed = n.antes !== n.depois;
            return (
              <Card key={n.nome} theme={theme} style={{ paddingVertical: 8, paddingHorizontal: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ width: 88 }}>
                    <H4 theme={theme}>{n.nome}</H4>
                  </View>
                  <Text style={{ width: 28, fontFamily: theme.fonteTitulo, fontSize: 15, color: theme.apagado, textAlign: 'center' }}>
                    {n.antes ?? '—'}
                  </Text>
                  <Text style={{ width: 24, fontFamily: theme.fonteTexto, fontSize: 8.5, color: theme.apagado, textAlign: 'center' }}>para</Text>
                  <Text style={{ width: 28, fontFamily: theme.fonteTitulo, fontSize: 15, color: changed ? theme.destaqueTexto : theme.tinta, textAlign: 'center' }}>
                    {n.depois ?? '—'}
                  </Text>
                  <Text style={{ flex: 1, fontFamily: theme.fonteTexto, fontSize: 8.5, color: theme.tintaSuave, marginLeft: 8, lineHeight: 1.4 }}>
                    {n.sentido}
                  </Text>
                </View>
              </Card>
            );
          })}
        </View>
      </View>

      <View style={{ marginBottom: 12 }}>
        <H2 theme={theme}>O que isso quer dizer</H2>
        <View style={{ gap: 5 }}>
          <P theme={theme} size={9.5}>{frase1}</P>
          <P theme={theme} size={9.5}>{frase2}</P>
          <P theme={theme} size={9.5}>{frase3}</P>
        </View>
      </View>

      <Card theme={theme} alt style={{ marginTop: 'auto' }}>
        <H4 theme={theme}>Por onde seguir</H4>
        <P theme={theme} size={8.5}>
          A Parte 1 detalha o nome de nascimento. A Parte 2 mostra o que muda, item por item. A Parte 3 apresenta o seu nome novo, e o guia de uso fica na Parte 4.
        </P>
      </Card>

      <PDFFooter />
    </Page>
  );
}

// ── 2. PARTE 2: O QUE MUDA PARA VOCÊ ─────────────────────────────────────────

export function PDFParte2OQueMuda(props: NomeSocialSharedLayoutProps) {
  const {
    nomeParaExibir,
    isDifferentName,
    cincoNumNasc,
    scoreNasc,
    scoreSocial,
    debitosFixos,
    nascStarNumbers,
    socialStarNumbers,
    radarBirth,
    radarSelected,
    radarContext,
    bloqueiosEliminados,
    bloqueiosRestantes,
    licoesEliminadas,
    licoesNovas,
    licoesSocial,
    tendenciasEliminadas,
    tendenciasNovas,
    tendenciasSocial,
    debitosAliviados,
    debitosNasc,
    debitosSocial,
    triangulosNasc,
    triangulosSocial,
    bloqueiosSocial,
    letrasNome,
    theme = LAYOUT_THEME_PADRAO,
  } = props;

  const rows = buildComparisonRows(props);
  const improvedRows = rows.filter((r) => r.sinal === 'melhorou');
  const equalRows = rows.filter((r) => r.sinal === 'igual');
  const changedRows = rows.filter((r) => r.sinal === 'mudou');
  const tendenciasQueSeguem = tendenciasSocial.filter((t) => !tendenciasNovas.some((nova) => nova.numero === t.numero));
  const licoesQueSeguem = licoesSocial.filter((l) => !licoesNovas.some((nova) => nova.numero === l.numero));
  const attentionRows = rows.filter((r) => r.sinal === 'atencao');

  const faixaNasc = faixaNotaPapel(scoreNasc);
  const faixaSocial = faixaNotaPapel(scoreSocial);

  const bloqNovos = props.bloqueiosSocial.filter(
    (bs) => bs.triangulos.includes('vida') && !props.bloqueiosNasc.some((bn) => bn.triangulos.includes('vida') && bn.codigo === bs.codigo),
  );
  const debitosNovos = debitosSocial.filter(
    (ds) => !debitosNasc.some((dn) => dn.numero === ds.numero),
  );

  const saiuItens: string[] = [
    ...(bloqueiosEliminados.length > 0
      ? [`Bloqueios removidos na Vida: ${bloqueiosEliminados.map((b) => b.codigo).join(', ')}.`]
      : []),
    ...(tendenciasEliminadas.length > 0
      ? [`Tendências ocultas removidas: ${tendenciasEliminadas.map((t) => t.numero).join(', ')}.`]
      : []),
    ...(licoesEliminadas.length > 0
      ? [`Lições kármicas preenchidas: ${licoesEliminadas.map((l) => l.numero).join(', ')}.`]
      : []),
    ...(debitosAliviados.length > 0
      ? [`Débitos aliviados: ${debitosAliviados.map((d) => d.numero).join(', ')}.`]
      : []),
  ];

  const entrouItens: string[] = [
    ...(bloqNovos.length > 0
      ? [`Bloqueios novos na Vida: ${bloqNovos.map((b) => b.codigo).join(', ')}.`]
      : []),
    ...(debitosNovos.length > 0
      ? [`Débito kármico novo: ${debitosNovos.map((d) => d.numero).join(', ')}.`]
      : []),
    ...(tendenciasNovas.length > 0
      ? [`Tendência oculta nova: ${tendenciasNovas.map((t) => t.numero).join(', ')}.`]
      : []),
    ...(licoesNovas.length > 0
      ? [`Lição kármica nova: ${licoesNovas.map((l) => l.numero).join(', ')}.`]
      : []),
  ];

  const continuaItens: string[] = [
    ...(props.compatSocial === 'desfavoravel' && props.compatNasc === 'desfavoravel' ? ['A Tensão Vibracional entre Expressão e Destino continua.'] : []),
    ...(debitosFixos.length > 0
      ? [`${pl(debitosFixos.length, 'Débito da data', 'Débitos da data')}: ${debitosFixos.map((d) => d.numero).join(', ')} (${pl(debitosFixos.length, 'imutável', 'imutáveis')}).`]
      : []),
    ...(licoesQueSeguem.length > 0
      ? [`Lições que seguem: ${licoesQueSeguem.map((l) => l.numero).join(', ')}.`]
      : []),
    ...(tendenciasQueSeguem.length > 0
      ? [`Tendências que seguem: ${tendenciasQueSeguem.map((t) => t.numero).join(', ')}.`]
      : []),
    ...(bloqueiosRestantes.length > 0
      ? [`Bloqueios ainda presentes na Vida: ${bloqueiosRestantes.map((b) => b.codigo).join(', ')}.`]
      : []),
  ];

  const triVidaLen = triangulosSocial.vida?.linhas[0]?.length ?? 1;
  // DEV-359: o triângulo sempre ocupa a largura inteira; os arcanos ficam embaixo, um sobre o outro.
  const fullWidthTriCell = Math.min(18, Math.max(5, Math.floor(430 / triVidaLen) - 1));

  const bloqueiosVidaSocial = bloqueiosSocial.filter((b) => b.triangulos.includes('vida'));

  const arcanoNascimento = triangulosNasc.vida?.arcanoRegente;
  const arcanoNomeNovo = triangulosSocial.vida?.arcanoRegente;

  return (
    <>
      {/* Página A: O Veredito + Estrela Comparativa + Mapa Vibracional + O que o nome não muda */}
      <Page size="A4" style={[pageStyles.page, { backgroundColor: theme.paginaFundo, fontFamily: theme.fonteTexto, color: theme.tintaSuave }]}>
        <PDFSectionAnchor id="pdf-harmonizacao" bookmark={{ title: 'Parte 2 · Harmonização — O que muda para você', fit: true }} />
        <PDFPageHeader subtitle={`${nomeParaExibir} — Parte 2`} />

        <SeloParte theme={theme}>Parte 2 · Harmonização — O que muda para você</SeloParte>
        <View style={{ marginBottom: 10 }}>
          <H1 theme={theme}>O veredito</H1>
          <P theme={theme} size={9.5}>
            {isDifferentName
              ? `Em uma página: o que melhora, o que continua igual e o que pede atenção quando você passa a assinar ${nomeParaExibir}.`
              : `Em uma página: o que permanece igual no cálculo e o que merece atenção na leitura de ${nomeParaExibir}.`}
          </P>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
          <Card theme={theme} fundo={COR_FIXA.melhorouFundo} style={{ flex: 1 }}>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 7.5, color: COR_FIXA.melhorouTexto, letterSpacing: 0.9, textTransform: 'uppercase', marginBottom: 3 }}>
              Melhorou · {improvedRows.length}
            </Text>
            <Text style={{ fontFamily: theme.fonteTexto, fontSize: 8.5, color: COR_FIXA.melhorouTexto, lineHeight: 1.4 }}>
              {improvedRows.length > 0
                ? improvedRows.map((r) => r.item).join(', ') + '.'
                : 'Nenhuma mudança para cima nos itens comparados.'}
            </Text>
          </Card>

          <Card theme={theme} fundo={COR_FIXA.igualFundo} style={{ flex: 1 }}>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 7.5, color: COR_FIXA.igualTexto, letterSpacing: 0.9, textTransform: 'uppercase', marginBottom: 3 }}>
              Igual · {equalRows.length}
            </Text>
            <Text style={{ fontFamily: theme.fonteTexto, fontSize: 8.5, color: COR_FIXA.igualTexto, lineHeight: 1.4 }}>
              {equalRows.length > 0
                ? equalRows.map((r) => r.item).join(', ') + '.'
                : 'Todos os itens tiveram alteração.'}
            </Text>
          </Card>

          <Card theme={theme} fundo={COR_FIXA.bloqueioFundo} style={{ flex: 1 }}>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 7.5, color: COR_FIXA.bloqueioTexto, letterSpacing: 0.9, textTransform: 'uppercase', marginBottom: 3 }}>
              Piorou · {attentionRows.length}
            </Text>
            <Text style={{ fontFamily: theme.fonteTexto, fontSize: 8.5, color: COR_FIXA.bloqueioTexto, lineHeight: 1.4 }}>
              {attentionRows.length > 0
                ? attentionRows.map((r) => r.item).join(', ') + '.'
                : 'Nenhum ponto novo de atenção identificado.'}
            </Text>
          </Card>
        </View>

        {changedRows.length > 0 && (
          <Nota theme={theme}>Mudou: {changedRows.map((r) => r.item).join(', ')}. Mudança de leitura, sem sinal de melhora ou piora.</Nota>
        )}

        <Card theme={theme} alt style={{ marginBottom: 12 }}>
          <H4 theme={theme}>O que o nome não muda</H4>
          <P theme={theme} size={8.5}>
            O Destino ({cincoNumNasc.destino ?? '—'})
            {debitosFixos.length > 0
              ? ` e ${pl(debitosFixos.length, 'o débito kármico', 'os débitos kármicos')} ${debitosFixos.map((d) => d.numero).join(', ')} vêm`
              : ' vem'}{' '}
            da data de nascimento. Eles seguem iguais com qualquer nome e representam aprendizados para a vida toda.
          </P>
        </Card>

        {/* DEV-359: estrela sozinha na linha (fontes legíveis) e mapa vibracional logo abaixo. */}
        <View style={{ marginBottom: 12 }}>
          <View wrap={false} style={{ alignItems: 'center', marginBottom: 10, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12 }}>
            <PDFSectionAnchor id="pdf-harmonizacao-estrela" bookmark={{ title: 'Estrela comparativa', fit: true }} />
            <View style={{ alignSelf: 'flex-start', marginBottom: 4 }}>
              <H3 theme={theme}>Estrela comparativa</H3>
            </View>
            <PDFDoubleStar
              nascimento={nascStarNumbers}
              harmonizado={socialStarNumbers}
              scoreNascimento={scoreNasc}
              scoreHarmonizado={scoreSocial}
              svgWidth={290}
            />
          </View>

        </View>


        <PDFFooter />
      </Page>

      <Page size="A4" style={[pageStyles.page, { backgroundColor: theme.paginaFundo, fontFamily: theme.fonteTexto, color: theme.tintaSuave }]}>
        <PDFPageHeader subtitle={`${nomeParaExibir} — Parte 2`} />
          <Card theme={theme} style={{ alignItems: 'center' }}>
            <PDFSectionAnchor id="pdf-harmonizacao-mapa" bookmark={{ title: 'Mapa Vibracional', fit: true }} />
            <View style={{ alignSelf: 'flex-start', marginBottom: 4 }}>
              <H3 theme={theme}>Mapa Vibracional</H3>
            </View>
            <PDFMapaVibracional
              birth={radarBirth}
              selected={radarSelected}
              birthScore={scoreNasc}
              selectedScore={scoreSocial}
              hasContext={radarContext.hasContext}
              areaFoco={radarContext.areaFoco}
              usos={radarContext.ondeAssinaRaw}
              compactWebOnly
            />
          </Card>

        <PDFFooter />
      </Page>

      {/* Página B: Tabela Antes e Depois + Saiu, entrou e continua */}
      <Page size="A4" style={[pageStyles.page, { backgroundColor: theme.paginaFundo, fontFamily: theme.fonteTexto, color: theme.tintaSuave }]}>
        <PDFSectionAnchor id="pdf-harmonizacao-comparativa" bookmark={{ title: 'Antes e depois, item por item', fit: true }} />
        <PDFPageHeader subtitle={`${nomeParaExibir} — Parte 2`} />

        <View style={{ marginBottom: 10 }}>
          <H3 theme={theme}>O que muda para você</H3>
          <H2 theme={theme}>Antes e depois, item por item</H2>
          <P theme={theme} size={9}>
            {isDifferentName
              ? 'Uma linha por item. A coluna da direita resume, em uma frase, o que a mudança representa no dia a dia.'
              : 'A coluna da direita explica cada item no dia a dia.'}
          </P>
        </View>

        <PDFSectionAnchor id="pdf-harmonizacao-corpo" bookmark={{ title: 'Tabela comparativa', fit: true }} />
        <View style={{ flexDirection: 'row', paddingHorizontal: 10, paddingBottom: 4, gap: 6 }}>
          <Text style={{ width: 92, fontSize: 7.5, fontFamily: theme.fonteTextoBold, color: theme.apagado, textTransform: 'uppercase', letterSpacing: 0.7 }}>Item</Text>
          <Text style={{ width: 58, fontSize: 7.5, fontFamily: theme.fonteTextoBold, color: theme.apagado, textTransform: 'uppercase', letterSpacing: 0.7 }}>Antes</Text>
          <Text style={{ width: 58, fontSize: 7.5, fontFamily: theme.fonteTextoBold, color: theme.apagado, textTransform: 'uppercase', letterSpacing: 0.7 }}>Depois</Text>
          <Text style={{ width: 72, fontSize: 7.5, fontFamily: theme.fonteTextoBold, color: theme.apagado, textTransform: 'uppercase', letterSpacing: 0.7 }}>Sinal</Text>
          <Text style={{ flex: 1, fontSize: 7.5, fontFamily: theme.fonteTextoBold, color: theme.apagado, textTransform: 'uppercase', letterSpacing: 0.7 }}>O que significa</Text>
        </View>

        <View style={{ gap: 4, marginBottom: 14 }}>
          {rows.map((r) => {
            const chipBg =
              r.sinal === 'melhorou'
                ? COR_FIXA.melhorouFundo
                : r.sinal === 'atencao'
                  ? COR_FIXA.bloqueioFundo
                  : COR_FIXA.igualFundo;
            const chipColor =
              r.sinal === 'melhorou'
                ? COR_FIXA.melhorouTexto
                : r.sinal === 'atencao'
                  ? COR_FIXA.bloqueioTexto
                  : COR_FIXA.igualTexto;
            const chipLabel =
              r.sinal === 'melhorou' ? 'Melhorou' : r.sinal === 'atencao' ? 'Piorou' : r.sinal === 'mudou' ? 'Mudou' : 'Igual';

            return (
              <Card key={r.item} theme={theme} style={{ paddingVertical: 7, paddingHorizontal: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ width: 92, fontFamily: theme.fonteTextoBold, fontSize: 8.5, color: theme.tinta }}>{r.item}</Text>
                  <Text style={{ width: 58, fontFamily: theme.fonteTexto, fontSize: 8.5, color: r.antesColor ?? theme.apagado }}>{r.antes}</Text>
                  <Text style={{ width: 58, fontFamily: theme.fonteTextoBold, fontSize: 8.5, color: r.depoisColor ?? theme.tinta }}>{r.depois}</Text>
                  <View style={{ width: 72 }}>
                    <Chip theme={theme} fundo={chipBg} cor={chipColor}>{chipLabel}</Chip>
                  </View>
                  <Text style={{ flex: 1, fontFamily: theme.fonteTexto, fontSize: 8, color: theme.tintaSuave, lineHeight: 1.35 }}>{r.sentido}</Text>
                </View>
              </Card>
            );
          })}
        </View>

        <H2 theme={theme}>Saiu, entrou e continua</H2>
        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
          <Card theme={theme} fundo={COR_FIXA.melhorouFundo} style={{ flex: 1 }}>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 7.5, color: COR_FIXA.melhorouTexto, letterSpacing: 0.9, textTransform: 'uppercase', marginBottom: 4 }}>
              Saiu
            </Text>
            {saiuItens.length > 0 ? (
              saiuItens.map((s, idx) => (
                <Text key={idx} style={{ fontFamily: theme.fonteTexto, fontSize: 8, color: COR_FIXA.melhorouTexto, lineHeight: 1.4, marginBottom: 2 }}>
                  {s}
                </Text>
              ))
            ) : (
              <Text style={{ fontFamily: theme.fonteTexto, fontSize: 8, color: COR_FIXA.melhorouTexto, lineHeight: 1.4 }}>
                Nenhuma remoção entre o nascimento e o nome novo.
              </Text>
            )}
          </Card>

          <Card theme={theme} fundo={COR_FIXA.bloqueioFundo} style={{ flex: 1 }}>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 7.5, color: COR_FIXA.bloqueioTexto, letterSpacing: 0.9, textTransform: 'uppercase', marginBottom: 4 }}>
              Entrou
            </Text>
            {entrouItens.length > 0 ? (
              entrouItens.map((s, idx) => (
                <Text key={idx} style={{ fontFamily: theme.fonteTexto, fontSize: 8, color: COR_FIXA.bloqueioTexto, lineHeight: 1.4, marginBottom: 2 }}>
                  {s}
                </Text>
              ))
            ) : (
              <Text style={{ fontFamily: theme.fonteTexto, fontSize: 8, color: COR_FIXA.bloqueioTexto, lineHeight: 1.4 }}>
                Nenhum ponto novo de atenção.
              </Text>
            )}
          </Card>

          <Card theme={theme} fundo={COR_FIXA.igualFundo} style={{ flex: 1 }}>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 7.5, color: COR_FIXA.igualTexto, letterSpacing: 0.9, textTransform: 'uppercase', marginBottom: 4 }}>
              Continua
            </Text>
            {continuaItens.length > 0 ? (
              continuaItens.map((s, idx) => (
                <Text key={idx} style={{ fontFamily: theme.fonteTexto, fontSize: 8, color: COR_FIXA.igualTexto, lineHeight: 1.4, marginBottom: 2 }}>
                  {s}
                </Text>
              ))
            ) : (
              <Text style={{ fontFamily: theme.fonteTexto, fontSize: 8, color: COR_FIXA.igualTexto, lineHeight: 1.4 }}>
                Destino e base da data seguem iguais.
              </Text>
            )}
          </Card>
        </View>

        {licoesNovas.map((licao) => (
          <Card key={licao.numero} theme={theme} alt style={{ marginTop: 8 }}>
            <H4 theme={theme}>{licao.titulo}</H4>
            <P theme={theme} size={9}>{licao.descricao}</P>
            <Nota theme={theme}>{licao.comoTrabalhar}</Nota>
          </Card>
        ))}

        <PDFFooter />
      </Page>
    <Page size="A4" style={[pageStyles.page, { backgroundColor: theme.paginaFundo, fontFamily: theme.fonteTexto, color: theme.tintaSuave }]}>
      <PDFPageHeader subtitle={`${nomeParaExibir} — Harmonização`} />
      <PDFSectionAnchor id="pdf-harmonizado-triangulo-vida" bookmark={{ title: 'Triângulo da Vida do nome novo', fit: true }} />
      <SeloParte theme={theme}>Parte 2 · Harmonização</SeloParte>
      <H2 theme={theme}>Triângulo da Vida do nome novo</H2>
      <Card theme={theme} style={{ marginBottom: 8 }}>
        <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 8.5, color: bloqueiosVidaSocial.length ? COR_FIXA.bloqueioTexto : '#047857' }}>
          {bloqueiosVidaSocial.length
            ? `Bloqueios: ${bloqueiosVidaSocial.map((b) => b.codigo).join(' · ')}`
            : 'Sem bloqueios no Triângulo da Vida'}
        </Text>
      </Card>
      <View style={{ marginBottom: 8 }}>
        <P theme={theme} size={9}>
          O Triângulo da Vida da assinatura harmonizada usa os valores das letras desse nome. A primeira linha mostra esses valores, e cada linha seguinte soma os números vizinhos até chegar ao arcano regente, na ponta. Compare as sequências repetidas com as da Essência para identificar quais bloqueios da assinatura original permanecem ou deixam de aparecer.
        </P>
      </View>
      {bloqueiosVidaSocial.length > 0 && (
        <Card theme={theme} alt style={{ marginBottom: 8 }}>
          <H4 theme={theme}>E se eu quiser usar este nome?</H4>
          <P theme={theme} size={9}>
            Você pode usar o nome. O bloqueio é um ponto de atenção na leitura, sem impedir o uso.
            Quando disponíveis, as sugestões mostram variações sem bloqueio para comparar.
          </P>
        </Card>
      )}
      {triangulosSocial.vida && (
        <TrianguloPiramideInline data={triangulosSocial.vida} label="" cellSize={fullWidthTriCell} letras={letrasNome} />
      )}

      {arcanoNomeNovo != null && (
        <Card theme={theme} fundo={COR_FIXA.arcanoFundo} style={{ padding: 9, marginBottom: 8 }}>
          <H3 theme={theme} color={COR_FIXA.arcanoTexto}>Arcano regente do nome novo</H3>
          <H4 theme={theme} color={COR_FIXA.arcanoTexto}>{formatArcanoShort(arcanoNomeNovo)}</H4>
          <Nota theme={theme}>
            {arcanoNascimento === arcanoNomeNovo
              ? 'O arcano regente do Triângulo da Vida permanece igual ao do nome de nascimento.'
              : `No nome de nascimento: ${formatArcanoShort(arcanoNascimento ?? null)}.`}
          </Nota>
          <P theme={theme} size={9}>{textoArcanoNoPdf(getArcano(arcanoNomeNovo).descricao)}</P>
          <Nota theme={theme}>As páginas anteriores comparam as lições, tendências e débitos dos dois nomes.</Nota>
        </Card>
      )}

      <PDFFooter />
    </Page>
    </>
  );
}

// ── 3. PARTE 3: SEU NOME NOVO (ENXUTO) ───────────────────────────────────────

export function PDFParte3NomeNovo(props: NomeSocialSharedLayoutProps) {
  const {
    nomeParaExibir,
    isDifferentName,
    cincoNumNasc,
    cincoNumSocial,
    arquetipoNasc,
    arquetipoSocial,
    arquetipoHarmonizadoNota,
    theme = LAYOUT_THEME_PADRAO,
  } = props;

  const candidatosNumeros: Array<{
    nome: string;
    antes: number | null;
    depois: number | null;
    texto: string;
  }> = [
    {
      nome: 'Expressão',
      antes: cincoNumNasc.expressao,
      depois: cincoNumSocial.expressao,
      texto: cincoNumSocial.expressao ? firstSentence(EXPRESSAO_DESC[cincoNumSocial.expressao]) : '',
    },
    {
      nome: 'Motivação',
      antes: cincoNumNasc.motivacao,
      depois: cincoNumSocial.motivacao,
      texto: cincoNumSocial.motivacao ? firstSentence(MOTIVACAO_DESC[cincoNumSocial.motivacao]) : '',
    },
    {
      nome: 'Impressão',
      antes: cincoNumNasc.impressao,
      depois: cincoNumSocial.impressao,
      texto: cincoNumSocial.impressao ? firstSentence(IMPRESSAO_DESC[cincoNumSocial.impressao]) : '',
    },
    {
      nome: 'Missão',
      antes: cincoNumNasc.missao,
      depois: cincoNumSocial.missao,
      texto: cincoNumSocial.missao ? firstSentence(MISSAO_DESC[cincoNumSocial.missao]) : '',
    },
  ];

  const numerosMudaram = candidatosNumeros.filter((c) => c.antes !== c.depois);
  const numerosIguais = [
    ...candidatosNumeros.filter((c) => c.antes === c.depois).map((c) => `${c.nome} ${c.depois ?? '—'}`),
    `Destino ${cincoNumSocial.destino ?? '—'} (vem da data de nascimento)`,
  ];

  const arquetipoMudou = arquetipoSocial.numero !== arquetipoNasc.numero;

  return (
    <Page size="A4" style={[pageStyles.page, { backgroundColor: theme.paginaFundo, fontFamily: theme.fonteTexto, color: theme.tintaSuave }]}>
      <PDFSectionAnchor id="pdf-nome-harmonizado" bookmark={{ title: 'Parte 3 · Seu nome novo', fit: true }} />
      <PDFPageHeader subtitle={`${nomeParaExibir} — Parte 3`} />

      <SeloParte theme={theme}>Parte 3 · Seu nome novo</SeloParte>
      <View style={{ marginBottom: 10 }}>
        <H1 theme={theme}>{nomeParaExibir}</H1>
        <P theme={theme} size={9.5}>
          Aqui aparece só o que mudou. O que ficou igual ao nome de nascimento já está explicado na Parte 1.
        </P>
      </View>

      <View style={{ marginBottom: 10 }}>
        <H2 theme={theme}>Os números que mudaram</H2>
        {numerosMudaram.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
            {numerosMudaram.map((n) => (
              <Card key={n.nome} theme={theme} style={{ width: '48.8%', padding: 10 }}>
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                  <View style={{ alignItems: 'center', minWidth: 34 }}>
                    <Text style={{ fontFamily: theme.fonteTitulo, fontSize: 22, color: theme.destaqueTexto, lineHeight: 1 }}>
                      {n.depois ?? '—'}
                    </Text>
                    <Text style={{ fontSize: 7.5, color: theme.apagado, marginTop: 3 }}>era {n.antes ?? '—'}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <H3 theme={theme}>{n.nome}</H3>
                    <H4 theme={theme}>{n.depois ? (NUMERO_NOMES[n.depois] ?? '') : ''}</H4>
                    <Text style={{ fontSize: 8, color: theme.tintaSuave, lineHeight: 1.4 }}>{n.texto}</Text>
                  </View>
                </View>
              </Card>
            ))}
          </View>
        ) : (
          <Card theme={theme} alt style={{ marginBottom: 6 }}>
            <P theme={theme} size={8.5}>
              {isDifferentName
                ? 'Todos os quatro números variáveis mantiveram o mesmo valor do nome de nascimento. A mudança acontece nos triângulos e no campo kármico.'
                : 'Como a grafia escolhida é a mesma do nome de nascimento, os quatro números variáveis, os triângulos e o campo kármico mantêm os mesmos cálculos.'}
            </P>
          </Card>
        )}
        <Nota theme={theme}>Sem mudança: {numerosIguais.join(' · ')}.</Nota>
      </View>

      <View style={{ marginBottom: 10 }}>
        <PDFSectionAnchor id="pdf-harmonizado-arquetipo" bookmark={{ title: 'Arquétipo do nome novo', fit: true }} />
        {arquetipoMudou ? (
          <Card theme={theme} fundo={COR_FIXA.arcanoFundo}>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 7.5, color: COR_FIXA.arcanoTexto, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 2 }}>
              Arquétipo do nome novo · Expressão {cincoNumSocial.expressao ?? '—'}
            </Text>
            <Text style={{ fontFamily: theme.fonteTitulo, fontSize: 14, color: '#2E1B6B', marginBottom: 3 }}>
              {arquetipoSocial.nome}
            </Text>
            <Text style={{ fontFamily: theme.fonteTexto, fontSize: 8.5, color: '#2E1B6B', lineHeight: 1.45, marginBottom: 4 }}>
              {arquetipoHarmonizadoNota}
            </Text>
            <Text style={{ fontFamily: theme.fonteTexto, fontSize: 9.5, color: COR_FIXA.arcanoTexto, lineHeight: 1.4 }}>
              Essência: “{arquetipoSocial.essencia}”
            </Text>
          </Card>
        ) : (
          <Card theme={theme} alt>
            <H4 theme={theme}>Arquétipo mantido: {arquetipoSocial.nome}</H4>
            <P theme={theme} size={8.5}>{arquetipoHarmonizadoNota}</P>
          </Card>
        )}
          <View style={{ marginTop: 6, marginBottom: 6 }}>
            <P theme={theme} size={10}>{arquetipoSocial.descricao}</P>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Card theme={theme} style={{ flex: 1 }}>
              <H3 theme={theme}>Quando flui bem</H3>
              {arquetipoSocial.expressaoPositiva.slice(0, 4).map((x) => (
                <P key={x} theme={theme} size={9.5}>{`· ${x}`}</P>
              ))}
            </Card>
            <Card theme={theme} alt style={{ flex: 1 }}>
              <H3 theme={theme}>Pede atenção</H3>
              {arquetipoSocial.expressaoSombra.slice(0, 4).map((x) => (
                <P key={x} theme={theme} size={9.5}>{`· ${x}`}</P>
              ))}
            </Card>
          </View>
      </View>

      <PDFFooter />
    </Page>
  );
}

// ── 4. ANEXOS: TRIÂNGULOS POR NOME E DIMENSÃO ───────────────────────────

export function PDFAnexoTriangulos({
  dataNascimento,
  nomeNascimento,
  nomeParaExibir,
  triangulosNasc,
  triangulosSocial,
  letrasNomeBatismo,
  letrasNome,
  theme = LAYOUT_THEME_PADRAO,
}: Pick<NomeSocialSharedLayoutProps, 'nomeNascimento' | 'nomeParaExibir' | 'triangulosNasc' | 'triangulosSocial' | 'letrasNomeBatismo' | 'letrasNome' | 'theme'> & { dataNascimento: string }) {
  const contextos = [
    { id: 'essencia', titulo: 'Essência', nome: nomeNascimento, triangulos: triangulosNasc, letras: letrasNomeBatismo },
    { id: 'harmonizado', titulo: 'Harmonização', nome: nomeParaExibir, triangulos: triangulosSocial, letras: letrasNome },
  ];

  return contextos.flatMap(({ id, titulo, nome, triangulos, letras }, contextoIndex) =>
    agruparTriangulosComplementares(triangulos, dataNascimento).map(({ primeira, dimensoes, titulo: heading, coincideVida, coincidencia }, dimensaoIndex) => {
      const data = triangulos[primeira];
      const cellSize = Math.min(11, Math.max(5, Math.floor(430 / (data.linhas[0]?.length ?? 1)) - 1));
      return (
        <Page key={`${id}-${primeira}`} size="A4" style={[pageStyles.page, { backgroundColor: theme.paginaFundo, fontFamily: theme.fonteTexto, color: theme.tintaSuave }]}>
          {contextoIndex === 0 && dimensaoIndex === 0 &&
            <PDFSectionAnchor id="pdf-anexos" bookmark={{ title: 'Anexos', fit: true }} />
          }
          <PDFPageHeader subtitle={`${nome} — Anexos`} />
          <SeloParte theme={theme}>Anexos</SeloParte>
          {contextoIndex === 0 && dimensaoIndex === 0 && (
            <PDFSectionAnchor id="pdf-anexos-triangulos" bookmark={{ title: 'Leitura complementar', fit: true }} />
          )}
          <H1 theme={theme}>Leitura complementar</H1>
          {dimensaoIndex === 0 && (
            <PDFSectionAnchor id={`pdf-anexos-${id}`} bookmark={{ title: titulo, fit: true }} />
          )}
          <H2 theme={theme}>{titulo}</H2>
          <Nota theme={theme}>{contextoIndex === 0 ? 'Nome de nascimento' : 'Nome harmonizado'} · {nome}</Nota>
          {dimensoes.map((dimensao) => (
            <PDFSectionAnchor key={dimensao} id={`pdf-${id}-triangulo-${dimensao}`} bookmark={{ title: `${DIMENSAO_TITULO[dimensao]} · ${titulo}`, fit: true }} />
          ))}
          <H3 theme={theme}>{heading}</H3>

          <Card theme={theme} style={{ marginBottom: 8 }}>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 8.5, color: data.sequenciasNegativas.length ? COR_FIXA.bloqueioTexto : '#047857' }}>
              {data.sequenciasNegativas.length ? `Bloqueios: ${data.sequenciasNegativas.join(' · ')}` : 'Sem bloqueios'}
            </Text>
          </Card>
          {dimensoes.map((dimensao) => <P key={dimensao} theme={theme} size={9}>{LEITURA.trianguloPdf[dimensao]}</P>)}
          {coincidencia && <P theme={theme} size={9}>{coincidencia}</P>}

          {coincideVida ? (
            <Link src={`#pdf-${id}-triangulo-vida`} style={{ color: theme.destaqueTexto, fontSize: 9 }}>
              Consulte o diagrama e o arcano no Triângulo da Vida.
            </Link>
          ) : (
            <>
              <Card theme={theme} wrap style={{ padding: 10, alignItems: 'center' }}>
                <TrianguloPiramideInline data={data} label="" cellSize={cellSize} letras={letras} />
              </Card>
              {data.arcanoRegente != null && (
                <Card theme={theme} fundo={COR_FIXA.arcanoFundo} style={{ marginTop: 8 }}>
                  <H4 theme={theme} color={COR_FIXA.arcanoTexto}>Arcano regente</H4>
                  <H4 theme={theme} color={COR_FIXA.arcanoTexto}>{formatArcanoShort(data.arcanoRegente)}</H4>
                  <P theme={theme} size={9}>{textoArcanoNoPdf(getArcano(data.arcanoRegente).descricao)}</P>
                </Card>
              )}
            </>
          )}
          <PDFFooter />
        </Page>
      );
    }),
  );
}

// ── 5. ANEXOS: CICLOS DO NOME (ARCANOS DE TRÂNSITO) ──────────────────────────

function CicloCard({
  titulo,
  nome,
  triangulo,
  theme,
}: {
  titulo: string;
  nome: string;
  triangulo: Triangulo;
  theme: PdfLayoutTheme;
}) {
  const pares = triangulo.arcanosDePassagem ?? [];
  if (pares.length === 0) return null;

  const dur = 90 / pares.length;
  const durStr = dur.toFixed(1).replace('.', ',');
  const atual = triangulo.arcanoAtual;
  const arcObj = atual?.numero != null ? getArcano(atual.numero) : null;

  return (
    <Card theme={theme} wrap style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
        <H4 theme={theme}>{titulo} · {nome}</H4>
        <Nota theme={theme}>cerca de {durStr} anos por fase</Nota>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
        {pares.map((arc, idx) => {
          const isCurrent = arcObj !== null && idx === atual?.indice;
          const faixaIdades = `${Math.round(idx * dur)}–${Math.round((idx + 1) * dur)}`;
          return (
            <View
              key={`${idx}-${arc}`}
              style={{
                width: 44,
                backgroundColor: isCurrent ? COR_FIXA.arcano : theme.cardFundoAlt,
                borderRadius: 8,
                paddingVertical: 4,
                paddingHorizontal: 3,
                alignItems: 'center',
              }}
            >
              <Text style={{ fontFamily: theme.fonteTitulo, fontSize: 10.5, color: isCurrent ? '#FFFFFF' : COR_FIXA.arcanoTexto }}>
                {arc}
              </Text>
              <Text style={{ fontFamily: theme.fonteTexto, fontSize: 7, color: isCurrent ? COR_FIXA.arcanoFundo : theme.apagado }}>
                {faixaIdades}
              </Text>
              {isCurrent && (
                <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 6.5, color: '#FFFFFF', letterSpacing: 0.5, marginTop: 1 }}>
                  AGORA
                </Text>
              )}
            </View>
          );
        })}
      </View>

      {atual && arcObj && (
        <View style={{ backgroundColor: COR_FIXA.arcanoFundo, borderRadius: 10, padding: 8 }}>
          <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 7, color: COR_FIXA.arcanoTexto, letterSpacing: 0.8, textTransform: 'uppercase' }}>
            Fase de agora (período aproximado)
          </Text>
          <Text style={{ fontFamily: theme.fonteTexto, fontSize: 8.5, color: '#2E1B6B', marginTop: 2 }}>
            Arcano {atual.numero} · {arcObj.nome} ({arcObj.palavraChave}) · de {atual.idadeInicio} a {atual.idadeFim} anos, aproximadamente
          </Text>
        </View>
      )}
    </Card>
  );
}

export function PDFAnexoCiclosDoNome({
  nomeNascimento,
  nomeParaExibir,
  isDifferentName,
  triangulosNasc,
  triangulosSocial,
  theme = LAYOUT_THEME_PADRAO,
}: Pick<NomeSocialSharedLayoutProps, 'nomeNascimento' | 'nomeParaExibir' | 'isDifferentName' | 'triangulosNasc' | 'triangulosSocial' | 'theme'>) {
  return (['vida', ...DIMENSOES_COMPLEMENTARES] as const).map((dimensao) => {
    const isVida = dimensao === 'vida';
    const titulo = isVida ? 'Ciclos do nome' : 'Arcanos de Transição';
    return (
      <Page key={dimensao} size="A4" style={[pageStyles.page, { backgroundColor: theme.paginaFundo, fontFamily: theme.fonteTexto, color: theme.tintaSuave }]}>
        <PDFPageHeader subtitle={`${nomeParaExibir} — ${titulo}`} />
        {isVida && <PDFSectionAnchor id="pdf-anexos-ciclos" bookmark={{ title: titulo, fit: true }} />}
        {dimensao === 'pessoal' && <PDFSectionAnchor id="pdf-anexos-transicoes" bookmark={{ title: titulo, fit: true }} />}
        <SeloParte theme={theme}>Anexos</SeloParte>
        <H2 theme={theme}>{titulo}</H2>
        <H3 theme={theme}>{isVida ? 'Triângulo da Vida' : DIMENSAO_TITULO[dimensao]}</H3>
        <P theme={theme} size={9}>
          {isVida
            ? 'Cada par de valores vizinhos da primeira linha do Triângulo da Vida forma um arcano de passagem. Esses arcanos se sucedem como fases. O cálculo divide 90 anos pelo número de pares. As idades indicadas são aproximadas.'
            : 'Os arcanos de passagem abaixo seguem a ordem dos pares de valores da primeira linha desse triângulo. A fase de agora é destacada quando o mapa dispõe da data de nascimento.'}
        </P>

        <CicloCard titulo="Nascimento" nome={nomeNascimento} triangulo={triangulosNasc[dimensao]} theme={theme} />
        {isDifferentName && <CicloCard titulo="Nome harmonizado" nome={nomeParaExibir} triangulo={triangulosSocial[dimensao]} theme={theme} />}

        {isVida && (
          <Card theme={theme} alt>
            <H4 theme={theme}>Por que isto fica nos anexos</H4>
            <P theme={theme} size={8.5}>
              É uma leitura de momento: muda com o tempo e com o tamanho do nome, e as datas são aproximadas. Não entra na nota nem na escolha do nome.
            </P>
          </Card>
        )}
        <PDFFooter />
      </Page>
    );
  });
}
