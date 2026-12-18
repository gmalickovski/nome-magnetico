/**
 * NomeArtisticoPDF — documento PDF pago para o caminho "Criar um nome artístico" (DEV-329).
 *
 * Segue o layout base aprovado (`docs/architecture/pdf-layout-base/Art*.dc.html`) reaproveitando
 * integralmente `pdfLayoutTheme.ts` e `PDFLayoutBlocks.tsx`.
 *
 * DEV-359: o nome artístico não é harmonização do nome civil. A referência é o perfil artístico
 * (área, estilo, persona e imagem); o nome civil só aparece como origem dos nomes próximos.
 *
 * Ordem das páginas:
 *   1. Capa palco · 2. Sumário · 3. Resumo de 1 página
 *   4. Parte 1 · Seu perfil artístico (ou o personagem) e por que o número combina com a área
 *   5. Parte 2 · O nome em detalhe (estrela, cinco números, arquétipo, Triângulo da Vida e arcano)
 *   6. Parte 3 · Você e o nome (Destino da sua data e de onde o nome vem)
 *   7. Parte 4 · As opções que você viu (só os grupos do caminho escolhido)
 *   8. Parte 5 · No palco (usos, assinatura e aviso de contratos)
 *
 * Caminhos: próximo, totalmente novo, os dois, nome testado por você (pode ter bloqueio) e personagem.
 */
import { leiturasComplementaresArtisticas, montarMapaArtistico } from '../../../shared/interactive-engine/ramos/artistico-mapa';
import { rotuloAfinidadeArtistica, rotuloRelacaoComDestino } from '../../../shared/interactive-engine/ramos/artistico-rotulos';
import { rotuloTecnicaProxima } from '../../../shared/tecnica-nome-artistico';
import { textoArcanoNoPdf } from './shared/pdfTextoArcano';
import { PDFComoCalculamosNome } from './shared/PDFComoCalculamosNome';
import { Document, Page, View, Text, Svg, Circle, Link } from '@react-pdf/renderer';
import { PDFPageHeader } from './shared/PDFPageHeader';
import { PDFFooter } from './shared/PDFFooter';
import { buildArtisticLaunchCopy } from './artistic-launch-copy';
import { montarSerieRadarPDF, PDFMapaVibracionalProduto } from './shared/PDFMapaVibracional';
import { PDFSectionAnchor } from './shared/PDFSectionAnchor';
import { PDFTableOfContents } from './shared/PDFTableOfContents';
import { buildArtisticoTocEntries } from './shared/pdfTocCatalog';
import { BODY_FONT, formatDate } from './shared/PDFFonts';
import { normalizeBirthDateForNumerology } from './shared/pdfBirthDate';
import type { ProductPDFProps } from './shared/PDFTypes';
import { calcularCincoNumeros } from '../../../backend/numerology/numbers';
import { calcularTodosTriangulos, detectarBloqueios } from '../../../backend/numerology/triangle';
import { avaliarNome } from '../../../backend/numerology/score';
import {
  avaliarCandidatoLivre, candidatoOfertavel, NOTA_MINIMA_NOME_LIVRE, NOTA_MINIMA_NOME_NOVO,
} from '../../../backend/numerology/products/shared/avaliar-candidato';
import { reduzirNumero } from '../../../backend/numerology/core';
import {
  AFINIDADE_EXPRESSAO_POR_AREA,
  ARQUETIPO_NO_PALCO,
  QUALIDADE_ARTISTICA_POR_EXPRESSAO,
  afinidadeExpressaoArea,
  explicarAfinidade,
  textoNoPalco,
} from '../../../backend/numerology/products/nome-artistico/afinidade-area';
import {
  AVISO_ARTISTICO_CONTRATOS_TEXT,
  labelAreaArtistica,
  labelDetalheArtistico,
  labelImagemArtistica,
  type AreaArtistica,
} from '../../../shared/interactive-engine/ramos/artistico';
import type {
  NomeArtisticoItemPersistido,
  NomesArtisticosPersistidos,
} from '../../../shared/chat-analysis-persist';
import type { PerfilChatPersistido } from '../../../shared/interactive-engine/questionnaire-map';
import {
  COR_FIXA,
  LAYOUT_THEME_PADRAO,
  faixaNotaPapel,
  type PdfLayoutTheme,
} from './layout/pdfLayoutTheme';
import { Card, Chip, H1, H2, H3, H4, Nota, P, SeloParte } from './layout/PDFLayoutBlocks';
import { PDFChecklistTracado } from './layout/PDFChecklistTracado';
import { PDFEstrelaNome, PDFEstrelaLegenda } from './shared/PDFEstrelaNome';
import { PDFAnexosNome } from './shared/PDFAnexosNome';
import { TrianguloPiramideInline } from './shared/PDFMarkdownRenderer';
import { getArquetipo } from '../../../backend/numerology/archetypes';
import { getArcano } from '../../../backend/numerology/arcanos';
import { avaliarCompatibilidade } from '../../../backend/numerology/harmonization';
import {
  DESTINO_DESC,
  EXPRESSAO_DESC,
  IMPRESSAO_DESC,
  MISSAO_DESC,
  MOTIVACAO_DESC,
  NUMERO_NOMES,
} from '../../../backend/numerology/interpretations';

export interface NomeArtisticoPDFProps extends ProductPDFProps {
  theme?: PdfLayoutTheme;
}

const GENERO_LABEL: Record<string, string> = {
  feminino: 'Feminina',
  masculino: 'Masculina',
  neutro: 'Neutra',
};

