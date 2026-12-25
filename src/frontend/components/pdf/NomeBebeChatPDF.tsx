import { ressalvaEstiloBebe } from '../../../shared/nome-bebe/estilo-curadoria';
import { resumoComparacaoJanela } from '../../../shared/nome-bebe/resumo-comparacao-janela';
import { avisoEstimativaDataPrevista, AVISO_JANELA } from '../../../shared/nome-bebe/calendario';
import { explicacaoLicao9Bebe, leituraComplementarBebe } from '../../../shared/nome-bebe/leitura-complementar';
/**
 * NomeBebeChatPDF — manual em PDF para os pais do caminho do bebê (DEV-330).
 *
 * Independente do `NomeBebePDF.tsx` legado. Segue as 7 páginas do layout base aprovado
 * (`docs/architecture/pdf-layout-base/Bebe*.dc.html`), com paleta pastel por sexo
 * (menina rosa, menino azul, indefinição neutro verde-menta/lavanda) e linguagem
 * acolhedora de tendências para os pais.
 *
 * Ordem das 7 páginas:
 *   1. Capa pastel
 *   2. Carta aos pais + Como usar este manual + Sobre o registro (sem prazos numéricos)
 *   3. Parte 1 · Quem está chegando (Destino + selo de dias se data prevista + estrela)
 *   4. Parte 2 · O nome (tabela comparativa + tira dos dias possíveis do parto se prevista)
 *   5. Parte 3 · Entender [nome] (5 cards, um por ponta da estrela, e a convivência em quadro separado)
 *   6. Parte 4 · Crescer juntos (fases + qualidades para cultivar + caminho holístico) e as cores do nome
 *   7. Para guardar (primeira foto + história do nome + carta para quando crescer)
 *
 * Bebê já registrado com harmonização escolhida (DEV-359): o manual inteiro (essência, família, lado
 * emocional, cinco números e cores) lê o nome do registro, e a harmonização escolhida entra como parte
 * própria depois da Parte 3, na lógica do Nome Social (nome de nascimento x nome harmonizado).
 */
import { PDFComoCalculamosNome } from './shared/PDFComoCalculamosNome';
import { avaliarNome } from '../../../backend/numerology/score';
import { isScoreV3 } from '../../../backend/numerology/score-version';
import { Document, Page, View, Text, Svg, Circle, Path, Link } from '@react-pdf/renderer';
import { PDFSectionAnchor } from './shared/PDFSectionAnchor';
import { PDFCalendarioDias } from './shared/PDFCalendarioDias';
import { PDFEstrelaNome as EstrelaBebe, PDFEstrelaLegenda } from './shared/PDFEstrelaNome';
import { PDFCoresBebe } from './shared/PDFCoresBebe';
import { PDFBebeComparativo } from './shared/PDFBebeComparativo';
import { PDFBebeNomeHarmonizado } from './shared/PDFBebeNomeHarmonizado';
import { agruparTriangulosComplementares } from './shared/pdfTriangulosIguais';
import { PDFAnexosNome } from './shared/PDFAnexosNome';
import { coresDoNome } from '../../../shared/nome-bebe/cores-nome';
import { nomeBebeFoiDigitado, nomeBebeFoiSugerido } from '../../../shared/nome-bebe/origem-no-calendario';
import {
  ARCANO_BEBE,
  IMPRESSAO_BEBE,
  QUALIDADE_NUMERO_BEBE,
  arquetipoBebe,
  conexoesArcanoNumeros,
  textoArcanoBebe,
  numeroNaInfancia,
} from '../../../backend/numerology/products/nome-bebe-chat/temperamento-pais';
import { montarSerieRadarPDF, PDFMapaVibracionalProduto } from './shared/PDFMapaVibracional';
import { buildBebeChatTocEntries } from './shared/pdfTocCatalog';
import { BODY_FONT, BODY_FONT_BOLD, TITLE_FONT, formatDate } from './shared/PDFFonts';
import { normalizeBirthDateForNumerology } from './shared/pdfBirthDate';
import type { ProductPDFProps } from './shared/PDFTypes';
import { AVISO_AUTOCONHECIMENTO } from '../../../shared/legal';
import { calcularExpressao } from '../../../backend/numerology/numbers';
import {
  avaliarCandidatoLivre,
  candidatoOfertavel,
  NOTA_MINIMA_NOME_LIVRE,
  NOTA_MINIMA_NOME_NOVO,
} from '../../../backend/numerology/products/shared/avaliar-candidato';
import { gerarJanelaDatas } from '../../../backend/numerology/products/nome-bebe-chat/janela';
import { chaveNomeNaJanela, formatoNotaJanela, metricasComparacaoJanela, nomesSalvosNaJanela } from '../../../backend/numerology/products/nome-bebe-chat/comparacao-janela';
import { calendarioDoNome, sobrenomesComSequencia, textoSobrenomeComSequencia } from '../../../backend/numerology/products/nome-bebe-chat/index';
import { calcularImpressao, calcularMotivacao } from '../../../backend/numerology/numbers';
import { calcularTodosTriangulos, calcularTrianguloVida } from '../../../backend/numerology/triangle';
import { TABELA_HARMONIZACAO, avaliarCompatibilidade } from '../../../backend/numerology/harmonization';
import { getArcano } from '../../../backend/numerology/arcanos';
import { TrianguloPiramideInline } from './shared/PDFMarkdownRenderer';
import {
  DESTINO_BEBE,
  EXPRESSAO_BEBE,
  FASES_BEBE,
  MISSAO_BEBE,
  MOTIVACAO_BEBE,
  QUALIDADE_LICAO_BEBE,
  adaptGeneroTextoBebe,
  chaveNumeroBebe,
  chaveSimplesBebe,
  pronomeBebe,
  textoConvivenciaPaisBebe,
} from '../../../backend/numerology/products/nome-bebe-chat/textos-pais';
import { avisoBebePorSituacao } from '../../../shared/interactive-engine/ramos/bebe';
import type { NomesBebePersistidos, NomeBebeItemPersistido } from '../../../shared/chat-analysis-persist';
import type { PerfilChatPersistido } from '../../../shared/interactive-engine/questionnaire-map';
import { COR_FIXA, faixaNotaPapel, LAYOUT_THEME_PADRAO } from './layout/pdfLayoutTheme';

type TomSexo = 'menina' | 'menino' | 'indefinido';

interface PaletaBebe {
  fundo: string;
  suave: string;
  suave2: string;
  acento: string;
  texto: string;
  apagado: string;
  linha: string;
}

const PALETA_POR_SEXO: Record<TomSexo, PaletaBebe> = {
  menina: {
    fundo: '#FFF6F4',
    suave: '#FCE3E7',
    suave2: '#F3E9FB',
    acento: '#D98A99',
    texto: '#9E4A5B',
    apagado: '#8C6B70',
    linha: '#EADFDC',
  },
  menino: {
    fundo: '#F5F9FD',
    suave: '#DDEBF8',
    suave2: '#EAF5F0',
    acento: '#7FA8CE',
    texto: '#3F6E96',
    apagado: '#5F7487',
    linha: '#DCE6F0',
  },
  indefinido: {
    fundo: '#F6FAF7',
    suave: '#DDF0E6',
    suave2: '#EFE9FB',
    acento: '#86BBA2',
    texto: '#3F7A61',
    apagado: '#5E7468',
    linha: '#DCE8E1',
  },
};

const TINTA_BEBE = '#4A3A36';
const CORPO_BEBE = '#5C4B46';

function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] || nome.trim();
}

function normalizar(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

function saudacaoPais(mae: string | null, pai: string | null): {
  capaFeitoPor: string;
  cartaTitulo: string;
  assinaturaCarta: string;
} {
  const m = mae ? primeiroNome(mae) : null;
  const p = pai ? primeiroNome(pai) : null;
  if (m && p) {
    return {
      capaFeitoPor: `feito por ${m} e ${p}`,
      cartaTitulo: `Para ${m} e ${p}`,
      assinaturaCarta: `Com amor, ${m} e ${p}`,
    };
  }
  if (m) {
    return {
      capaFeitoPor: `feito com amor por ${m}`,
      cartaTitulo: `Para ${m}`,
      assinaturaCarta: `Com amor, ${m}`,
    };
  }
  if (p) {
    return {
      capaFeitoPor: `feito com amor por ${p}`,
      cartaTitulo: `Para ${p}`,
      assinaturaCarta: `Com amor, ${p}`,
    };
  }
  return {
    capaFeitoPor: 'feito com carinho para a família',
    cartaTitulo: 'Para a família',
    assinaturaCarta: 'Com amor, da sua família',
  };
}

function CabecalhoPastel({
  paleta,
  subtitulo,
}: {
  paleta: PaletaBebe;
  subtitulo: string;
}) {
  return (
    <View
      fixed
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
      }}
    >
      <Text style={{ fontFamily: TITLE_FONT, fontSize: 10, letterSpacing: 1.8, color: paleta.texto }}>
        NOME MAGNÉTICO
      </Text>
      <Text style={{ fontFamily: BODY_FONT, fontSize: 8.5, color: paleta.apagado }}>
        {subtitulo}
      </Text>
    </View>
  );
}