function listaPt(itens: string[]): string {
  if (itens.length === 0) return '';
  if (itens.length === 1) return itens[0]!;
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

function normalizarNome(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

function chaveExpressao(n: number | null): number {
  if (!n || n <= 0) return 1;
  const comMestres = reduzirNumero(n, true);
  return comMestres === 11 || comMestres === 22 ? comMestres : reduzirNumero(n, false);
}

function agrupamentoTabelaArea(areaKey: AreaArtistica): {
  maior: number[];
  alta: number[];
  boa: number[];
} {
  const tabela = AFINIDADE_EXPRESSAO_POR_AREA[areaKey] ?? AFINIDADE_EXPRESSAO_POR_AREA.outra;
  const entradas = Object.entries(tabela).map(([k, v]) => [Number(k), v ?? 0] as const);
  const ordena = (arr: number[]) => arr.sort((a, b) => a - b);
  return {
    maior: ordena(entradas.filter(([, v]) => v >= 1).map(([k]) => k)),
    alta: ordena(entradas.filter(([, v]) => v >= 0.8 && v < 1).map(([k]) => k)),
    boa: ordena(entradas.filter(([, v]) => v >= 0.5 && v < 0.8).map(([k]) => k)),
  };
}

function formatListaNumeros(nums: number[], sufixo: string): string {
  if (nums.length === 0) return 'Variações abertas';
  return `${listaPt(nums.map(String))}${sufixo}`;
}

const USOS_PALCO = [
  {
    titulo: 'Redes sociais',
    descricao: 'Use o mesmo nome em todas as redes e confira se o @ está livre antes de anunciar.',
  },
  {
    titulo: 'Consistência',
    descricao: 'Mesma grafia em capas, cartazes e créditos. Evite variar acentos e abreviações.',
  },
  {
    titulo: 'Apresentação',
    descricao: 'Diga o nome com calma no palco e nos vídeos: repetição ajuda o público a lembrar.',
  },
  {
    titulo: 'Antes de anunciar',
    descricao: 'Pesquise se outro artista ou marca já usa um nome igual ou parecido.',
  },
];

export function NomeArtisticoPDF({ analysis, pdfRender, theme = LAYOUT_THEME_PADRAO }: NomeArtisticoPDFProps) {
  const freqData = (analysis.frequencias_numeros as Record<string, unknown> | null) ?? {};
  const perfilChat = (freqData.perfilChat as PerfilChatPersistido | undefined) ?? {};
  const nomesSalvos = (freqData.nomesArtisticos as NomesArtisticosPersistidos | undefined) ?? null;

  const rankingObj = (freqData.ranking as { nomeNascimento?: string; dataNascimento?: string; melhorNome?: { nomeCompleto?: string } } | undefined) ?? {};
  const nomeCivil = (rankingObj.nomeNascimento?.trim() || analysis.nome_completo).trim();
  const dataNascBruta = rankingObj.dataNascimento ?? analysis.data_nascimento ?? '';
  const dataNascRaw = normalizeBirthDateForNumerology(dataNascBruta);
  const dataNascFormatada = formatDate(dataNascBruta) || dataNascRaw;

  const nomeArtistico = (
    nomesSalvos?.escolhido?.trim() ||
    (typeof freqData.selectedNomeSocial === 'string' ? freqData.selectedNomeSocial.trim() : '') ||
    rankingObj.melhorNome?.nomeCompleto?.trim() ||
    analysis.nome_completo
  ).trim();

  const areaId = (perfilChat.areaArtistica as AreaArtistica | undefined) ?? 'outra';
  const areaRotulo =
    areaId === 'outra'
      ? perfilChat.areaArtisticaOutro?.trim() || 'Artista'
      : areaId === 'cantor' ? 'Canto' : labelAreaArtistica(areaId) ?? 'Artista';
  const identificador = nomeArtistico.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const identificadorConferir = identificador.length >= 2 && identificador.length <= 30 ? `@${identificador}` : null;
  const mapaPerfil = montarMapaArtistico(perfilChat);
  const contextoComplementar = mapaPerfil.linhas.filter((l) =>
    ['Tipo de nome', 'Como te chamam', 'Sobrenomes', 'Preferências', 'Onde usar'].includes(l.rotulo));
  const areaLower = areaId === 'cantor' ? 'quem canta' : areaRotulo.toLowerCase();
  const trabalhoNaArea = areaId === 'cantor' ? 'no seu trabalho musical' : `no seu trabalho como ${areaLower}`;

  const detalhesLista = (perfilChat.detalheArtistico ?? [])
    .map((id) => labelDetalheArtistico(perfilChat.areaArtistica, id))
    .filter((v): v is string => Boolean(v));
  const detalhesTexto = detalhesLista.length > 0 ? detalhesLista.join(' · ') : 'Estilo livre';

  const imagensLista = (perfilChat.imagemArtistica ?? [])
    .map((id) => labelImagemArtistica(id))
    .filter((v): v is string => Boolean(v));
  const imagemTexto = imagensLista.length > 0 ? listaPt(imagensLista) : null;
  const launch = buildArtisticLaunchCopy({
    name: nomeArtistico,
    confirmedArea: areaId === 'outra' ? perfilChat.areaArtisticaOutro
      : perfilChat.areaArtistica ? (areaId === 'cantor' ? 'Canto' : labelAreaArtistica(areaId)) : undefined,
    confirmedStyles: detalhesLista,
    confirmedImages: imagensLista,
  });
  const personaTexto = perfilChat.generoPersona
    ? GENERO_LABEL[perfilChat.generoPersona] ?? perfilChat.generoPersona
    : 'Livre';

  const cincoArt = calcularCincoNumeros(nomeArtistico, dataNascRaw);
  const avaliacaoArt = avaliarNome(nomeArtistico, dataNascRaw, { detalharDescontos: true });
  const scoreArt = avaliacaoArt.score_v3;
  const radarArt = montarSerieRadarPDF(nomeArtistico, dataNascRaw, scoreArt);
  // A referência é a da própria análise salva, nunca o perfil atual nem o nome escolhido.
  const nascimentoRadarArt = rankingObj.nomeNascimento?.trim();
  const radarNascimentoArt = radarArt && nascimentoRadarArt
    ? montarSerieRadarPDF(nascimentoRadarArt, dataNascRaw, avaliarNome(nascimentoRadarArt, dataNascRaw).score_v3)
    : null;
  const faixaArt = faixaNotaPapel(scoreArt);
  const expArtChave = chaveExpressao(cincoArt.expressao);
  const pesoAfinidadeArt = afinidadeExpressaoArea(expArtChave, areaId);

  const triangulosArt = calcularTodosTriangulos(nomeArtistico, dataNascRaw);
  const bloqueiosArt = detectarBloqueios(triangulosArt);
  const leiturasComplementares = leiturasComplementaresArtisticas(avaliarCandidatoLivre(nomeArtistico, dataNascRaw));

  const reavaliarOpcoes = (lista: NomeArtisticoItemPersistido[], notaMinima: number, proximo: boolean) => lista.flatMap(({ nome, tecnica }) => {
    const avaliacao = avaliarCandidatoLivre(nome, dataNascRaw);
    const nota = avaliarNome(nome, dataNascRaw).score_v3;
    return candidatoOfertavel({ ...avaliacao, score: nota }, notaMinima)
      ? [{ nome, nota, tecnica: proximo ? rotuloTecnicaProxima(tecnica) : undefined, expressao: chaveExpressao(avaliacao.expressao) }]
      : [];
  });
  const proximosExibicao = reavaliarOpcoes(nomesSalvos?.proximos ?? [], NOTA_MINIMA_NOME_LIVRE, true);
  const novosExibicao = reavaliarOpcoes(nomesSalvos?.novos ?? [], NOTA_MINIMA_NOME_NOVO, false);
  const escolhidoNorm = normalizarNome(nomeArtistico);

  const escolhidoEhNovo = novosExibicao.some((n) => normalizarNome(n.nome) === escolhidoNorm);
  const escolhidoEhProximo = proximosExibicao.some((n) => normalizarNome(n.nome) === escolhidoNorm);
  // Nome digitado e testado pela pessoa: não passou pelas travas das sugestões.
  const escolhidoForaDasSugestoes = !escolhidoEhNovo && !escolhidoEhProximo;
  const constavaNasOpcoes = [...(nomesSalvos?.proximos ?? []), ...(nomesSalvos?.novos ?? [])]
    .some((opcao) => normalizarNome(opcao.nome) === escolhidoNorm);
  const escolhidoTestado = escolhidoForaDasSugestoes && Boolean(nomesSalvos) && !constavaNasOpcoes;
  const tipoTitulo = escolhidoEhNovo
    ? 'Totalmente novo'
    : escolhidoEhProximo
      ? 'Próximo do seu nome'
      : escolhidoTestado
        ? 'Nome que você testou'
        : 'Nome artístico';
  const tipoSub = escolhidoEhNovo
    ? 'criado para o seu perfil'
    : escolhidoEhProximo
      ? 'nasce do seu nome civil'
      : escolhidoTestado
        ? 'escolha sua, calculada no seu mapa'
        : 'escolha do perfil artístico';
  const tipoPedido = perfilChat.tipoNomeArtistico ?? null;
  const ehPersonagem = areaId === 'personagem';

  const niveisTabela = agrupamentoTabelaArea(areaId);
  const qualidadeExp = QUALIDADE_ARTISTICA_POR_EXPRESSAO[expArtChave] ?? 'presença e expressão no palco';
  const explicacaoArea = explicarAfinidade(expArtChave, areaId, areaLower);

  // Leitura do nome artístico por si só (DEV-359).
  const arquetipoArt = getArquetipo(cincoArt.expressao ?? 1);
  const trianguloVidaArt = triangulosArt.vida;
  const arcanoArt = trianguloVidaArt?.arcanoRegente ? getArcano(trianguloVidaArt.arcanoRegente) : null;
  const letrasArt = nomeArtistico.replace(/\s+/g, '').replace(/[^a-zA-ZÀ-ÖØ-öø-ÿ]/g, '').toUpperCase().split('');
  const cellArt = Math.min(18, Math.max(5, Math.floor(430 / Math.max(letrasArt.length, 1)) - 1));
  const bloqueiosVidaArt = trianguloVidaArt?.sequenciasNegativas ?? [];
  const sintoniaDestino = avaliarCompatibilidade(cincoArt.expressao ?? 1, cincoArt.destino ?? 1);
  const primeiraFrase = (s?: string) => (s ? (s.match(/^[^.!?]+[.!?]/)?.[0] ?? s).trim() : '');
  const numerosArt = [
    { rotulo: 'Expressão', papel: 'como o nome se apresenta', n: cincoArt.expressao, categoria: 'expressao' as const, desc: EXPRESSAO_DESC },
    { rotulo: 'Motivação', papel: 'o que move por dentro', n: cincoArt.motivacao, categoria: 'motivacao' as const, desc: MOTIVACAO_DESC },
    { rotulo: 'Impressão', papel: 'a primeira impressão no público', n: cincoArt.impressao, categoria: 'impressao' as const, desc: IMPRESSAO_DESC },
    { rotulo: 'Missão', papel: 'os talentos que o nome convida a usar', n: cincoArt.missao, categoria: 'missao' as const, desc: MISSAO_DESC },
  ];
  const mostrarProximos = tipoPedido !== 'diferente' && proximosExibicao.length > 0;
  const mostrarNovos = tipoPedido !== 'proximo' && novosExibicao.length > 0;
  const temOpcoes = mostrarProximos || mostrarNovos;

  const pagePaperStyle = {
    backgroundColor: theme.paginaFundo,
    paddingTop: 48,
    paddingBottom: 68,
    paddingHorizontal: 46,
    fontFamily: BODY_FONT,
    color: theme.tintaSuave,
  };

  const capaSubtitulo = [
    areaRotulo,
    detalhesLista.length > 0 ? detalhesLista.join(' · ') : null,
    imagemTexto ? `Imagem ${imagemTexto.toLowerCase()}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Document
      title={`${theme.marca} — ${nomeArtistico}`}
      author="Nome Magnético"
    >
      {/* PÁGINA 1 · CAPA PALCO */}
      <Page
        size="A4"
        style={{
          backgroundColor: '#0E0D10',
          color: '#e5e2e1',
          paddingTop: 54,
          paddingBottom: 46,
          paddingHorizontal: 48,
          justifyContent: 'space-between',
          fontFamily: theme.fonteTexto,
        }}
      >
        {/* Holofote dourado e roxo ao fundo */}
        <View
          fixed
          style={{
            position: 'absolute',
            top: 90,
            left: 20,
            right: 20,
            alignItems: 'center',
          }}
        >
          <Svg width={540} height={540} viewBox="0 0 540 540">
            <Circle cx={270} cy={270} r={255} fill="#BEA5FF" fillOpacity={0.055} />
            <Circle cx={270} cy={270} r={190} fill="#F2CA50" fillOpacity={0.08} />
            <Circle cx={270} cy={270} r={120} fill="#F2CA50" fillOpacity={0.11} />
          </Svg>
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontFamily: theme.fonteTitulo, fontSize: 12, letterSpacing: 2.2, color: '#f2ca50' }}>
            {theme.marca}
          </Text>
          <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 8.5, letterSpacing: 1.4, textTransform: 'uppercase', color: '#bfb9ae' }}>
            NOME ARTÍSTICO
          </Text>
        </View>

        <View style={{ alignItems: 'center', paddingHorizontal: 20 }}>
          <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 9.5, letterSpacing: 3.2, textTransform: 'uppercase', color: '#d7c6ff', marginBottom: 16 }}>
            APRESENTANDO
          </Text>
          <Text
            style={{
              fontFamily: theme.fonteTitulo,
              fontSize: nomeArtistico.length > 22 ? 32 : 42,
              letterSpacing: 2.4,
              color: '#f2ca50',
              textAlign: 'center',
              lineHeight: 1.12,
              marginBottom: 18,
            }}
          >
            {nomeArtistico.toUpperCase()}
          </Text>
          <View style={{ width: 96, height: 1.5, backgroundColor: '#d4af37', opacity: 0.65, marginBottom: 18 }} />
          <Text style={{ fontFamily: theme.fonteTexto, fontSize: 11.5, color: '#d6d1c8', textAlign: 'center', marginBottom: 10 }}>
            {capaSubtitulo}
          </Text>
          <Text style={{ fontFamily: theme.fonteTexto, fontSize: 10, color: '#9c968b', textAlign: 'center' }}>
            {escolhidoEhProximo ? `Nasce de ${nomeCivil} · ` : ''}Calculado com a data {dataNascFormatada}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20 }}>
          <Text style={{ fontFamily: theme.fonteTexto, fontSize: 8.5, lineHeight: 1.5, color: '#9c968b', maxWidth: 340 }}>
            Ferramenta de autoconhecimento baseada na Numerologia Cabalística. Não é orientação jurídica: contratos e documentos seguem o nome civil.
          </Text>
          <Text style={{ fontFamily: theme.fonteTexto, fontSize: 8.5, color: '#9c968b' }}>
            nomemagnetico.com.br
          </Text>
        </View>
      </Page>

      {/* SUMÁRIO (DEV-359) */}
      {!pdfRender?.omitTableOfContents && (
        <PDFTableOfContents
          layoutTheme={theme}
          entries={buildArtisticoTocEntries({ radar: Boolean(radarArt) })}
          subtitle={`${nomeArtistico} · Sumário`}
          pageNumbers={pdfRender?.tocPageNumbers}
        />
      )}

      {/* PÁGINA 2 · RESUMO DE 1 PÁGINA */}
      <Page size="A4" style={pagePaperStyle}>
        <PDFSectionAnchor id="pdf-resumo" bookmark={{ title: 'Resumo em 1 página', fit: true }} />
        <PDFPageHeader brand={theme.marca} subtitle={`${nomeArtistico} · Resumo`} />

        <View style={{ marginBottom: 14 }}>
          <H3 theme={theme}>Seu nome artístico em 1 página</H3>
          <H1 theme={theme}>{nomeArtistico}</H1>
          <P theme={theme} size={9.5}>
            O nome escolhido para o palco, calculado com a sua data de nascimento e pensado para a sua área: {areaRotulo.toLowerCase()}{imagemTexto ? `, com imagem ${imagemTexto.toLowerCase()}` : ''}.
          </P>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16 }}>
          <Card theme={theme} style={{ flex: 1, padding: 14 }}>
            <Nota theme={theme}>NOTA DO NOME</Nota>
            <Text style={{ fontFamily: theme.fonteTitulo, fontSize: 26, color: faixaArt.texto, marginTop: 4, marginBottom: 2 }}>
              {scoreArt}
            </Text>
            <Text style={{ fontFamily: theme.fonteTexto, fontSize: 8.5, color: bloqueiosArt.length > 0 ? COR_FIXA.bloqueioTexto : faixaArt.texto }}>
              {faixaArt.rotulo} · {bloqueiosArt.length === 0 ? 'sem bloqueios' : `${bloqueiosArt.length} sequência(s)`}
            </Text>
          </Card>

          <Card theme={theme} fundo={COR_FIXA.arcanoFundo} style={{ flex: 1, padding: 14 }}>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 7.5, color: COR_FIXA.arcanoTexto, letterSpacing: 0.9, textTransform: 'uppercase' }}>
              AFINIDADE COM A ÁREA · REFERÊNCIA DO MÉTODO
            </Text>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 13.5, color: '#2E1B6B', marginTop: 6, marginBottom: 3 }}>
              {rotuloAfinidadeArtistica(pesoAfinidadeArt)}
            </Text>
            <Text style={{ fontFamily: theme.fonteTexto, fontSize: 8.5, color: COR_FIXA.arcanoTexto, lineHeight: 1.35 }}>
              Expressão {expArtChave} para {areaLower}
            </Text>
          </Card>

          <Card theme={theme} alt style={{ flex: 1, padding: 14 }}>
            <Nota theme={theme}>TIPO</Nota>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 12.5, color: theme.tinta, marginTop: 6, marginBottom: 3 }}>
              {tipoTitulo}
            </Text>
            <Nota theme={theme}>{tipoSub}</Nota>
          </Card>
        </View>

        <View style={{ marginBottom: 16 }}>
          <H2 theme={theme}>O que isso quer dizer</H2>
          <View style={{ gap: 6 }}>
            <P theme={theme} size={9.5}>
              1. {nomeArtistico} {bloqueiosArt.length === 0 ? 'não apresenta bloqueios nos triângulos' : 'tem bloqueio nos triângulos'}. {rotuloRelacaoComDestino(sintoniaDestino)}.
            </P>
            <P theme={theme} size={9.5}>
              2. Para experimentar o nome, diga-o em voz alta e teste a mesma grafia em uma capa ou um perfil. Veja o roteiro prático no Kit de lançamento.
            </P>
            <P theme={theme} size={9.5}>
              3. Nos contratos e documentos vale o nome civil, {nomeCivil}: o nome artístico convive com ele.
            </P>
            {escolhidoForaDasSugestoes && bloqueiosArt.length > 0 ? (
              <P theme={theme} size={9.5}>
                4. O nome escolhido apresenta sequências repetidas. Ele é mostrado como nome avaliado na Parte 4.
              </P>
            ) : null}
          </View>
        </View>

        <View>
          <H2 theme={theme}>As opções que você viu</H2>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {mostrarProximos && (
              <Card theme={theme} style={{ flex: 1, padding: 12 }}>
                <H3 theme={theme}>Próximas do seu nome</H3>
                <P theme={theme} size={9}>{proximosExibicao.map((p) => p.nome).join(' · ')}</P>
              </Card>
            )}
            {mostrarNovos && (
              <Card theme={theme} style={{ flex: 1, padding: 12 }}>
                <H3 theme={theme}>Totalmente novas</H3>
                <P theme={theme} size={9}>{novosExibicao.map((n) => n.nome).join(' · ')}</P>
              </Card>
            )}
          </View>
        </View>

        <PDFFooter />
      </Page>

      {/* PARTE 1 · O PERFIL ARTÍSTICO (a referência do nome) */}
      <Page size="A4" style={pagePaperStyle}>
        <PDFPageHeader brand={theme.marca} subtitle={`${nomeArtistico} · Parte 1`} />

        <PDFSectionAnchor id="pdf-artistico-perfil" bookmark={{ title: 'Parte 1 · Seu perfil artístico', fit: true }} />
        <SeloParte theme={theme}>Parte 1 · {ehPersonagem ? 'O personagem' : 'Seu perfil artístico'}</SeloParte>
        <H1 theme={theme}>{ehPersonagem ? 'Quem é o personagem' : 'O artista por trás do nome'}</H1>
        <View style={{ marginBottom: 12 }}>
          <P theme={theme} size={9.5}>
            As respostas do chat ajudam a orientar a escolha do nome. Aqui aparecem as referências de perfil usadas na análise.
          </P>
        </View>

        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
          {[
            { titulo: 'Área', valor: areaRotulo },
            { titulo: 'Estilo', valor: detalhesTexto },
            { titulo: 'Persona', valor: personaTexto },
            ...(imagemTexto ? [{ titulo: 'Imagem', valor: imagemTexto }] : []),
          ].map((item) => (
            <Card key={item.titulo} theme={theme} style={{ flex: 1, padding: 10 }}>
              <H3 theme={theme}>{item.titulo}</H3>
              <H4 theme={theme}>{item.valor}</H4>
            </Card>
          ))}
        </View>

        {contextoComplementar.length > 0 && (
          <Card theme={theme} alt style={{ padding: 10, marginBottom: 12 }}>
            <H3 theme={theme}>Suas escolhas de uso</H3>
            {contextoComplementar.map((linha) => <P key={linha.rotulo} theme={theme} size={9}>{linha.rotulo}: {linha.valor}</P>)}
          </Card>
        )}

        <View>
          <PDFSectionAnchor id="pdf-artistico-afinidade" bookmark={{ title: 'Por que o número combina com a área', fit: true }} />
          <H2 theme={theme}>Por que {nomeArtistico} combina com a sua área</H2>
          <Card theme={theme} fundo={COR_FIXA.arcanoFundo} style={{ padding: 14, marginBottom: 10 }}>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 11, color: '#2E1B6B', marginBottom: 4 }}>
              Expressão {expArtChave} · {qualidadeExp} · {rotuloAfinidadeArtistica(pesoAfinidadeArt).toLowerCase()}
            </Text>
            <Text style={{ fontFamily: theme.fonteTexto, fontSize: 10, color: '#2E1B6B', lineHeight: 1.5 }}>
              {explicacaoArea || `Este nome favorece ${qualidadeExp} ${trabalhoNaArea}.`}
            </Text>
          </Card>

          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
            <Card theme={theme} style={{ flex: 1, padding: 10 }}>
              <H3 theme={theme}>Maior afinidade</H3>
              <P theme={theme} size={9.5}>{formatListaNumeros(niveisTabela.maior, ` para ${areaLower}`)}</P>
            </Card>
            <Card theme={theme} style={{ flex: 1, padding: 10 }}>
              <H3 theme={theme}>Alta afinidade</H3>
              <P theme={theme} size={9.5}>{formatListaNumeros(niveisTabela.alta, '')}</P>
            </Card>
            <Card theme={theme} style={{ flex: 1, padding: 10 }}>
              <H3 theme={theme}>Boa afinidade</H3>
              <P theme={theme} size={9.5}>{formatListaNumeros(niveisTabela.boa, '')}</P>
            </Card>
          </View>
          <Nota theme={theme}>
            A afinidade com a área é uma referência para ordenar as opções. Ela não altera a nota nem a relação entre Expressão e Destino.
          </Nota>
        </View>

        <PDFFooter />
      </Page>

      {/* PARTE 2 · O NOME EM DETALHE */}
      <Page size="A4" style={pagePaperStyle}>
        <PDFPageHeader brand={theme.marca} subtitle={`${nomeArtistico} · Parte 2`} />

        <PDFSectionAnchor id="pdf-artistico-nome" bookmark={{ title: 'Parte 2 · O nome em detalhe', fit: true }} />
        <SeloParte theme={theme}>Parte 2 · O nome em detalhe</SeloParte>
        <H1 theme={theme}>{nomeArtistico}</H1>

        <Card theme={theme} style={{ alignItems: 'center', paddingVertical: 10, marginBottom: 12 }}>
          <PDFSectionAnchor id="pdf-artistico-estrela" bookmark={{ title: 'A estrela do nome', fit: true }} />
          <View style={{ alignSelf: 'flex-start' }}>
            <H3 theme={theme}>A estrela do nome</H3>
          </View>
          <PDFEstrelaNome
            score={scoreArt}
            destino={cincoArt.destino ?? 1}
            expressao={cincoArt.expressao ?? 1}
            motivacao={cincoArt.motivacao ?? 1}
            missao={cincoArt.missao ?? 1}
            impressao={cincoArt.impressao ?? 1}
            corRotulo={theme.tinta}
          />
          <Chip theme={theme} fundo={faixaArt.fundo} cor={faixaArt.texto}>
            Nota {scoreArt} · {faixaArt.rotulo} · {bloqueiosArt.length === 0 ? 'sem bloqueios' : `${bloqueiosArt.length} bloqueio(s)`}
          </Chip>
        </Card>

        <View style={{ marginBottom: 4 }}>
          <PDFEstrelaLegenda
            cor={faixaArt.texto}
            fundoNumero={faixaArt.fundo}
            tinta={theme.tinta}
            corpo={theme.tintaSuave}
            pontas={[
              { rotulo: 'Destino', numero: cincoArt.destino ?? 1, texto: `O caminho, vem da sua data. ${cincoArt.destino ? textoNoPalco('destino', cincoArt.destino, DESTINO_DESC[cincoArt.destino]) : ''}` },
              ...numerosArt.map((num) => ({
                rotulo: num.rotulo,
                numero: num.n ?? 1,
                texto: `${num.papel.charAt(0).toUpperCase()}${num.papel.slice(1)}. ${num.n ? textoNoPalco(num.categoria, num.n, num.desc[num.n]) : ''}`,
              })),
            ]}
          />
        </View>

        <View style={{ height: 12 }} />
        <View break>
          <PDFSectionAnchor id="pdf-artistico-arquetipo" bookmark={{ title: 'O arquétipo do nome', fit: true }} />
          <H2 theme={theme}>{ehPersonagem ? 'O arquétipo do personagem' : 'O arquétipo no palco'}</H2>
          <Card theme={theme} fundo={COR_FIXA.arcanoFundo} style={{ padding: 14, marginBottom: 8 }}>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 9, color: COR_FIXA.arcanoTexto, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 2 }}>
              Expressão {cincoArt.expressao ?? '—'} · arquétipo
            </Text>
            <Text style={{ fontFamily: theme.fonteTitulo, fontSize: 18, color: '#2E1B6B', marginBottom: 3 }}>{arquetipoArt.nome}</Text>
            <Text style={{ fontFamily: theme.fonteTexto, fontSize: 10, color: COR_FIXA.arcanoTexto }}>“{arquetipoArt.essencia}”</Text>
          </Card>
          <View style={{ marginBottom: 8 }}>
            <P theme={theme} size={10}>{arquetipoArt.descricao}</P>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
            {[
              { t: 'Presença no palco', v: ARQUETIPO_NO_PALCO[expArtChave]?.presenca },
              { t: 'Como o público tende a ver', v: ARQUETIPO_NO_PALCO[expArtChave]?.publico },
              { t: 'Ponto de atenção', v: ARQUETIPO_NO_PALCO[expArtChave]?.cuidado },
            ].map((x) => (
              <Card key={x.t} theme={theme} style={{ flex: 1, padding: 10 }}>
                <H3 theme={theme}>{x.t}</H3>
                <P theme={theme} size={10}>{x.v ?? ''}</P>
              </Card>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            <Card theme={theme} style={{ flex: 1 }}>
              <H3 theme={theme}>Quando flui bem</H3>
              {arquetipoArt.expressaoPositiva.slice(0, 4).map((x) => (
                <P key={x} theme={theme} size={9.5}>{`· ${x}`}</P>
              ))}
            </Card>
            <Card theme={theme} alt style={{ flex: 1 }}>
              <H3 theme={theme}>Pede atenção</H3>
              {arquetipoArt.expressaoSombra.slice(0, 4).map((x) => (
                <P key={x} theme={theme} size={9.5}>{`· ${x}`}</P>
              ))}
            </Card>
          </View>
        </View>

        <PDFFooter />
      </Page>

      {radarArt && <Page size="A4" style={pagePaperStyle}>
        <PDFPageHeader brand={theme.marca} subtitle={`${nomeArtistico} · Mapa Vibracional`} />
        <PDFSectionAnchor id="pdf-artistico-radar" bookmark={{ title: 'Mapa Vibracional', fit: true }} />
        <PDFMapaVibracionalProduto selecionada={radarArt} referencia={radarNascimentoArt}
          produto="artistico" rotuloReferencia="Nome de nascimento" rotuloSelecionada="Nome artístico"
          aviso={!radarNascimentoArt ? 'A referência de nascimento não está disponível nesta análise.' : undefined} />
        <PDFFooter />
      </Page>}

      <Page size="A4" style={pagePaperStyle}>
        <PDFPageHeader brand={theme.marca} subtitle={`${nomeArtistico} · Parte 2`} />
        {trianguloVidaArt && (
          <Card theme={theme} wrap style={{ alignItems: 'center', marginBottom: 10 }}>
            <PDFSectionAnchor id="pdf-artistico-triangulo" bookmark={{ title: 'Triângulo da Vida do nome', fit: true }} />
            <View style={{ alignSelf: 'flex-start', marginBottom: 4 }}>
              <H3 theme={theme}>Triângulo da Vida de {nomeArtistico}</H3>
            </View>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 10, color: bloqueiosVidaArt.length > 0 ? COR_FIXA.bloqueioTexto : '#047857', marginTop: 6 }}>
              {bloqueiosVidaArt.length > 0 ? `Sequência ${bloqueiosVidaArt.join(', ')} no Triângulo da Vida` : 'Sem sequência repetida no Triângulo da Vida'}
            </Text>
            <View style={{ alignSelf: 'stretch', marginVertical: 8 }}>
              <P theme={theme} size={9}>
                O Triângulo da Vida reúne as letras do nome artístico. A soma dos números vizinhos mostra sequências que pedem atenção, e a ponta indica o arcano regente.
              </P>
            </View>
            <TrianguloPiramideInline data={trianguloVidaArt} label="" cellSize={cellArt} letras={letrasArt} />
          </Card>
        )}

        {arcanoArt && (
          <Card theme={theme} fundo={COR_FIXA.arcanoFundo} style={{ padding: 12 }}>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 9, color: COR_FIXA.arcanoTexto, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 2 }}>
              Arcano regente · a ponta do triângulo
            </Text>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 12, color: '#2E1B6B', marginBottom: 3 }}>
              {trianguloVidaArt?.arcanoRegente} · {arcanoArt.nome} · {arcanoArt.palavraChave}
            </Text>
            <Text style={{ fontFamily: theme.fonteTexto, fontSize: 10, color: '#2E1B6B', lineHeight: 1.5 }}>
              {textoNoPalco('arcano', trianguloVidaArt?.arcanoRegente ?? 0, textoArcanoNoPdf(arcanoArt.descricao))}
            </Text>
            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 10, color: '#2E1B6B', marginTop: 6 }}>No palco, o desafio deste arcano</Text>
            <Text style={{ fontFamily: theme.fonteTexto, fontSize: 10, color: '#2E1B6B', lineHeight: 1.5 }}>{textoArcanoNoPdf(arcanoArt.desafio)}</Text>
          </Card>
        )}

        <PDFFooter />
      </Page>

      <Page size="A4" style={pagePaperStyle}>
        <PDFPageHeader brand={theme.marca} subtitle={`${nomeArtistico} · Parte 2`} />
        <PDFSectionAnchor id="pdf-artistico-complementares" bookmark={{ title: 'Leituras complementares do nome', fit: true }} />
        <SeloParte theme={theme}>Parte 2 · O nome em detalhe</SeloParte>
        <H1 theme={theme}>Leituras complementares do nome</H1>
        <P theme={theme} size={9.5}>O que os números e as repetições convidam você a observar no nome escolhido, sem prever resultados na carreira.</P>
        {leiturasComplementares.map((bloco) => (
          <Card key={bloco.titulo} theme={theme} alt style={{ padding: 11, marginTop: 10 }}>
            <H3 theme={theme}>{bloco.titulo}</H3>
            <P theme={theme} size={9}>{bloco.contexto}</P>
            {bloco.itens.length
              ? <P theme={theme} size={9.5}>{bloco.itens.join('; ')}</P>
              : <Nota theme={theme}>Nenhum identificado nesta leitura.</Nota>}
          </Card>
        ))}
        <PDFFooter />
      </Page>

      {/* PARTE 3 · VOCÊ E O NOME */}
      <Page size="A4" style={pagePaperStyle}>
        <PDFPageHeader brand={theme.marca} subtitle={`${nomeArtistico} · Parte 3`} />

        <PDFSectionAnchor id="pdf-artistico-voce" bookmark={{ title: 'Parte 3 · Você e o nome', fit: true }} />
        <SeloParte theme={theme}>Parte 3 · Você e o nome</SeloParte>
        <H1 theme={theme}>O nome e a sua data</H1>
        <View style={{ marginBottom: 12 }}>
          <P theme={theme} size={9.5}>
            Mesmo {ehPersonagem ? 'sendo de um personagem' : 'sendo um nome novo'}, quem usa o nome é você. Por isso ele é calculado com a sua data de nascimento, {dataNascFormatada}.
          </P>
        </View>

        <Card theme={theme} style={{ padding: 14, marginBottom: 12 }}>
          <H3 theme={theme}>Destino {cincoArt.destino ?? '—'} · vem da sua data e não muda com o nome</H3>
          <H4 theme={theme}>{cincoArt.destino ? (NUMERO_NOMES[cincoArt.destino] ?? '') : ''}</H4>
          {cincoArt.destino && (
            <Link src="#pdf-artistico-estrela" style={{ fontFamily: theme.fonteTexto, fontSize: 9.5, color: theme.tinta }}>
              Veja o significado do Destino na estrela do nome.
            </Link>
          )}
          <View style={{ marginTop: 8 }}>
            <Chip
              theme={theme}
              fundo={sintoniaDestino === 'desfavoravel' ? COR_FIXA.bloqueioFundo : sintoniaDestino === 'neutro' ? COR_FIXA.igualFundo : COR_FIXA.melhorouFundo}
              cor={sintoniaDestino === 'desfavoravel' ? COR_FIXA.bloqueioTexto : sintoniaDestino === 'neutro' ? COR_FIXA.igualTexto : COR_FIXA.melhorouTexto}
            >
              Expressão {cincoArt.expressao} · {rotuloRelacaoComDestino(sintoniaDestino)}
            </Chip>
          </View>
        </Card>

        <Card theme={theme} alt style={{ padding: 14 }}>
          <H3 theme={theme}>De onde vem o nome</H3>
          <P theme={theme} size={10}>
            {escolhidoEhProximo
              ? `${nomeArtistico} nasce do seu nome civil, ${nomeCivil}: mantém uma raiz conhecida e ganha forma de palco.`
              : escolhidoEhNovo
                ? `${nomeArtistico} foi criado a partir do seu perfil. Não depende do nome civil, que segue valendo nos documentos.`
                : `${nomeArtistico} é uma escolha sua, calculada com a sua data. O nome civil segue valendo nos documentos.`}
          </P>
        </Card>

        {!temOpcoes && (
          <View style={{ marginTop: 16 }} wrap={false}>
            <PDFSectionAnchor id="pdf-artistico-opcoes" bookmark={{ title: 'Parte 4 · Nome avaliado', fit: true }} />
            <SeloParte theme={theme}>Parte 4 · Nome avaliado</SeloParte>
            <H2 theme={theme}>Nome avaliado</H2>
            <P theme={theme} size={9.5}>
              Este relatório traz a avaliação de {nomeArtistico}{escolhidoTestado ? ', um nome que você testou' : ''}: nota {scoreArt}
              {bloqueiosArt.length > 0 ? `, com bloqueio (${bloqueiosArt.map((b) => b.codigo).join(', ')})` : ', sem bloqueio'}.
            </P>
          </View>
        )}
        <PDFFooter />
      </Page>

      {/* PARTE 4 · AS OPÇÕES */}
      {temOpcoes && <Page size="A4" style={pagePaperStyle}>
        <PDFPageHeader brand={theme.marca} subtitle={`${nomeArtistico} · Parte 4`} />

        <PDFSectionAnchor id="pdf-artistico-opcoes" bookmark={{ title: 'Parte 4 · As opções que você viu', fit: true }} />
        <SeloParte theme={theme}>Parte 4 · As opções que você viu</SeloParte>
        <H1 theme={theme}>{mostrarProximos && mostrarNovos ? 'Próximos e totalmente novos' : mostrarProximos ? 'Próximos do seu nome' : 'Totalmente novos'}</H1>
        <View style={{ marginBottom: 10 }}>
          <P theme={theme} size={9.5}>
            {mostrarProximos && mostrarNovos
              ? 'Todas as sugestões são sem bloqueio. Os próximos partem do seu nome civil (nota mínima 70). Os novos são criados para o seu perfil e só entram com nota 80 ou mais.'
              : mostrarProximos
                ? 'Todas as sugestões são sem bloqueio e partem do seu nome civil, com nota mínima 70.'
                : 'Todas as sugestões são sem bloqueio, criadas para o seu perfil, com nota 80 ou mais.'}
          </P>
        </View>

        {escolhidoForaDasSugestoes && (
          <Card theme={theme} alt style={{ padding: 10, marginBottom: 10 }}>
            <P theme={theme} size={9.5}>
              {nomeArtistico} {escolhidoTestado ? 'é um nome que você testou' : 'aparece como nome avaliado'}: nota {scoreArt}
              {bloqueiosArt.length > 0 ? `, com bloqueio (${bloqueiosArt.map((b) => b.codigo).join(', ')})` : ', sem bloqueio'}.
            </P>
          </Card>
        )}
        {[
          { titulo: 'Totalmente novos', itens: mostrarNovos ? novosExibicao : [] },
          { titulo: 'Próximos do seu nome', itens: mostrarProximos ? proximosExibicao : [] },
        ]
          .filter((g) => g.itens.length > 0)
          .map((grupo) => (
            <View key={grupo.titulo} style={{ marginBottom: 12 }}>
              <H2 theme={theme}>{grupo.titulo}</H2>
              <View style={{ gap: 6 }}>
                {grupo.itens.map((item) => {
                  const faixaItem = faixaNotaPapel(item.nota);
                  const ehEscolhido = normalizarNome(item.nome) === escolhidoNorm;
                  const expItem = chaveExpressao(item.expressao);
                  const pesoItem = afinidadeExpressaoArea(expItem, areaId);
                  return (
                    <Card key={`${grupo.titulo}-${item.nome}`} theme={theme} style={{ padding: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                            <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 11, color: theme.tinta }}>
                              {item.nome}
                            </Text>
                            {ehEscolhido && (
                              <Chip theme={theme} fundo={theme.tinta} cor="#F3E7C4">
                                Escolhido
                              </Chip>
                            )}
                          </View>
                          {item.tecnica && <P theme={theme} size={9}>Técnica: {item.tecnica}</P>}
                        </View>

                        <View style={{ width: 92, alignItems: 'flex-start' }}>
                          <Chip theme={theme} fundo={faixaItem.fundo} cor={faixaItem.texto}>
                            {item.nota} · {faixaItem.rotulo}
                          </Chip>
                        </View>

                        <View style={{ width: 108 }}>
                          <Text style={{ fontFamily: theme.fonteTexto, fontSize: 8.5, color: COR_FIXA.arcanoTexto }}>
                            Referência do método: Expressão {expItem} · {rotuloAfinidadeArtistica(pesoItem).toLowerCase()}
                          </Text>
                        </View>
                      </View>
                    </Card>
                  );
                })}
              </View>
            </View>
          ))}

        <PDFFooter />
      </Page>}

      {/* PARTE 5 · NO PALCO */}
      <Page size="A4" style={pagePaperStyle}>
        <PDFPageHeader brand={theme.marca} subtitle={`${nomeArtistico} · Parte 5`} />

        <PDFSectionAnchor id="pdf-artistico-palco" bookmark={{ title: 'Parte 5 · No palco', fit: true }} />
        <SeloParte theme={theme}>Parte 5 · No palco</SeloParte>
        <H1 theme={theme}>Como usar o seu nome artístico</H1>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6, marginBottom: 14 }}>
          {USOS_PALCO.map((uso) => (
            <Card key={uso.titulo} theme={theme} style={{ width: '48.5%', padding: 12 }}>
              <H3 theme={theme}>{uso.titulo}</H3>
              <P theme={theme} size={8.8}>{uso.descricao}</P>
            </Card>
          ))}
        </View>

        <View style={{ marginBottom: 14 }}>
          <PDFSectionAnchor id="pdf-artistico-assinatura" bookmark={{ title: 'A assinatura artística', fit: true }} />
          <H2 theme={theme}>A assinatura artística</H2>
          <Card theme={theme} style={{ padding: 14 }}>
            <Text style={{ fontFamily: theme.fonteTitulo, fontSize: 20, color: '#B8902B', opacity: 0.55, marginBottom: 12 }}>
              {nomeArtistico}
            </Text>
            <View style={{ height: 0.8, backgroundColor: '#E2DCCD', marginBottom: 22 }} />
            <View style={{ height: 0.8, backgroundColor: '#E2DCCD', marginBottom: 12 }} />
            <PDFChecklistTracado theme={theme} />
            <P theme={theme} size={9}>
              Isso vale para autógrafos. Em capas e redes, mantenha a mesma grafia; o desenho à mão não precisa virar a arte digital.
            </P>
          </Card>
        </View>

        <Card theme={theme} alt style={{ padding: 14 }}>
          <H4 theme={theme}>Contratos e documentos (informativo)</H4>
          <P theme={theme} size={8.8}>{AVISO_ARTISTICO_CONTRATOS_TEXT}</P>
        </Card>

        <PDFFooter />
      </Page>

      <Page size="A4" style={pagePaperStyle}>
        <PDFPageHeader brand={theme.marca} subtitle="Parte 5 · No palco" />
        <PDFSectionAnchor id="pdf-artistico-kit" bookmark={{ title: 'Kit de lançamento', fit: true }} />
        <SeloParte theme={theme}>Parte 5 · No palco</SeloParte>
        <H1 theme={theme}>Kit de lançamento</H1>
        <H2 theme={theme}>Bio curta</H2>
        <Card theme={theme} style={{ padding: 16, marginBottom: 18 }}>
          {launch.bios.map((copy, i) => <P key={i} theme={theme} size={9}>{i + 1}. {copy}</P>)}
          <P theme={theme} size={9}>Frase de lançamento: {launch.launchLine}</P>
        </Card>
        <H2 theme={theme}>Assinatura de e-mail</H2>
        <Card theme={theme} style={{ padding: 16, marginBottom: 18 }}>
          <H3 theme={theme}>{nomeArtistico}</H3>
          <P theme={theme}>{areaRotulo}</P>
        </Card>
        <H2 theme={theme}>Antes de divulgar</H2>
        <Card theme={theme} style={{ padding: 13, marginBottom: 14 }}>
          <P theme={theme} size={9}>Grave como você pronuncia o nome e envie a um colaborador. Fixe a mesma grafia em capas, redes e créditos.</P>
          <P theme={theme} size={9}>{identificadorConferir
            ? `Identificador para conferir nas redes: ${identificadorConferir}. Nenhuma disponibilidade foi verificada.`
            : 'Escolha um identificador curto nas redes e verifique a disponibilidade antes de anunciar.'}</P>
          <P theme={theme} size={9}>Pesquise nomes semelhantes nas redes e na busca de marcas do INPI antes do lançamento.</P>
        </Card>
        <H2 theme={theme}>Cartão para compartilhar</H2>
        <View wrap={false} style={{ padding: 28, backgroundColor: '#20192D', borderRadius: 12 }}>
          <Text style={{ fontFamily: theme.fonteTextoBold, fontSize: 10, color: '#D9C7AE', marginBottom: 12 }}>{areaRotulo}</Text>
          <Text style={{ fontFamily: theme.fonteTitulo, fontSize: nomeArtistico.length > 40 ? 21 : 30, color: '#FFF4DC' }}>{nomeArtistico}</Text>
        </View>
        <PDFFooter />
      </Page>

      {/* ANEXOS (DEV-359) · triângulos complementares e fases da carreira */}
      <PDFAnexosNome
        nome={nomeArtistico}
        triangulos={triangulosArt}
        dataNascimento={dataNascRaw}
        vidaAnchor="pdf-artistico-triangulo"
        contexto="artista"
        tema={{ fundoPagina: theme.paginaFundo, texto: theme.destaqueTexto, tinta: theme.tinta, corpo: theme.tintaSuave, apagado: theme.apagado, arcanoFundo: COR_FIXA.arcanoFundo, arcanoTexto: COR_FIXA.arcanoTexto, destaque: COR_FIXA.arcano }}
        pageStyle={pagePaperStyle}
        nomeCabecalho={nomeArtistico}
        rodape={<PDFFooter />}
      />

      <PDFComoCalculamosNome
        triangleAnchor="pdf-artistico-triangulo"
        theme={theme}
        nome={nomeArtistico}
        numeros={cincoArt}
        triangulo={trianguloVidaArt}
        nota={scoreArt}
        descontos={avaliacaoArt.descontos}
        referencia={`A Expressão ${expArtChave} tem ${rotuloAfinidadeArtistica(pesoAfinidadeArt).toLowerCase()} com a área de ${areaRotulo.toLowerCase()}. A afinidade orienta a ordem das sugestões como referência do método.`}
      />
    </Document>
  );
}