function RodapePastel({
  paleta,
  notaRodape,
}: {
  paleta: PaletaBebe;
  notaRodape?: string;
}) {
  return (
    <View
      fixed
      style={{
        position: 'absolute',
        bottom: 24,
        left: 46,
        right: 46,
        gap: 4,
      }}
    >
      <Text style={{ fontFamily: BODY_FONT, fontSize: 6.2, color: paleta.apagado, lineHeight: 1.3 }}>
        {AVISO_AUTOCONHECIMENTO}
      </Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontFamily: BODY_FONT, fontSize: 8, color: paleta.apagado }}>
          {notaRodape ?? 'Fala de tendências e qualidades, nunca de destino fechado.'}
        </Text>
        <Text
          style={{ fontFamily: BODY_FONT, fontSize: 8, color: paleta.apagado }}
          render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`}
        />
      </View>
    </View>
  );
}

export function NomeBebeChatPDF({ analysis, pdfRender }: ProductPDFProps) {
  const freqData = (analysis.frequencias_numeros as Record<string, unknown> | null) ?? {};
  const perfilChat = (freqData.perfilChat as PerfilChatPersistido | undefined) ?? {};
  const nomesSalvos = (freqData.nomesBebe as NomesBebePersistidos | undefined) ?? null;

  const sexoRaw = perfilChat.bebeSexo;
  const sexo: TomSexo = sexoRaw === 'menina' || sexoRaw === 'menino' ? sexoRaw : 'indefinido';
  const paleta = PALETA_POR_SEXO[sexo];
  const pr = pronomeBebe(sexo);

  const nomeSelecionado = (
    nomesSalvos?.escolhido?.trim() ||
    (typeof freqData.selectedNomeSocial === 'string' ? freqData.selectedNomeSocial.trim() : '') ||
    perfilChat.bebeNomeRegistrado?.trim() ||
    analysis.nome_completo
  ).trim();
  const nomeRegistrado = perfilChat.bebeNomeRegistrado?.trim() ?? '';
  const harmonizado =
    perfilChat.bebeSituacao === 'nasceu_registrado' &&
    Boolean(nomeRegistrado) &&
    nomeRegistrado.toLowerCase().replace(/\s+/g, ' ') !== nomeSelecionado.toLowerCase().replace(/\s+/g, ' ');
  // O nome que o manual lê: no bebê registrado é sempre o do registro, que não muda.
  const manualRegistrado = harmonizado && nomeBebeFoiDigitado(nomeSelecionado, nomesSalvos);
  const tituloComparacao = manualRegistrado ? 'Comparação com o nome testado' : 'Harmonização do nome';
  const nomeAlternativo = manualRegistrado ? 'nome testado' : 'nome harmonizado';
  const nomeEscolhido = harmonizado ? nomeRegistrado : nomeSelecionado;
  const primeiro = primeiroNome(nomeEscolhido);

  const mae = perfilChat.bebeMae?.trim() || null;
  const pai = perfilChat.bebePai?.trim() || null;
  const paisTexto = saudacaoPais(mae, pai);

  const dataBruta = perfilChat.bebeData?.trim() || formatDate(analysis.data_nascimento) || '';
  const dataRaw = normalizeBirthDateForNumerology(dataBruta);
  const dataDisplay = formatDate(dataBruta) || dataRaw;

  const isDataPrevista =
    perfilChat.bebeSituacao === 'nao_nasceu' && perfilChat.bebeDataTipo === 'prevista';
  const avisoSituacao = avisoBebePorSituacao(perfilChat.bebeSituacao);
  // DEV-359: os quatro caminhos (data prevista, data marcada, nascido sem registro e registrado)
  // usam o mesmo manual, e o texto acompanha cada um.
  const registrado = perfilChat.bebeSituacao === 'nasceu_registrado';
  const jaNasceu = registrado || perfilChat.bebeSituacao === 'nasceu_sem_registro';
  const dataMarcada = !jaNasceu && !isDataPrevista;
  const tituloParte1 = jaNasceu ? 'Parte 1 · Quem chegou' : 'Parte 1 · Quem está chegando';
  const textoRegistro =
    avisoSituacao ||
    'As regras de registro e de mudança de nome são do cartório da sua cidade. Confirme sempre no cartório ou com um advogado de sua confiança antes do registro.';

  const av = avaliarCandidatoLivre(nomeEscolhido, dataRaw);
  const faixaEscolhido = faixaNotaPapel(av.score);
  const destChave = chaveNumeroBebe(av.destino);
  const expChave = chaveNumeroBebe(av.expressao);
  const motChave = chaveNumeroBebe(av.motivacao);
  const misChave = chaveNumeroBebe(av.missao);
  const expSimples = chaveSimplesBebe(av.expressao);

  const destinoCopy = DESTINO_BEBE[destChave] ?? DESTINO_BEBE[1]!;
  const expressaoCopy = EXPRESSAO_BEBE[expChave] ?? EXPRESSAO_BEBE[1]!;
  const motivacaoCopy = MOTIVACAO_BEBE[motChave] ?? MOTIVACAO_BEBE[1]!;
  const missaoCopy = MISSAO_BEBE[misChave] ?? MISSAO_BEBE[1]!;
  const fases = FASES_BEBE[expSimples] ?? FASES_BEBE[1]!;

  // Expressão dos pais (para o card "Vocês e [nome]").
  const expressaoPais = [mae, pai]
    .filter((n): n is string => Boolean(n))
    .map((n) => calcularExpressao(n));
  const convivencia = textoConvivenciaPaisBebe(expressaoPais, av.expressao, av.destino, primeiro);

  // DEV-359 · Conexões com quem cuida: números em comum e sintonia com o Destino do bebê.
  const numerosBebe = [
    { rotulo: 'Expressão', n: av.expressao },
    { rotulo: 'Motivação', n: av.motivacao },
    { rotulo: 'Impressão', n: av.impressao },
  ];
  const conexoesPais = (
    [
      ['Mãe', mae],
      ['Pai', pai],
    ] as const
  )
    .filter((x): x is readonly ['Mãe' | 'Pai', string] => Boolean(x[1]))
    .map(([papel, nome]) => {
      const exp = calcularExpressao(nome);
      const mot = calcularMotivacao(nome);
      const imp = calcularImpressao(nome);
      const doPai = [
        { rotulo: 'Expressão', n: exp },
        { rotulo: 'Motivação', n: mot },
        { rotulo: 'Impressão', n: imp },
      ];
      const emComum = new Map<number, { pai: string; bebe: string }>();
      for (const a of doPai) {
        for (const b of numerosBebe) {
          const chave = chaveNumeroBebe(a.n);
          if (chave === chaveNumeroBebe(b.n) && !emComum.has(chave)) {
            emComum.set(chave, { pai: a.rotulo, bebe: b.rotulo });
          }
        }
      }
      const primeiroPai = primeiroNome(nome);
      const linhas = [...emComum.entries()].map(([n, onde]) =>
        onde.pai === onde.bebe
          ? `${primeiroPai} e ${primeiro} têm a mesma ${onde.pai} ${n}: ${QUALIDADE_NUMERO_BEBE[n] ?? 'uma mesma vibração'} em comum.`
          : `A ${onde.pai} ${n} de ${primeiroPai} aparece na ${onde.bebe} de ${primeiro}: ${QUALIDADE_NUMERO_BEBE[n] ?? 'uma mesma vibração'} passa de um para o outro.`,
      );
      const sintonia = avaliarCompatibilidade(exp, av.destino);
      const destInfo = DESTINO_BEBE[chaveNumeroBebe(av.destino)] ?? DESTINO_BEBE[1]!;
      linhas.push(
        sintonia === 'favoravel'
          ? `O jeito de se expressar de ${primeiroPai} (Expressão ${exp}) conversa bem com o caminho de ${primeiro}, de ${destInfo.titulo.toLowerCase()}.`
          : sintonia === 'neutro'
            ? `O jeito de se expressar de ${primeiroPai} (Expressão ${exp}) acompanha com tranquilidade o caminho de ${primeiro}, de ${destInfo.titulo.toLowerCase()}.`
            : `${primeiroPai} traz um ritmo diferente (Expressão ${exp}) do caminho de ${primeiro}: essa diferença amplia o repertório da casa.`,
      );
      if (emComum.size === 0) {
        linhas.unshift(`${primeiroPai} e ${primeiro} têm números diferentes no nome: cada um traz uma qualidade nova para a família.`);
      }
      return { papel, nome, exp, mot, imp, linhas };
    });

  const expressoesQueCombinam =
    (TABELA_HARMONIZACAO[av.destino] ?? TABELA_HARMONIZACAO[chaveSimplesBebe(av.destino)])?.favoravel ?? [];
  const trianguloVida = calcularTrianguloVida(nomeEscolhido);
  const letrasNome = nomeEscolhido
    .replace(/\s+/g, '')
    .replace(/[^a-zA-ZÀ-ÖØ-öø-ÿ]/g, '')
    .toUpperCase()
    .split('');
  const cellTri = Math.min(18, Math.max(6, Math.floor(470 / Math.max(letrasNome.length, 1)) - 1));
  const arcanoRegente = trianguloVida.arcanoRegente ? getArcano(trianguloVida.arcanoRegente) : null;
  const sequenciasVida = trianguloVida.sequenciasNegativas;

  // Lições kármicas como qualidades positivas para cultivar juntos.
  const licoesLista = av.licoesCarmicas.map((l) => QUALIDADE_LICAO_BEBE[l.numero] ??
    `${l.titulo.split(' — ').pop()?.toLocaleLowerCase('pt-BR')} (${l.numero})`);

  const complemento = leituraComplementarBebe(av, isDataPrevista);
  const explicacaoLicao9 = explicacaoLicao9Bebe(av.licoesCarmicas);

  // Janela de 29 dias (SOMENTE quando data prevista).
  const seusSalvos = nomesSalvos?.seusNomes ?? [];
  const sugestoesSalvas = nomesSalvos?.sugestoes ?? [];
  const ehSugestaoEscolhida = nomeBebeFoiSugerido(nomeEscolhido, nomesSalvos);
  const notaMinimaStrip = ehSugestaoEscolhida ? NOTA_MINIMA_NOME_NOVO : NOTA_MINIMA_NOME_LIVRE;

  const salvoDoEscolhido = [...seusSalvos, ...sugestoesSalvas].find(
    (x) => normalizar(x.nome) === normalizar(nomeEscolhido),
  );
  // DEV-359: sobrenomes que ficaram fora da sugestão por já formarem sequência.
  const omitidosEscolhido = salvoDoEscolhido?.sobrenomesOmitidos ?? [];
  const seqOmitidos = sobrenomesComSequencia(omitidosEscolhido, dataRaw);

  const janelaDatas = isDataPrevista ? gerarJanelaDatas(dataRaw) : null;
  const tiraDias = janelaDatas ? calendarioDoNome(nomeEscolhido, janelaDatas.datas, notaMinimaStrip) : [];

  const diasBonsContados = tiraDias.filter((d) => d.status === 'bom').length;
  const diasTotaisContados = tiraDias.length;

  const mostrarFamilia = conexoesPais.length > 0 || seqOmitidos.length > 0;
  const candidatosJanela = janelaDatas ? nomesSalvosNaJanela(nomesSalvos, janelaDatas) : [];
  const mostrarMetricasComparativas = candidatosJanela.length >= 2;

  // Tabela comparativa (Parte 2 · O nome)
  interface LinhaComparativaBebe {
    nome: string;
    origem: string;
    nota: number;
    bloqueios: string[];
    diasTexto: string;
    ressalvaEstilo?: string;
    metricas?: ReturnType<typeof metricasComparacaoJanela>;
  }

  const linhasTabela: LinhaComparativaBebe[] = [];
  const vistosTabela = new Set<string>();
  const adicionaLinha = (item: NomeBebeItemPersistido, origemPadrao: string) => {
    const k = normalizar(item.nome);
    if (vistosTabela.has(k)) return;
    vistosTabela.add(k);
    const avLinha = avaliarCandidatoLivre(item.nome, dataRaw);
    const vida = avLinha.bloqueios.filter((b) => b.triangulos.includes('vida')).map((b) => b.codigo);
    const candidatoJanela = mostrarMetricasComparativas
      ? candidatosJanela.find(c => chaveNomeNaJanela(c.nome) === chaveNomeNaJanela(item.nome)) : undefined;
    const metricas = candidatoJanela && janelaDatas
      ? metricasComparacaoJanela(candidatoJanela, janelaDatas.datas) : undefined;
    const calendario = janelaDatas && !metricas ? calendarioDoNome(item.nome, janelaDatas.datas,
      nomeBebeFoiSugerido(item.nome, nomesSalvos) ? NOTA_MINIMA_NOME_NOVO : NOTA_MINIMA_NOME_LIVRE) : null;
    const diasText = metricas
      ? `${metricas.favoraveis} de ${metricas.total}`
      : calendario ? `${calendario.filter((d) => d.status === 'bom').length} de ${calendario.length}`
      : vida.length ? 'Com atenção' : 'Sem bloqueios na Vida';
    linhasTabela.push({
      nome: item.nome,
      origem: k === normalizar(nomeEscolhido)
        ? (registrado ? 'Registrado' : isDataPrevista ? `Escolhido · ${nomeBebeFoiSugerido(item.nome, nomesSalvos) ? 'sugestão' : 'lista de vocês'}` : 'Escolhido')
        : origemPadrao,
      nota: avLinha.score,
      bloqueios: vida,
      diasTexto: diasText,
      metricas,
      ressalvaEstilo: isDataPrevista && origemPadrao === 'Sugestão' ? ressalvaEstiloBebe(item.aderenciaEstilo) : undefined,
    });
  };

  // Escolhido sempre em primeiro
  const escolhidoSalvo = [...seusSalvos, ...sugestoesSalvas].find(
    (s) => normalizar(s.nome) === normalizar(nomeEscolhido),
  );
  if (escolhidoSalvo) {
    adicionaLinha(escolhidoSalvo, sugestoesSalvas.includes(escolhidoSalvo) ? 'Sugestão' : 'Escolhido');
  } else {
    linhasTabela.push({
      nome: nomeEscolhido,
      origem: registrado ? 'Registrado' : 'Escolhido',
      nota: av.score,
      bloqueios: sequenciasVida,
      diasTexto: isDataPrevista
        ? `${diasBonsContados} de ${diasTotaisContados}`
        : sequenciasVida.length > 0
          ? 'Com atenção'
          : 'Sem bloqueios',
    });
    vistosTabela.add(normalizar(nomeEscolhido));
  }

  // No registrado não há comparação com outros nomes: as formas harmonizadas ficam na parte própria.
  if (!registrado) {
    for (const s of seusSalvos.slice(0, 4)) adicionaLinha(s, 'Vocês pensaram');
    for (const s of sugestoesSalvas.slice(0, 4)) adicionaLinha(s, 'Sugestão');
  }

  const linhasVisiveis = linhasTabela.slice(0, 6);
  const nomesVisiveis = new Set(linhasVisiveis.map(linha => chaveNomeNaJanela(linha.nome)));
  const listaParcial = mostrarMetricasComparativas
    && candidatosJanela.some(candidato => !nomesVisiveis.has(chaveNomeNaJanela(candidato.nome)));
  const resumoFinalistas = mostrarMetricasComparativas && !listaParcial
    && linhasVisiveis.length === candidatosJanela.length && linhasVisiveis.every(linha => linha.metricas)
    ? resumoComparacaoJanela(linhasVisiveis.flatMap(({ nome, metricas, ressalvaEstilo }) =>
      metricas ? [{ nome, ...metricas, explicacao: ressalvaEstilo }] : []))
    : null;

  const pageStyle = {
    backgroundColor: paleta.fundo,
    paddingTop: 44,
    paddingBottom: 62,
    paddingHorizontal: 46,
    fontFamily: BODY_FONT,
    color: CORPO_BEBE,
  };

  const tagParte = (txt: string) => (
    <View style={{ flexDirection: 'row', marginBottom: 10 }}>
      <View style={{ backgroundColor: paleta.texto, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4 }}>
        <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 8, letterSpacing: 1.3, textTransform: 'uppercase', color: '#FFFFFF' }}>
          {txt}
        </Text>
      </View>
    </View>
  );

  // DEV-359: um card para cada ponta da estrela. A convivência em família fica separada.
  const impressaoCopy = IMPRESSAO_BEBE[chaveSimplesBebe(av.impressao)] ?? IMPRESSAO_BEBE[1]!;
  const g = (t: string) => adaptGeneroTextoBebe(t, sexo);
  const cardsEntender = [
    {
      num: av.destino,
      titulo: 'O caminho',
      base: isDataPrevista ? 'Destino · cenário da data prevista' : 'Destino · vem da data de nascimento',
      blocos: [
        { rotulo: destinoCopy.titulo, texto: `${g(destinoCopy.resumo)} ${g(numeroNaInfancia(av.destino).infancia)}`, dica: '' },
        { rotulo: 'Não muda com o nome', texto: `É o caminho da data. O nome é lido junto com ele. ${g(numeroNaInfancia(av.destino).familia)}`, dica: '' },
      ],
    },
    {
      num: av.expressao,
      titulo: `Como ${pr.elaEle} se expressa`,
      base: 'Expressão · todas as letras do nome',
      blocos: [
        { rotulo: 'No jeito de ser', texto: `${g(expressaoCopy.comoExpressa)} ${g(numeroNaInfancia(av.expressao).infancia)}`, dica: g(expressaoCopy.dicaExpressao) },
        { rotulo: 'Para aprender e brincar', texto: g(expressaoCopy.comoAprende), dica: g(expressaoCopy.dicaAprende) },
      ],
    },
    {
      num: av.motivacao,
      titulo: 'O que move por dentro',
      base: 'Motivação · vogais do nome',
      blocos: [
        { rotulo: 'O que busca', texto: `${g(motivacaoCopy.movePorDentro)} ${g(numeroNaInfancia(av.motivacao).infancia)}`, dica: g(motivacaoCopy.dicaMove) },
        { rotulo: 'Como acolher', texto: g(motivacaoCopy.comoAcolher), dica: g(motivacaoCopy.dicaAcolher) },
      ],
    },
    {
      num: av.missao,
      titulo: 'Talentos para incentivar',
      base: isDataPrevista ? 'Missão · cenário da data prevista' : 'Missão · Destino somado à Expressão',
      blocos: [
        { rotulo: 'Os talentos', texto: `${g(missaoCopy.talentos)} ${g(numeroNaInfancia(av.missao).infancia)}`, dica: g(missaoCopy.dicaTalentos) },
        { rotulo: 'Como estimular', texto: g(numeroNaInfancia(av.missao).familia), dica: '' },
      ],
    },
    {
      num: av.impressao,
      titulo: 'A primeira impressão',
      base: 'Impressão · consoantes do nome',
      blocos: [
        { rotulo: 'À primeira vista', texto: `${g(impressaoCopy.texto)} ${g(numeroNaInfancia(av.impressao).infancia)}`, dica: g(impressaoCopy.dica) },
        { rotulo: 'Para a família', texto: g(numeroNaInfancia(av.impressao).familia), dica: '' },
      ],
    },
  ];
  const expressoesDosPais = [
    mae ? { quem: primeiroNome(mae), n: calcularExpressao(mae) } : null,
    pai ? { quem: primeiroNome(pai), n: calcularExpressao(pai) } : null,
  ].filter((x): x is { quem: string; n: number } => x !== null);

  const arcanoLeitura = ARCANO_BEBE[trianguloVida.arcanoRegente ?? 0] ?? null;
  const arquetipoDoBebe = arquetipoBebe(av.expressao);

  const holistico = [
    {
      titulo: 'Acolher o nome',
      texto: `Digam o nome ${primeiro} com carinho nos primeiros dias e contem para ${pr.elaEle} por que o escolheram.`,
    },
    {
      titulo: 'Ambiente da casa',
      texto: `Um cantinho calmo, luz suave e objetos simples que ${pr.elaEle} possa explorar com tranquilidade.`,
    },
    {
      titulo: 'Palavras da família',
      texto: 'Escolham três palavras para guiar a casa: por exemplo, carinho, alegria e coragem.',
    },
    {
      titulo: 'Um ritual seu',
      texto: 'Uma canção, uma frase antes de dormir ou um gesto simples só de vocês.',
    },
  ];

  const pillDataCapa = isDataPrevista
    ? `Data prevista: ${dataDisplay} · cenário central da janela`
    : dataMarcada
      ? `Data marcada para o nascimento: ${dataDisplay}`
      : `Data de nascimento: ${dataDisplay}`;

  const cores = coresDoNome(av.expressao);
  const sintoniaDoNome = avaliarCompatibilidade(av.expressao, av.destino);
  // Parte "Harmonização do nome": só existe no bebê registrado com uma forma escolhida.
  const sugestaoComNotaMaior = !registrado && sequenciasVida.length === 0 && sugestoesSalvas.some((item) =>
    linhasTabela.some((linha) => linha.nome === item.nome && linha.nota > av.score),
  );

  const avHarmonizado = harmonizado ? avaliarCandidatoLivre(nomeSelecionado, dataRaw) : null;
  const radarBebe = montarSerieRadarPDF(nomeSelecionado, dataRaw, (avHarmonizado ?? av).score);
  const radarRegistrado = radarBebe && harmonizado && !manualRegistrado
    && chaveNomeNaJanela(nomeSelecionado) !== chaveNomeNaJanela(nomeRegistrado)
    ? montarSerieRadarPDF(nomeRegistrado, dataRaw, av.score)
    : null;
  const trianguloHarmonizado = harmonizado ? calcularTrianguloVida(nomeSelecionado) : null;
  const letrasHarmonizado = harmonizado
    ? nomeSelecionado.replace(/\s+/g, '').replace(/[^a-zA-ZÀ-ÖØ-öø-ÿ]/g, '').toUpperCase().split('')
    : [];

  const triangulosDoNomeEscolhido = calcularTodosTriangulos(nomeEscolhido, dataRaw);
  const vidaRegistradaNoAnexoComOutroTriangulo = harmonizado
    && agruparTriangulosComplementares(triangulosDoNomeEscolhido, dataRaw).some((grupo) => grupo.coincideVida);

  const trianguloDoNomeEscolhido = (
    <View style={{ backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, alignItems: 'center', marginBottom: 10 }} wrap={false}>
      <PDFSectionAnchor
        id={harmonizado ? 'pdf-bebe-triangulo-registrado' : 'pdf-bebe-triangulo'}
        bookmark={{ title: harmonizado ? 'Triângulo da Vida do nome registrado' : 'Triângulo da Vida do nome', fit: true }}
      />
      <Text style={{ alignSelf: 'flex-start', fontFamily: BODY_FONT_BOLD, fontSize: 10, letterSpacing: 0.9, textTransform: 'uppercase', color: paleta.texto, marginBottom: 6 }}>
        Triângulo da Vida de {primeiro}
      </Text>
      <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, color: sequenciasVida.length > 0 ? '#92400E' : '#047857', marginTop: 6 }}>
        {sequenciasVida.length === 0
          ? 'Sem sequência repetida no Triângulo da Vida'
          : `Sequência ${sequenciasVida.join(', ')} no Triângulo da Vida`}
      </Text>
      <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.45, color: CORPO_BEBE, textAlign: 'center', marginTop: 5, maxWidth: 440 }}>
        Cada letra vira um número e os pares são somados linha a linha. O número que sobra na ponta é o arcano que rege o nome.
      </Text>
      {trianguloVida.linhas.length > 0 && (
        <TrianguloPiramideInline data={trianguloVida} label="" cellSize={cellTri} letras={letrasNome} />
      )}
    </View>
  );

  const arquetipoDoNomeEscolhido = (
    <View style={{ backgroundColor: paleta.suave, borderRadius: 16, padding: 14 }} wrap={false}>
          <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, letterSpacing: 0.9, textTransform: 'uppercase', color: paleta.texto, marginBottom: 3 }}>
            Arquétipo de {primeiro} · vem da Expressão {av.expressao}
          </Text>
          <Text style={{ fontFamily: TITLE_FONT, fontSize: 16, color: TINTA_BEBE, marginBottom: 2 }}>{arquetipoDoBebe.nome}</Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10.5, color: paleta.texto, marginBottom: 6 }}>{arquetipoDoBebe.imagem}</Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE, marginBottom: 8 }}>
            {adaptGeneroTextoBebe(arquetipoDoBebe.temperamento, sexo)}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
            <View style={{ flex: 1, backgroundColor: '#FFFFFF', borderRadius: 12, padding: 10 }}>
              <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, color: TINTA_BEBE, marginBottom: 3 }}>Quando floresce</Text>
              {arquetipoDoBebe.floresce.map((x) => (
                <Text key={x} style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.45, color: CORPO_BEBE }}>• {x}</Text>
              ))}
            </View>
            <View style={{ flex: 1, backgroundColor: '#FFFFFF', borderRadius: 12, padding: 10 }}>
              <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, color: TINTA_BEBE, marginBottom: 3 }}>Pede um olhar carinhoso</Text>
              {arquetipoDoBebe.carinho.map((x) => (
                <Text key={x} style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.45, color: CORPO_BEBE }}>• {x}</Text>
              ))}
            </View>
          </View>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE, marginBottom: 3 }}>
            Para brincar: {arquetipoDoBebe.brincar}
          </Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE }}>
            Como apoiar: {adaptGeneroTextoBebe(arquetipoDoBebe.comoApoiar, sexo)}
          </Text>
        </View>
  );

  const arcanoDoNomeEscolhido = arcanoRegente && arcanoLeitura && (
    <View style={{ backgroundColor: paleta.suave2, borderRadius: 16, padding: 14, marginBottom: 10 }} wrap={false}>
      <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, letterSpacing: 0.9, textTransform: 'uppercase', color: paleta.texto, marginBottom: 3 }}>
        Arcano regente · a ponta do triângulo
      </Text>
      <Text style={{ fontFamily: TITLE_FONT, fontSize: 15, color: TINTA_BEBE, marginBottom: 5 }}>
        {trianguloVida.arcanoRegente} · {arcanoRegente.nome}
      </Text>
      {[
        { titulo: `No campo das emoções · ${arcanoLeitura.tema}`, texto: textoArcanoBebe(arcanoLeitura.ladoEmocional, primeiro) },
        { titulo: 'O que observar com carinho', texto: arcanoLeitura.observar },
        { titulo: 'Como acolher', texto: arcanoLeitura.comoAcolher },
      ].map((item) => (
        <View key={item.titulo} style={{ marginBottom: 6 }}>
          <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, color: TINTA_BEBE, marginBottom: 2 }}>{item.titulo}</Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE }}>
            {adaptGeneroTextoBebe(item.texto, sexo)}
          </Text>
        </View>
      ))}
    </View>
  );

  return (
    <Document title={`Nome Magnético — ${nomeEscolhido}`} author="Nome Magnético">
      {/* PÁGINA 1 · CAPA PASTEL */}
      <Page
        size="A4"
        style={{
          backgroundColor: paleta.fundo,
          paddingTop: 52,
          paddingBottom: 44,
          paddingHorizontal: 46,
          justifyContent: 'space-between',
          fontFamily: BODY_FONT,
        }}
      >
        <View fixed style={{ position: 'absolute', top: -70, right: -80 }}>
          <Svg width={280} height={280} viewBox="0 0 280 280">
            <Circle cx={140} cy={140} r={140} fill={paleta.suave} />
          </Svg>
        </View>
        <View fixed style={{ position: 'absolute', bottom: -60, left: -70 }}>
          <Svg width={230} height={230} viewBox="0 0 230 230">
            <Circle cx={115} cy={115} r={115} fill={paleta.suave2} />
          </Svg>
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontFamily: TITLE_FONT, fontSize: 12, letterSpacing: 2, color: paleta.texto }}>
            NOME MAGNÉTICO
          </Text>
          <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 8.5, letterSpacing: 1.3, textTransform: 'uppercase', color: paleta.apagado }}>
            Manual para os pais
          </Text>
        </View>

        <View style={{ alignItems: 'center', paddingHorizontal: 16 }}>
          <Svg width={118} height={118} viewBox="0 0 150 150" style={{ marginBottom: 18 }}>
            <Circle cx={75} cy={75} r={66} fill="#FFFFFF" fillOpacity={0.78} />
            <Path
              d="M75 108 C 40 84, 36 56, 56 48 C 66 44, 72 50, 75 56 C 78 50, 84 44, 94 48 C 114 56, 110 84, 75 108 Z"
              fill={paleta.acento}
              fillOpacity={0.88}
            />
            <Circle cx={112} cy={40} r={5} fill={paleta.acento} fillOpacity={0.55} />
            <Circle cx={36} cy={104} r={4} fill={paleta.acento} fillOpacity={0.45} />
          </Svg>

          <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, letterSpacing: 2.2, textTransform: 'uppercase', color: paleta.texto, marginBottom: 10 }}>
            O nome de
          </Text>
          <Text
            style={{
              fontFamily: TITLE_FONT,
              fontSize: nomeEscolhido.length > 22 ? 28 : 35,
              letterSpacing: 1.4,
              color: TINTA_BEBE,
              textAlign: 'center',
              lineHeight: 1.15,
              marginBottom: 14,
            }}
          >
            {nomeEscolhido}
          </Text>
          <Text
            style={{
              fontFamily: BODY_FONT,
              fontSize: 12.5,
              color: '#6B5A55',
              textAlign: 'center',
              lineHeight: 1.55,
              maxWidth: 380,
              marginBottom: 18,
            }}
          >
            Um manual de amor para receber você, {paisTexto.capaFeitoPor}.
          </Text>

          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 24, paddingHorizontal: 16, paddingVertical: 7 }}>
            <Text style={{ fontFamily: BODY_FONT, fontSize: 9.5, color: paleta.texto }}>
              {pillDataCapa}
            </Text>
          </View>
          {harmonizado && (
            <Text style={{ fontFamily: BODY_FONT, fontSize: 10.5, color: '#6B5A55', textAlign: 'center', marginTop: 10 }}>
              {manualRegistrado ? 'Com o teste de' : 'Com a harmonização'} {nomeSelecionado}
            </Text>
          )}
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 18 }}>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 8.5, color: '#7A6A65', lineHeight: 1.5, maxWidth: 340 }}>
            Ferramenta de autoconhecimento baseada na Numerologia Cabalística. Fala de tendências e qualidades, nunca de destino fechado.
          </Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 8.5, color: '#7A6A65' }}>
            nomemagnetico.com.br
          </Text>
        </View>
      </Page>

      {/* SUMÁRIO (DEV-359) · mesmo two-pass do Nome Social, no visual pastel do manual */}
      {!pdfRender?.omitTableOfContents && (
        <Page size="A4" style={pageStyle}>
          <PDFSectionAnchor id="pdf-sumario" bookmark={{ title: 'Sumário', fit: true }} />
          <CabecalhoPastel paleta={paleta} subtitulo={`${primeiro} · Sumário`} />
          <Text style={{ fontFamily: TITLE_FONT, fontSize: 22, letterSpacing: 0.8, color: paleta.texto, marginBottom: 6 }}>
            Sumário
          </Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE, marginBottom: 14 }}>
            Toque em cada item para ir direto à página.
          </Text>
          <View style={{ gap: 4 }}>
            {buildBebeChatTocEntries({ dataPrevista: isDataPrevista, jaNasceu, harmonizado, manual: manualRegistrado, familia: mostrarFamilia, radar: Boolean(radarBebe) }).map((e) => {
              const nivel = e.level ?? 0;
              const pagina = pdfRender?.tocPageNumbers?.[e.id];
              const titulo = e.id === 'pdf-bebe-parte3' ? `Parte 3 · Entender ${primeiro}` : e.title;
              return (
                <View
                  key={e.id}
                  wrap={false}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: nivel === 0 ? '#FFFFFF' : 'transparent',
                    borderRadius: 12,
                    paddingVertical: nivel === 0 ? 9 : 5,
                    paddingHorizontal: 12,
                    marginTop: nivel === 0 ? 6 : 0,
                  }}
                >
                  <Link src={`#${e.id}`} style={{ textDecoration: 'none', flex: 1, paddingLeft: nivel * 14 }}>
                    <Text
                      style={{
                        fontFamily: nivel === 0 ? BODY_FONT_BOLD : BODY_FONT,
                        fontSize: nivel === 0 ? 11.5 : 10.5,
                        color: nivel === 0 ? paleta.texto : CORPO_BEBE,
                      }}
                    >
                      {titulo}
                    </Text>
                  </Link>
                  {pagina != null && (
                    <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10.5, color: paleta.apagado, marginLeft: 8 }}>{pagina}</Text>
                  )}
                </View>
              );
            })}
          </View>
          <RodapePastel paleta={paleta} />
        </Page>
      )}

      {/* PÁGINA 2 · CARTA AOS PAIS */}
      <Page size="A4" style={pageStyle}>
        <PDFSectionAnchor id="pdf-bebe-carta" bookmark={{ title: 'Carta aos pais', fit: true }} />
        <CabecalhoPastel paleta={paleta} subtitulo={`${primeiro} · Carta aos pais`} />

        <Text style={{ fontFamily: TITLE_FONT, fontSize: 22, letterSpacing: 0.8, color: paleta.texto, marginBottom: 12 }}>
          {paisTexto.cartaTitulo}
        </Text>

        <View style={{ backgroundColor: '#FFFFFF', borderRadius: 18, padding: 18, gap: 9, marginBottom: 16 }}>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.6, color: CORPO_BEBE }}>
            {registrado ? 'O nome' : 'Escolher um nome'} é um dos primeiros gestos de cuidado com {pr.umFilho}. É o som que {pr.elaEle} vai ouvir milhares de vezes, dito com carinho por quem ama.
          </Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.6, color: CORPO_BEBE }}>
            Este manual reúne o que a Numerologia Cabalística mostra sobre o nome {nomeEscolhido}: as qualidades que convida a florescer, como {pr.elaEle} tende a se expressar e o que pode ajudar vocês no dia a dia.
            {harmonizado ? ` Ele compara o registro com o ${nomeAlternativo}, ${nomeSelecionado}, sem mudar o registro.` : ''}
          </Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.6, color: CORPO_BEBE }}>
            Nada aqui é destino fechado. São pistas para observar, acolher e conversar. Quem {primeiro} vai ser, mostra para vocês aos poucos.
          </Text>
          <Text style={{ fontFamily: TITLE_FONT, fontSize: 12, color: paleta.texto, marginTop: 2 }}>
            Com carinho, Nome Magnético
          </Text>
        </View>

        <Text style={{ fontFamily: TITLE_FONT, fontSize: 14, color: TINTA_BEBE, marginBottom: 8 }}>
          Como usar este manual
        </Text>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          {[
            { t: tituloParte1.replace('Parte 1 · ', '1 · '), d: 'O que a data revela, em linguagem simples.' },
            {
              t: '2 · O nome',
              d: registrado
                ? 'A leitura do nome registrado e o que liga o nome à família.'
                : 'O escolhido, a comparação com outros nomes e o que liga o nome à família.',
            },
            { t: `3 · Entender ${primeiro}`, d: `Como ${pr.elaEle} tende a se expressar, aprender e ser acolhid${sexo === 'menino' ? 'o' : 'a'}.` },
            { t: '4 · Crescer juntos', d: 'Qualidades para estimular, as cores do bebê e páginas para guardar.' },
          ].map((g) => (
            <View key={g.t} style={{ width: '48.5%', backgroundColor: paleta.suave, borderRadius: 16, padding: 12 }}>
              <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 8.5, letterSpacing: 0.9, textTransform: 'uppercase', color: paleta.texto, marginBottom: 3 }}>
                {g.t}
              </Text>
              <Text style={{ fontFamily: BODY_FONT, fontSize: 9, lineHeight: 1.5, color: CORPO_BEBE }}>
                {g.d}
              </Text>
            </View>
          ))}
        </View>

        <View style={{ backgroundColor: '#FFFFFF', borderRadius: 16, padding: 13 }}>
          <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 9.5, color: TINTA_BEBE, marginBottom: 3 }}>
            Sobre o registro
          </Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 8.8, lineHeight: 1.5, color: CORPO_BEBE }}>
            {registrado && !harmonizado
              ? 'O registro não precisa mudar. Este manual mantém a grafia oficial. Se quiserem, um apelido usado com carinho pode fazer parte do dia a dia, sem substituir o nome em documentos.'
              : textoRegistro}
          </Text>
        </View>

        <RodapePastel paleta={paleta} />
      </Page>

      {/* PÁGINA 3 · PARTE 1 · QUEM ESTÁ CHEGANDO */}
      <Page size="A4" style={pageStyle}>
        <CabecalhoPastel paleta={paleta} subtitulo={`${primeiro} · Parte 1`} />

        <PDFSectionAnchor id="pdf-bebe-parte1" bookmark={{ title: tituloParte1, fit: true }} />
        {tagParte(tituloParte1)}
        <Text style={{ fontFamily: TITLE_FONT, fontSize: 22, letterSpacing: 0.8, color: paleta.texto, marginBottom: 6 }}>
          O caminho de {primeiro}
        </Text>
        <Text style={{ fontFamily: BODY_FONT, fontSize: 9.8, lineHeight: 1.55, color: CORPO_BEBE, marginBottom: 14 }}>
          {isDataPrevista
            ? 'O Destino e a Missão deste cenário usam a data prevista. Para comparar a robustez do nome, consulte os dias favoráveis na janela; a data real pode mudar a leitura.'
            : `O Destino vem da data de nascimento e não muda com o nome. Ele mostra o tipo de caminho que ${primeiro} tende a trilhar. ${registrado ? 'O nome registrado' : 'O nome escolhido'} é lido junto com esse caminho.`}
        </Text>

        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
          <View style={{ flex: 1, backgroundColor: '#FFFFFF', borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: paleta.suave, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: TITLE_FONT, fontSize: 24, color: paleta.texto }}>{destChave}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 8.5, letterSpacing: 1, textTransform: 'uppercase', color: paleta.texto, marginBottom: 2 }}>
                Destino {destChave}{isDataPrevista ? ' · data prevista' : ''}
              </Text>
              <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10.5, color: TINTA_BEBE, marginBottom: 3 }}>
                {destinoCopy.titulo}
              </Text>
              <Text style={{ fontFamily: BODY_FONT, fontSize: 9, lineHeight: 1.45, color: CORPO_BEBE }}>
                {destinoCopy.resumo}
              </Text>
            </View>
          </View>

          {isDataPrevista && (
            <View style={{ width: 165, backgroundColor: '#D1FAE5', borderRadius: 18, padding: 14, justifyContent: 'center' }}>
              <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 8, letterSpacing: 0.9, textTransform: 'uppercase', color: '#047857', marginBottom: 3 }}>
                Dias possíveis do parto
              </Text>
              <Text style={{ fontFamily: TITLE_FONT, fontSize: 20, color: '#047857', marginBottom: 2 }}>
                {diasBonsContados} de {diasTotaisContados}
              </Text>
              <Text style={{ fontFamily: BODY_FONT, fontSize: 8.5, color: '#047857' }}>
                dias em que o nome fica bom
              </Text>
            </View>
          )}
        </View>

        <View wrap={false}>
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 18, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', marginBottom: 10 }} wrap={false}>
            <PDFSectionAnchor id="pdf-bebe-estrela" bookmark={{ title: 'A estrela do nome', fit: true }} />
            <Text style={{ alignSelf: 'flex-start', fontFamily: BODY_FONT_BOLD, fontSize: 9.5, letterSpacing: 1, textTransform: 'uppercase', color: paleta.texto, marginBottom: 4 }}>
              A estrela do nome
            </Text>
            <EstrelaBebe
              score={av.score}
              destino={av.destino}
              expressao={av.expressao}
              motivacao={av.motivacao}
              missao={av.missao}
              impressao={av.impressao}
              corRotulo={TINTA_BEBE}
            />
            <View style={{ backgroundColor: faixaEscolhido.fundo, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5, marginTop: 12 }}>
              <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10.5, color: faixaEscolhido.texto }}>
                Nota {av.score} · {faixaEscolhido.rotulo} ·{' '}
                {sequenciasVida.length ? `Vida: ${sequenciasVida.join(', ')}` : 'sem bloqueio no Triângulo da Vida'}
              </Text>
            </View>
            {janelaDatas && (
              <Text style={{ fontFamily: BODY_FONT, fontSize: 9, lineHeight: 1.35, color: CORPO_BEBE, textAlign: 'center', marginTop: 6 }}>
                {avisoEstimativaDataPrevista(janelaDatas.centro)}
              </Text>
            )}
          </View>
          <View style={{ marginBottom: 10 }}>
            <PDFEstrelaLegenda
              colunas={2}
              cor={paleta.texto}
              fundoNumero={paleta.suave}
              tinta={TINTA_BEBE}
              corpo={CORPO_BEBE}
              pontas={[
                { rotulo: 'Destino', numero: av.destino, texto: isDataPrevista ? 'Cenário da data prevista' : 'O caminho, vem da data' },
                { rotulo: 'Expressão', numero: av.expressao, texto: 'O jeito de ser' },
                { rotulo: 'Motivação', numero: av.motivacao, texto: 'O que move por dentro' },
                { rotulo: 'Missão', numero: av.missao, texto: isDataPrevista ? 'Cenário da data prevista' : 'Os talentos' },
                { rotulo: 'Impressão', numero: av.impressao, texto: 'A primeira impressão' },
              ]}
            />
          </View>
        </View>

        {expressoesQueCombinam.length > 0 && (
          <View style={{ backgroundColor: paleta.suave2, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14 }} wrap={false}>
            <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 9.5, letterSpacing: 0.9, textTransform: 'uppercase', color: paleta.texto, marginBottom: 5 }}>
              Expressões que combinam com o Destino {av.destino}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
              {expressoesQueCombinam.map((n) => {
                const doNome = chaveNumeroBebe(n) === chaveNumeroBebe(av.expressao);
                return (
                  <View
                    key={n}
                    style={{
                      minWidth: 30,
                      height: 30,
                      borderRadius: 15,
                      paddingHorizontal: 6,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: doNome ? paleta.texto : '#FFFFFF',
                    }}
                  >
                    <Text style={{ fontFamily: TITLE_FONT, fontSize: 13, color: doNome ? '#FFFFFF' : paleta.texto }}>{n}</Text>
                  </View>
                );
              })}
            </View>
            <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE }}>
              {expressoesQueCombinam.some((n) => chaveNumeroBebe(n) === chaveNumeroBebe(av.expressao))
                ? `A Expressão ${av.expressao} de ${primeiro} (em destaque) está entre os números que ficam em ressonância com esse caminho.`
                : sintoniaDoNome === 'desfavoravel'
                  ? `A Expressão de ${primeiro} é ${av.expressao}: com esse Destino, é uma combinação de Tensão Vibracional, um ritmo diferente para observar com calma.`
                  : `A Expressão de ${primeiro} é ${av.expressao}: não está nessa lista, mas o nome segue sem tensão com o Destino.`}
            </Text>
          </View>
        )}

        <RodapePastel paleta={paleta} />
      </Page>

      {radarBebe && <Page size="A4" style={pageStyle}>
        <CabecalhoPastel paleta={paleta} subtitulo={`${primeiro} · Mapa Vibracional`} />
        <PDFSectionAnchor id="pdf-bebe-radar" bookmark={{ title: 'Mapa Vibracional', fit: true }} />
        <PDFMapaVibracionalProduto selecionada={radarBebe} referencia={radarRegistrado}
          produto="bebe" rotuloReferencia="Nome registrado" dataPrevista={isDataPrevista}
          rotuloSelecionada={radarRegistrado ? 'Nome harmonizado' : manualRegistrado ? 'Nome testado' : registrado ? 'Nome registrado' : 'Nome escolhido'} />
        <RodapePastel paleta={paleta} />
      </Page>}

      {/* PÁGINA 4 · PARTE 2 · O NOME */}
      <Page size="A4" style={pageStyle}>
        <CabecalhoPastel paleta={paleta} subtitulo={`${primeiro} · Parte 2`} />

        <PDFSectionAnchor id="pdf-bebe-parte2" bookmark={{ title: 'Parte 2 · O nome', fit: true }} />
        {tagParte('Parte 2 · O nome')}
        <Text style={{ fontFamily: TITLE_FONT, fontSize: 22, letterSpacing: 0.8, color: paleta.texto, marginBottom: 6 }}>
          {nomeEscolhido}
        </Text>
        <Text style={{ fontFamily: BODY_FONT, fontSize: 9.5, lineHeight: 1.5, color: CORPO_BEBE, marginBottom: 12 }}>
          {registrado
            ? 'A leitura do nome como ele está no registro. Se houver bloqueio, avisamos com transparência.'
            : linhasTabela.length > 1
              ? 'O nome escolhido, lado a lado com os outros nomes desta análise. Os nomes digitados aparecem como são: se houver bloqueio, avisamos com transparência.'
              : 'A leitura do nome escolhido. Se houver bloqueio, avisamos com transparência.'}
        </Text>

        {isDataPrevista && linhasTabela.some((linha) => linha.bloqueios.length > 0) && (
          <Text style={{ fontFamily: BODY_FONT, fontSize: 9, lineHeight: 1.4, color: '#78350F', marginBottom: 8 }}>
            Bloqueio é uma sequência no Triângulo da Vida e um ponto de atenção simbólico, não uma sentença.
            Só as sequências da Vida descontam pontos. O nome continua podendo ser usado; os outros triângulos ficam nos Anexos.
          </Text>
        )}

        <View style={{ marginBottom: 14, gap: 5 }}>
          {resumoFinalistas && <Text style={{ fontFamily: BODY_FONT, fontSize: 9, color: CORPO_BEBE, marginBottom: 3 }}>{resumoFinalistas}</Text>}
          {mostrarMetricasComparativas && (
            <Text style={{ fontFamily: BODY_FONT, fontSize: 9, color: CORPO_BEBE, marginBottom: 2 }}>
              A nota da data prevista é a do dia central. A média e a faixa cobrem toda a janela. Um dia sem bloqueio só é favorável quando também atinge a nota mínima e não tem Tensão Vibracional.
            </Text>
          )}
          <View style={{ flexDirection: 'row', paddingHorizontal: 12, marginBottom: 2 }}>
            <Text style={{ flex: 1, fontFamily: BODY_FONT_BOLD, fontSize: 7.5, letterSpacing: 0.9, textTransform: 'uppercase', color: paleta.apagado }}>Nome</Text>
            <Text style={{ width: 92, fontFamily: BODY_FONT_BOLD, fontSize: 7.5, letterSpacing: 0.9, textTransform: 'uppercase', color: paleta.apagado }}>Origem</Text>
            <Text style={{ width: 66, fontFamily: BODY_FONT_BOLD, fontSize: 8, color: paleta.apagado }}>{isDataPrevista ? 'Nota prevista' : 'Nota'}</Text>
            <Text style={{ width: 102, fontFamily: BODY_FONT_BOLD, fontSize: 8, color: paleta.apagado }}>
              {isDataPrevista ? 'Dias favoráveis' : 'Leitura'}
            </Text>
          </View>

          {listaParcial && (
            <Text style={{ fontFamily: BODY_FONT, fontSize: 9, color: CORPO_BEBE, marginBottom: 2 }}>
              O PDF mostra até seis nomes e começa pelo escolhido. A lista salva completa fica em Minhas análises.
            </Text>
          )}
          {linhasVisiveis.map((linha) => {
            const faixaL = faixaNotaPapel(linha.nota);
            const temBloqueio = linha.bloqueios.length > 0;
            return (
              <View
                key={linha.nome}
                wrap={false}
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: 14,
                  paddingVertical: 8,
                  paddingHorizontal: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 9.5, color: TINTA_BEBE }}>
                    {linha.nome}
                  </Text>
                  <Text style={{ fontFamily: BODY_FONT, fontSize: 8.5, color: temBloqueio ? COR_FIXA.bloqueioTexto : '#6B5A55', marginTop: 1 }}>
                    {temBloqueio ? `Bloqueio na Vida: ${linha.bloqueios.join(', ')}` : `${faixaL.rotulo} · sem bloqueio na Vida`}
                  </Text>
                  {linha.ressalvaEstilo && <Text style={{ fontFamily: BODY_FONT, fontSize: 8.5, color: CORPO_BEBE, marginTop: 2 }}>
                    {linha.ressalvaEstilo}
                  </Text>}
                  {linha.metricas && (
                    <Text style={{ fontFamily: BODY_FONT, fontSize: 8.5, color: CORPO_BEBE, marginTop: 2 }}>
                      Média {formatoNotaJanela.format(linha.metricas.media)} · faixa {linha.metricas.menor}–{linha.metricas.maior}
                    </Text>
                  )}
                </View>
                <Text style={{ width: 92, fontFamily: BODY_FONT, fontSize: 8.5, color: '#6B5A55' }}>
                  {linha.origem}
                </Text>
                <View style={{ width: 66, alignItems: 'flex-start' }}>
                  <View style={{ backgroundColor: faixaL.fundo, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2 }}>
                    <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 8.5, color: faixaL.texto }}>
                      {linha.nota}
                    </Text>
                  </View>
                </View>
                <Text style={{ width: 102, fontFamily: BODY_FONT, fontSize: 8.5, color: CORPO_BEBE }}>
                  {linha.diasTexto}{linha.metricas ? `\n${linha.metricas.livres} sem bloqueio` : ''}
                </Text>
              </View>
            );
          })}
        </View>

        {isDataPrevista ? (
          <View>
            <PDFSectionAnchor id="pdf-bebe-dias" bookmark={{ title: 'Os dias possíveis do parto', fit: true }} />
            <Text style={{ fontFamily: TITLE_FONT, fontSize: 13.5, color: TINTA_BEBE, marginBottom: 4 }}>
              Os dias possíveis do parto
            </Text>
            <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.35, color: CORPO_BEBE, marginBottom: 8 }}>
              A janela usa a data prevista de {janelaDatas?.centro} e os 14 dias de cada lado. Cada célula usa dia, mês e ano. Para este nome, um dia favorável exige nota {notaMinimaStrip} ou mais, sem bloqueio nem Tensão Vibracional. Sugestões do sistema exigem nota {NOTA_MINIMA_NOME_NOVO} ou mais e dias favoráveis em pelo menos metade da janela. {AVISO_JANELA} Depois do nascimento, recalculem com a data real.
            </Text>
            <PDFCalendarioDias dias={tiraDias} dataPrevista={janelaDatas!.centro} corTexto={TINTA_BEBE} />
          </View>
        ) : (
          <View style={{ backgroundColor: paleta.suave, borderRadius: 16, padding: 14 }}>
            <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 9.5, color: paleta.texto, marginBottom: 3 }}>
              {dataMarcada ? 'Leitura para a data marcada' : 'Leitura para a data de nascimento'} ({dataDisplay})
            </Text>
            <Text style={{ fontFamily: BODY_FONT, fontSize: 9, lineHeight: 1.5, color: CORPO_BEBE }}>
              {dataMarcada
                ? 'Os números deste manual foram calculados para o dia marcado. Se o nascimento acontecer em outro dia, refaçam a análise com a data real.'
                : 'Os números deste manual foram calculados para o dia em que o bebê nasceu.'}
            </Text>
          </View>
        )}

        {sugestaoComNotaMaior && (
          <Text style={{ fontFamily: BODY_FONT, fontSize: 9, lineHeight: 1.45, color: CORPO_BEBE, marginTop: 8 }}>
            A nota é uma das referências. O nome escolhido está sem bloqueio no Triângulo da Vida. A decisão é da família.
          </Text>
        )}
        {!isDataPrevista && (linhasTabela.some((linha) => linha.bloqueios.length > 0) || (registrado && av.temBloqueio)) && (
          <View style={{ backgroundColor: '#FEF3C7', borderRadius: 16, padding: 14, marginTop: 10 }} wrap={false}>
            <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10.5, color: '#92400E', marginBottom: 3 }}>
              O que significa o aviso de bloqueio
            </Text>
            <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: '#78350F' }}>
              As sequências do Triângulo da Vida são as únicas que descontam pontos na nota. Os Anexos mostram as leituras complementares do nome em análise.
              {registrado && av.temBloqueio && ' Bloqueio é uma sequência repetida encontrada no cálculo do nome. Na leitura simbólica, é um ponto de atenção, e não uma sentença sobre a criança.'}
              {registrado && av.temBloqueio && !harmonizado && ' Mudar um nome já registrado tem regras próprias: conversem com o cartório ou com um advogado de sua confiança.'}
              {harmonizado && ` A parte “${tituloComparacao}” compara o registro com o ${nomeAlternativo}.`}
              {(!registrado || sequenciasVida.length > 0) && ' Se quiserem usar um nome com bloqueio, vocês podem. O bloqueio é um ponto de atenção, sem proibir o uso. Quando disponíveis, as sugestões mostram variações sem bloqueio para comparar.'}
            </Text>
          </View>
        )}

        <RodapePastel paleta={paleta} />
      </Page>

      {/* PÁGINA · PARTE 2 · A FAMÍLIA E O NOME (DEV-359) */}
      {mostrarFamilia && <Page size="A4" style={pageStyle}>
        <CabecalhoPastel paleta={paleta} subtitulo={`${primeiro} · Parte 2`} />

        <PDFSectionAnchor id="pdf-bebe-familia" bookmark={{ title: 'A família e o nome', fit: true }} />
        {tagParte('Parte 2 · A família e o nome')}
        <Text style={{ fontFamily: TITLE_FONT, fontSize: 22, letterSpacing: 0.8, color: paleta.texto, marginBottom: 6 }}>
          O que liga {primeiro} a vocês
        </Text>
        {conexoesPais.length > 0 && <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE, marginBottom: 12 }}>
          O nome cruza com a história da família: números do nome de nascimento de vocês comparados com os de {primeiro} e com o Destino, {isDataPrevista ? 'no cenário da data prevista.' : 'que vem da data.'}
        </Text>}

        {conexoesPais.length > 0 && (
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
            {conexoesPais.map((c) => (
              <View key={c.papel} style={{ flex: 1, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14 }} wrap={false}>
                <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 9, letterSpacing: 0.9, textTransform: 'uppercase', color: paleta.texto, marginBottom: 2 }}>
                  {c.papel}
                </Text>
                <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 11, color: TINTA_BEBE, marginBottom: 2 }}>{c.nome}</Text>
                <Text style={{ fontFamily: BODY_FONT, fontSize: 10, color: paleta.apagado, marginBottom: 6 }}>
                  Expressão {c.exp} · Motivação {c.mot} · Impressão {c.imp}
                </Text>
                {c.linhas.map((l, idx) => (
                  <Text key={idx} style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE, marginBottom: 3 }}>
                    • {l}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        )}

        {seqOmitidos.length > 0 && (
          <View style={{ backgroundColor: '#FEF3C7', borderRadius: 16, padding: 14, marginBottom: 12 }} wrap={false}>
            <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10.5, color: '#92400E', marginBottom: 3 }}>
              Sobre os sobrenomes
            </Text>
            <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: '#78350F' }}>
              {textoSobrenomeComSequencia(seqOmitidos)}, e nenhum primeiro nome desfaz isso. Por esse motivo esta sugestão não leva {omitidosEscolhido.join(' e ')}. A escolha dos sobrenomes no registro é da família: confirmem as regras no cartório.
            </Text>
          </View>
        )}

        <RodapePastel paleta={paleta} />
      </Page>}

      {/* PÁGINA · PARTE 2 · TRIÂNGULO E TEMPERAMENTO (DEV-359) */}
      <Page size="A4" style={pageStyle}>
        <CabecalhoPastel paleta={paleta} subtitulo={`${primeiro} · Parte 2`} />

        {tagParte('Parte 2 · O Triângulo e o lado emocional')}
        {!harmonizado && trianguloDoNomeEscolhido}

        <View break={!harmonizado} style={{ marginBottom: 10 }}>
          <PDFSectionAnchor id="pdf-bebe-temperamento" bookmark={{ title: 'Arcano e arquétipo', fit: true }} />
          <Text style={{ fontFamily: TITLE_FONT, fontSize: 22, letterSpacing: 0.8, color: paleta.texto, marginBottom: 6 }}>
            O lado emocional de {primeiro}
          </Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE }}>
            Duas leituras simbólicas do mesmo nome: o arcano, que vem da ponta do Triângulo da Vida e fala do campo das emoções, e o arquétipo, que vem do número de Expressão e fala do jeito de ser.
          </Text>
        </View>

        {!harmonizado && arcanoDoNomeEscolhido}
        {arquetipoDoNomeEscolhido}

        {arcanoRegente && arcanoLeitura && (
          <View break style={{ marginBottom: 12 }}>
            <PDFSectionAnchor id="pdf-bebe-arcano-numeros" bookmark={{ title: 'O arcano e os números', fit: true }} />
            <Text style={{ fontFamily: TITLE_FONT, fontSize: 22, letterSpacing: 0.8, color: paleta.texto, marginBottom: 6 }}>
              O arcano e os números de {primeiro}
            </Text>
            <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE, marginBottom: 10 }}>
              O arcano {trianguloVida.arcanoRegente}, {arcanoRegente.nome}, é lido aqui junto dos números{isDataPrevista ? ' do cenário da data prevista' : ' do bebê, de dentro para fora'}. Quando um número é o mesmo do arcano, o quadro aparece colorido. A Parte 3 traz as leituras de cada número e dicas para a família.
            </Text>
            {conexoesArcanoNumeros({
              primeiroNome: primeiro,
              arcano: trianguloVida.arcanoRegente ?? 0,
              destino: av.destino,
              expressao: av.expressao,
              motivacao: av.motivacao,
              missao: av.missao,
              impressao: av.impressao,
            }).map((c) => (
              <View
                key={c.chave}
                wrap={false}
                style={{ backgroundColor: c.repete ? paleta.suave2 : '#FFFFFF', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 6 }}
              >
                <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10.5, color: TINTA_BEBE, marginBottom: 2 }}>{c.titulo}</Text>
                <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.45, color: CORPO_BEBE }}>
                  {adaptGeneroTextoBebe(c.texto, sexo)}
                </Text>
              </View>
            ))}
          </View>
        )}


        <RodapePastel paleta={paleta} notaRodape="Tendências, nunca rótulos." />
      </Page>

      {/* PÁGINA 5 · PARTE 3 · ENTENDER [NOME] */}
      <Page size="A4" style={pageStyle}>
        <PDFSectionAnchor id="pdf-bebe-parte3" bookmark={{ title: 'Parte 3 · Entender o bebê', fit: true }} />
        <CabecalhoPastel paleta={paleta} subtitulo={`${primeiro} · Parte 3`} />

        {tagParte(`Parte 3 · Entender ${primeiro}`)}
        <Text style={{ fontFamily: TITLE_FONT, fontSize: 22, letterSpacing: 0.8, color: paleta.texto, marginBottom: 5 }}>
          Os cinco números da estrela
        </Text>
        <Text style={{ fontFamily: BODY_FONT, fontSize: 9.5, lineHeight: 1.5, color: CORPO_BEBE, marginBottom: 12 }}>
          Tendências que o nome convida a florescer. Observem, acolham e deixem {primeiro} mostrar quem é. Cada criança é única.
        </Text>

        <View style={{ gap: 8 }}>
          {cardsEntender.map((card) => (
            <View
              key={card.titulo}
              wrap={false}
              style={{ width: '100%', flexDirection: 'row', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12 }}
            >
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: paleta.suave, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: TITLE_FONT, fontSize: 17, color: paleta.texto }}>{card.num}</Text>
              </View>
              <View style={{ flex: 1, gap: 5 }}>
                <View>
                  <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10.5, letterSpacing: 0.6, textTransform: 'uppercase', color: paleta.texto }}>
                    {card.titulo}
                  </Text>
                  <Text style={{ fontFamily: BODY_FONT, fontSize: 9, color: paleta.apagado }}>{card.base}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  {card.blocos.map((bloco, idx) => (
                    <View key={idx} style={{ flex: 1, gap: 4 }}>
                      {bloco.rotulo ? (
                        <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, color: TINTA_BEBE }}>{bloco.rotulo}</Text>
                      ) : null}
                      <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.45, color: CORPO_BEBE }}>{bloco.texto}</Text>
                      {bloco.dica ? (
                        <View style={{ backgroundColor: paleta.suave, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5 }}>
                          <Text style={{ fontFamily: BODY_FONT, fontSize: 9.5, lineHeight: 1.4, color: CORPO_BEBE }}>{bloco.dica}</Text>
                        </View>
                      ) : null}
                    </View>
                  ))}
                </View>
              </View>
            </View>
          ))}
        </View>

        {/* Convivência: fora dos cinco números, com cor e explicação próprias. */}
        <View
          wrap={false}
          style={{ marginTop: 14, backgroundColor: '#F1EEF9', borderRadius: 16, borderWidth: 1.5, borderColor: '#8F7CC0', padding: 14 }}
        >
          <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, letterSpacing: 0.9, textTransform: 'uppercase', color: '#5B4A92', marginBottom: 2 }}>
            Convivência em família · à parte da estrela
          </Text>
          <Text style={{ fontFamily: TITLE_FONT, fontSize: 15, color: TINTA_BEBE, marginBottom: 6 }}>Vocês e {primeiro}</Text>
          {expressoesDosPais.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 7 }}>
              {[...expressoesDosPais, { quem: primeiro, n: av.expressao }].map((x, i) => (
                <View key={`${x.quem}-${i}`} style={{ backgroundColor: '#FFFFFF', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, color: '#5B4A92' }}>
                    {x.quem} · Expressão {x.n}
                  </Text>
                </View>
              ))}
            </View>
          )}
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE, marginBottom: 4 }}>
            {g(convivencia.texto)}
          </Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE, marginBottom: 6 }}>
            {g(convivencia.dica)}
          </Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 9, lineHeight: 1.45, color: paleta.apagado }}>
            Este quadro fica à parte dos cinco números da estrela: ele olha para o jeito de se expressar de vocês e de {primeiro}.
          </Text>
        </View>

        <RodapePastel paleta={paleta} notaRodape="Tendências, nunca rótulos." />
      </Page>

      {/* HARMONIZAÇÃO DO NOME (DEV-359) · só no bebê registrado com uma forma escolhida */}
      {avHarmonizado && (
        <Page size="A4" style={pageStyle}>
          <CabecalhoPastel paleta={paleta} subtitulo={`${primeiro} · ${tituloComparacao}`} />
          <PDFSectionAnchor id="pdf-bebe-harmonizacao" bookmark={{ title: tituloComparacao, fit: true }} />
          {tagParte(`${tituloComparacao} · O que muda`)}
          <Text style={{ fontFamily: TITLE_FONT, fontSize: 22, letterSpacing: 0.8, color: paleta.texto, marginBottom: 6 }}>
            {manualRegistrado ? 'Do registrado ao nome testado' : 'Do registrado ao harmonizado'}
          </Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE, marginBottom: 10 }}>
            De {nomeRegistrado} para {nomeSelecionado}
          </Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE, marginBottom: 8 }}>
            {manualRegistrado
              ? 'Este é o resultado da grafia que vocês digitaram. Não é recomendação do sistema e não muda o registro.'
              : 'Vocês não escolheram errado. O nome do registro continua sendo o nome da criança. A harmonização é uma forma opcional de usar o nome no dia a dia.'}
          </Text>
          <PDFBebeComparativo
            registrado={av}
            harmonizado={avHarmonizado}
            manual={manualRegistrado}
            tema={{ texto: paleta.texto, tinta: TINTA_BEBE, corpo: CORPO_BEBE, suave: paleta.suave, linha: paleta.linha }}
          />
          <View wrap={false} style={{ marginTop: 12, gap: 4 }}>
            <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, color: paleta.texto }}>Cores dos dois nomes</Text>
            <Text style={{ fontFamily: BODY_FONT, fontSize: 9.5, color: CORPO_BEBE }}>
              Nome de registro: {cores.map((cor) => cor.nome).join(' · ')}
            </Text>
            <Text style={{ fontFamily: BODY_FONT, fontSize: 9.5, color: CORPO_BEBE }}>
              {manualRegistrado ? 'Nome testado' : 'Nome harmonizado'}: {coresDoNome(avHarmonizado.expressao).map((cor) => cor.nome).join(' · ')}
            </Text>
          </View>
          <RodapePastel paleta={paleta} />
        </Page>
      )}

      {avHarmonizado && trianguloHarmonizado && (
        <Page size="A4" style={pageStyle}>
          <CabecalhoPastel paleta={paleta} subtitulo={`${primeiro} · ${tituloComparacao}`} />
          <PDFSectionAnchor id="pdf-bebe-harmonizado" bookmark={{ title: `O ${nomeAlternativo}`, fit: true }} />
          {tagParte(`${tituloComparacao} · O ${nomeAlternativo}`)}
          <Text style={{ fontFamily: TITLE_FONT, fontSize: 22, letterSpacing: 0.8, color: paleta.texto, marginBottom: 10 }}>
            {nomeSelecionado}
          </Text>
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, alignItems: 'center', marginBottom: 10 }} wrap={false}>
            <PDFSectionAnchor id="pdf-bebe-triangulo" bookmark={{ title: `Triângulo da Vida do ${nomeAlternativo}`, fit: true }} />
            <Text style={{ alignSelf: 'flex-start', fontFamily: BODY_FONT_BOLD, fontSize: 10, letterSpacing: 0.9, textTransform: 'uppercase', color: paleta.texto, marginBottom: 6 }}>
              Triângulo da Vida do {nomeAlternativo}
            </Text>
            <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, color: trianguloHarmonizado.sequenciasNegativas.length > 0 ? '#92400E' : '#047857', marginTop: 6 }}>
              {trianguloHarmonizado.sequenciasNegativas.length === 0
                ? 'Sem sequência repetida no Triângulo da Vida'
                : `Sequência ${trianguloHarmonizado.sequenciasNegativas.join(', ')} no Triângulo da Vida`}
            </Text>
            <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.45, color: CORPO_BEBE, textAlign: 'center', marginTop: 5, maxWidth: 440 }}>
              Os valores das letras do {nomeAlternativo} são somados em pares. As sequências ajudam a ler o nome e a ponta indica o arcano regente.
            </Text>
            <TrianguloPiramideInline
              data={trianguloHarmonizado}
              label=""
              cellSize={Math.min(15, Math.max(6, Math.floor(470 / Math.max(letrasHarmonizado.length, 1)) - 1))}
              letras={letrasHarmonizado}
            />
          </View>
          {trianguloHarmonizado.arcanoRegente ? (
            <View style={{ backgroundColor: paleta.suave2, borderRadius: 16, padding: 12, marginBottom: 10 }} wrap={false}>
              <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, letterSpacing: 0.9, textTransform: 'uppercase', color: paleta.texto, marginBottom: 2 }}>
                Arcano regente do {nomeAlternativo}
              </Text>
              <Text style={{ fontFamily: TITLE_FONT, fontSize: 14, color: TINTA_BEBE, marginBottom: 4 }}>
                {trianguloHarmonizado.arcanoRegente} · {getArcano(trianguloHarmonizado.arcanoRegente).nome}
              </Text>
              <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE }}>
                {textoArcanoBebe(ARCANO_BEBE[trianguloHarmonizado.arcanoRegente]?.ladoEmocional ?? getArcano(trianguloHarmonizado.arcanoRegente).descricao, primeiro)}
              </Text>
            </View>
          ) : null}
          <PDFBebeNomeHarmonizado
            manual={manualRegistrado}
            expressao={avHarmonizado.expressao}
            arquetipo={arquetipoBebe(avHarmonizado.expressao).nome}
            jeito={adaptGeneroTextoBebe(
              (EXPRESSAO_BEBE[chaveNumeroBebe(avHarmonizado.expressao)] ?? EXPRESSAO_BEBE[1]!).comoExpressa,
              sexo,
            )}
            tema={{ texto: paleta.texto, tinta: TINTA_BEBE, corpo: CORPO_BEBE, suave: paleta.suave }}
          />
          <RodapePastel paleta={paleta} />
        </Page>
      )}

      {/* PÁGINA 6 · PARTE 4 · CRESCER JUNTOS */}
      <Page size="A4" style={pageStyle}>
        <PDFSectionAnchor id="pdf-bebe-parte4" bookmark={{ title: 'Parte 4 · Crescer juntos', fit: true }} />
        <CabecalhoPastel paleta={paleta} subtitulo={`${primeiro} · Parte 4`} />

        {tagParte('Parte 4 · Crescer juntos')}
        <Text style={{ fontFamily: TITLE_FONT, fontSize: 22, letterSpacing: 0.8, color: paleta.texto, marginBottom: 12 }}>
          Crescendo com o nome
        </Text>

        <View style={{ flexDirection: 'row', gap: 9, marginBottom: 12 }}>
          {[
            { t: 'Bebê', d: adaptGeneroTextoBebe(fases.bebe, sexo) },
            { t: 'Infância', d: adaptGeneroTextoBebe(fases.infancia, sexo) },
            { t: 'Adolescência', d: adaptGeneroTextoBebe(fases.adolescencia, sexo) },
          ].map((f) => (
            <View key={f.t} style={{ flex: 1, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12 }}>
              <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 8.5, letterSpacing: 1, textTransform: 'uppercase', color: paleta.texto, marginBottom: 4 }}>
                {f.t}
              </Text>
              <Text style={{ fontFamily: BODY_FONT, fontSize: 8.8, lineHeight: 1.48, color: CORPO_BEBE }}>
                {f.d}
              </Text>
            </View>
          ))}
        </View>

        <View style={{ backgroundColor: paleta.suave, borderRadius: 16, padding: 13, marginBottom: 14 }}>
          <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 9.5, color: TINTA_BEBE, marginBottom: 3 }}>
            Qualidades para cultivar juntos
          </Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 9, lineHeight: 1.5, color: CORPO_BEBE }}>
            {licoesLista.length > 0
              ? `Na leitura das letras do nome, aparecem ${licoesLista.join(', ')} como lições. Essa leitura é diferente dos números da estrela, que são resultados de somas.`
              : `Todos os números principais já aparecem no nome ${primeiro}: a família pode estimular essas forças em equilíbrio com leveza e presença.`}
          </Text>
          {explicacaoLicao9 && (
            <Text style={{ fontFamily: BODY_FONT, fontSize: 9, lineHeight: 1.5, color: CORPO_BEBE, marginTop: 4 }}>
              {explicacaoLicao9}
            </Text>
          )}
        </View>

        <View style={{ marginBottom: 12 }} wrap={false}>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 9, lineHeight: 1.5, color: CORPO_BEBE }}>
            Tendências ocultas: {complemento.tendencias}
          </Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 9, lineHeight: 1.5, color: CORPO_BEBE }}>
            Débitos cármicos{isDataPrevista ? ' (cenário da data prevista)' : ''}: {complemento.debitos}
          </Text>
        </View>

        <Text style={{ fontFamily: TITLE_FONT, fontSize: 14, color: TINTA_BEBE, marginBottom: 8 }}>
          Caminho holístico para a família
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          {holistico.map((h) => (
            <View key={h.titulo} style={{ width: '48.5%', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12 }}>
              <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 9.5, color: paleta.texto, marginBottom: 3 }}>
                {h.titulo}
              </Text>
              <Text style={{ fontFamily: BODY_FONT, fontSize: 8.8, lineHeight: 1.48, color: CORPO_BEBE }}>
                {h.texto}
              </Text>
            </View>
          ))}
        </View>

        <RodapePastel paleta={paleta} notaRodape="Sugestões de autoconhecimento em família." />
      </Page>

      {/* PÁGINA · PARTE 4 · AS CORES (DEV-359) */}
      <Page size="A4" style={pageStyle}>
        <PDFSectionAnchor id="pdf-bebe-cores" bookmark={{ title: 'As cores do bebê', fit: true }} />
        <CabecalhoPastel paleta={paleta} subtitulo={`${primeiro} · Parte 4`} />

        {tagParte('Parte 4 · As cores')}
        <Text style={{ fontFamily: TITLE_FONT, fontSize: 22, letterSpacing: 0.8, color: paleta.texto, marginBottom: 6 }}>
          As cores de {primeiro}
        </Text>
        <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: CORPO_BEBE, marginBottom: 12 }}>
          Na leitura simbólica, estas são as cores {registrado ? 'do nome de registro' : `de ${primeiro}`}.
        </Text>
        <PDFCoresBebe cores={cores} tema={{ tinta: TINTA_BEBE, corpo: CORPO_BEBE, suave: paleta.suave }} />

        <RodapePastel paleta={paleta} notaRodape="Inspiração para a família, no gosto de vocês." />
      </Page>

      {/* PÁGINA 7 · PARA GUARDAR */}
      <Page size="A4" style={pageStyle}>
        <PDFSectionAnchor id="pdf-bebe-guardar" bookmark={{ title: 'Para guardar', fit: true }} />
        <CabecalhoPastel paleta={paleta} subtitulo={`${primeiro} · Para guardar`} />

        <Text style={{ fontFamily: TITLE_FONT, fontSize: 22, letterSpacing: 0.8, color: paleta.texto, marginBottom: 14 }}>
          Para guardar
        </Text>

        <View style={{ flexDirection: 'row', gap: 12, marginBottom: 14 }}>
          <View
            style={{
              width: 175,
              height: 175,
              borderRadius: 20,
              backgroundColor: paleta.suave,
              padding: 2,
            }}
          >
            <View
              style={{
                flex: 1,
                borderRadius: 18,
                backgroundColor: '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 12,
              }}
            >
              <Text style={{ fontFamily: BODY_FONT, fontSize: 9.5, color: paleta.apagado, textAlign: 'center', lineHeight: 1.5 }}>
                Espaço para a{'\n'}primeira foto
              </Text>
            </View>
          </View>

          <View style={{ flex: 1, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16 }}>
            <Text style={{ fontFamily: TITLE_FONT, fontSize: 13.5, color: TINTA_BEBE, marginBottom: 8 }}>
              A história do seu nome
            </Text>
            <Text style={{ fontFamily: BODY_FONT, fontSize: 9.2, color: CORPO_BEBE, marginBottom: 14 }}>
              Por que escolhemos {primeiro}:
            </Text>
            {[0, 1, 2, 3].map((idx) => (
              <View key={idx} style={{ height: 0.8, backgroundColor: paleta.linha, marginBottom: 22 }} />
            ))}
          </View>
        </View>

        <View style={{ backgroundColor: '#FFFFFF', borderRadius: 20, padding: 18 }}>
          <Text style={{ fontFamily: TITLE_FONT, fontSize: 14, color: paleta.texto, marginBottom: 8 }}>
            Uma carta para você ler quando crescer
          </Text>
          <Text style={{ fontFamily: BODY_FONT, fontSize: 9.5, color: CORPO_BEBE, marginBottom: 18 }}>
            {sexo === 'indefinido' ? 'Para você,' : pr.queridaQuerido} {primeiro},
          </Text>
          {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
            <View key={idx} style={{ height: 0.8, backgroundColor: paleta.linha, marginBottom: 24 }} />
          ))}
          <Text style={{ fontFamily: TITLE_FONT, fontSize: 11.5, color: paleta.texto, textAlign: 'right', marginTop: 6 }}>
            {paisTexto.assinaturaCarta}
          </Text>
        </View>

        <RodapePastel paleta={paleta} notaRodape="Imprima e preencha à mão." />
      </Page>
      {/* ANEXOS (DEV-359) · triângulos complementares e fases do crescimento */}
      <PDFAnexosNome
        nome={nomeEscolhido}
        triangulos={triangulosDoNomeEscolhido}
        dataNascimento={dataRaw}
        vidaAnchor="pdf-bebe-triangulo"
        vidaNoAnexo={vidaRegistradaNoAnexoComOutroTriangulo
          ? <>{trianguloDoNomeEscolhido}{arcanoDoNomeEscolhido}</>
          : undefined}
        contexto="bebe"
        tema={{ fundoPagina: paleta.fundo, texto: paleta.texto, tinta: TINTA_BEBE, corpo: CORPO_BEBE, apagado: paleta.apagado, arcanoFundo: paleta.suave2, arcanoTexto: paleta.texto, destaque: paleta.texto }}
        pageStyle={pageStyle}
        nomeCabecalho={primeiro}
        rodape={<RodapePastel paleta={paleta} notaRodape="Leitura complementar, não muda a nota." />}
      />
      {harmonizado && !vidaRegistradaNoAnexoComOutroTriangulo && (
        <Page size="A4" style={pageStyle}>
          <CabecalhoPastel paleta={paleta} subtitulo={`${primeiro} · Anexos`} />
          {tagParte('Anexos · Triângulo da Vida do nome registrado')}
          {trianguloDoNomeEscolhido}
          {arcanoDoNomeEscolhido}
          <RodapePastel paleta={paleta} notaRodape="Leitura complementar." />
        </Page>
      )}
      <PDFComoCalculamosNome
        triangleAnchor="pdf-bebe-triangulo"
        header={<CabecalhoPastel paleta={paleta} subtitulo={isDataPrevista ? `Data prevista · ${dataDisplay}` : `${primeiro} · Cálculo do nome`} />}
        sectionLabel={tagParte('Cálculo do nome')}
        footer={<RodapePastel paleta={paleta} notaRodape="Tendências, nunca rótulos." />}
        theme={{
          ...LAYOUT_THEME_PADRAO,
          paginaFundo: paleta.fundo,
          tinta: TINTA_BEBE,
          tintaSuave: CORPO_BEBE,
          destaqueTexto: paleta.texto,
          cardFundoAlt: paleta.suave,
        }}
        nome={harmonizado ? nomeSelecionado : nomeEscolhido}
        numeros={avHarmonizado ?? av}
        triangulo={trianguloHarmonizado ?? trianguloVida}
        nota={(avHarmonizado ?? av).score}
        descontos={isScoreV3() ? avaliarNome(harmonizado ? nomeSelecionado : nomeEscolhido, dataRaw, { detalharDescontos: true }).descontos : undefined}
        comparacao={harmonizado ? {
          rotulo: 'Nome de registro', nome: nomeEscolhido, nota: av.score,
          descontos: isScoreV3() ? avaliarNome(nomeEscolhido, dataRaw, { detalharDescontos: true }).descontos : undefined,
        } : undefined}
      >
        {janelaDatas && (
          <Link src="#pdf-bebe-dias" style={{ fontSize: 9, color: TINTA_BEBE }}>
            Janela de Datas: consulte a tabela dos dias na Parte 2.
          </Link>
        )}
      </PDFComoCalculamosNome>
    </Document>
  );
}
