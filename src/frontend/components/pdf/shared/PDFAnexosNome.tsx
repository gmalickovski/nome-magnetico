import { montarFasesDoTrianguloVida, selecionarFasesDaCarreira } from '../../../../shared/fases-triangulo-vida';
import { textoArcanoNoPdf } from './pdfTextoArcano';
import type { ReactNode } from 'react';
/**
 * Anexos de um nome só (DEV-359): triângulos Pessoal, Social e do Destino e os ciclos do nome
 * (arcanos de trânsito), para o manual do bebê e o PDF do nome artístico. Leitura complementar:
 * não entra na nota. Cada triângulo ocupa a largura inteira, com o arcano e o texto completo abaixo.
 */
import { Link, Page, View, Text } from '@react-pdf/renderer';
import type { Style } from '@react-pdf/types';
import { BODY_FONT, BODY_FONT_BOLD, TITLE_FONT } from './PDFFonts';
import { TrianguloPiramideInline } from './PDFMarkdownRenderer';
import { agruparTriangulosComplementares, DIMENSAO_TITULO } from './pdfTriangulosIguais';
import { PDFSectionAnchor } from './PDFSectionAnchor';
import { LEITURA } from '../../../../shared/textos/leitura-telas';
import { getArcano } from '../../../../backend/numerology/arcanos';
import { ARCANO_BEBE, textoArcanoBebe } from '../../../../backend/numerology/products/nome-bebe-chat/temperamento-pais';
import type { TodosTriangulos, Triangulo } from '../../../../backend/numerology/triangle';

export interface TemaAnexos {
  fundoPagina: string;
  texto: string;
  tinta: string;
  corpo: string;
  apagado: string;
  arcanoFundo: string;
  arcanoTexto: string;
  destaque: string;
}

function letrasDe(nome: string): string[] {
  return nome.replace(/\s+/g, '').replace(/[^a-zA-ZÀ-ÖØ-öø-ÿ]/g, '').toUpperCase().split('');
}

/** Número de 1 a 9 que resume um arcano de 1 a 99 (soma dos algarismos). */
function raizDoArcano(n: number): number {
  return ((n - 1) % 9) + 1;
}

/**
 * No bebê, o texto é sempre o escrito para os pais (`ARCANO_BEBE`). Os textos gerais dos arcanos falam
 * com adultos e não são mostrados. Para arcanos acima de 9, vale o tema do número que resume o arcano,
 * até existirem textos próprios por arcano.
 */
function CartaoArcano({ numero, rotulo, tema, contexto, passagem = false }: {
  numero: number; rotulo: string; tema: TemaAnexos; contexto: 'bebe' | 'artista'; passagem?: boolean;
}) {
  const numeroLido = contexto === 'bebe' && passagem ? raizDoArcano(numero) : numero;
  const arc = getArcano(numeroLido);
  const bebe = contexto === 'bebe' ? ARCANO_BEBE[raizDoArcano(numero)] : undefined;
  const texto = { fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: tema.corpo } as const;
  return (
    <View style={{ backgroundColor: tema.arcanoFundo, borderRadius: 12, padding: 10, marginTop: 6 }} wrap={false}>
      <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 9, letterSpacing: 0.8, textTransform: 'uppercase', color: tema.arcanoTexto }}>{rotulo}</Text>
      <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 11, color: tema.tinta, marginTop: 2, marginBottom: 3 }}>
        {arc.nome !== 'Arcano ' + numeroLido ? numeroLido + ' · ' : ''}{arc.nome}
        {bebe ? ` · ${bebe.tema}` : ` · ${arc.palavraChave}`}
      </Text>
      {passagem && contexto === 'bebe' && <Text style={texto}>Par de passagem: {numero}.</Text>}
      {bebe ? (
        <View style={{ gap: 3 }}>
          {numero > 9 && !passagem ? <Text style={texto}>Este arcano é lido pelo tema do número {raizDoArcano(numero)}.</Text> : null}
          <Text style={texto}>{textoArcanoBebe(bebe.ladoEmocional, 'bebê').replace(/No nome de bebê, /g, 'Nesta leitura, ')}</Text>
          <Text style={texto}>O que observar com carinho: {bebe.observar}</Text>
          <Text style={texto}>Como acolher: {bebe.comoAcolher}</Text>
        </View>
      ) : (
        <Text style={texto}>{textoArcanoNoPdf(arc.descricao)}</Text>
      )}
    </View>
  );
}

function Cabecalho({ titulo, rotulo, tema, nomeCabecalho }: { titulo: string; rotulo: string; tema: TemaAnexos; nomeCabecalho: string }) {
  return (
    <View style={{ marginBottom: 10 }}>
      <View fixed style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 }}>
        <Text style={{ fontFamily: TITLE_FONT, fontSize: 10, letterSpacing: 1.8, color: tema.texto }}>NOME MAGNÉTICO</Text>
        <Text style={{ fontFamily: BODY_FONT, fontSize: 8.5, color: tema.apagado }}>{nomeCabecalho} · Anexos</Text>
      </View>
      <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 9, letterSpacing: 1.2, textTransform: 'uppercase', color: tema.texto, marginBottom: 3 }}>{rotulo}</Text>
      <Text style={{ fontFamily: TITLE_FONT, fontSize: 20, color: tema.tinta }}>{titulo}</Text>
    </View>
  );
}

function Ciclos({ triangulo, tema, contexto }: { triangulo: Triangulo; tema: TemaAnexos; contexto: 'bebe' | 'artista' }) {
  const pares = triangulo.arcanosDePassagem ?? [];
  if (pares.length === 0) return null;
  const atual = triangulo.arcanoAtual?.indice ?? 0;
  const fases = montarFasesDoTrianguloVida(pares, atual);
  // No bebê, as fases até a adolescência; no artista, a fase atual e as duas seguintes.
  const mostrar = contexto === 'bebe' ? fases.filter(fase => fase.noCrescimento) : selecionarFasesDaCarreira(fases, atual);
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
        {fases.map(({ numero: n, indice: i, idadeInicio, idadeFim }) => (
          <View
            key={`${i}-${n}`}
            style={{ width: 46, borderRadius: 8, paddingVertical: 4, alignItems: 'center', backgroundColor: contexto === 'artista' && i === atual ? tema.destaque : '#FFFFFF' }}
          >
            <Text style={{ fontFamily: TITLE_FONT, fontSize: 12, color: contexto === 'artista' && i === atual ? '#FFFFFF' : tema.tinta }}>{n}</Text>
            <Text style={{ fontFamily: BODY_FONT, fontSize: 8, color: contexto === 'artista' && i === atual ? '#FFFFFF' : tema.apagado }}>
              {idadeInicio}–{idadeFim}
            </Text>
          </View>
        ))}
      </View>
      {mostrar.map(({ numero: n, indice: i, idadeInicio, idadeFim }) => (
        <CartaoArcano
          key={`c-${i}`}
          numero={n}
          tema={tema}
          contexto={contexto}
          passagem
          rotulo={`${contexto === 'bebe' ? 'Fase' : i === atual ? 'Fase atual' : 'Próxima fase'} · dos ${idadeInicio} aos ${idadeFim} anos, aproximadamente`}
        />
      ))}
    </View>
  );
}

export function PDFAnexosNome({
  nome,
  triangulos,
  dataNascimento,
  vidaAnchor,
  vidaNoAnexo,
  contexto,
  tema,
  pageStyle,
  nomeCabecalho,
  rodape = null,
}: {
  nome: string;
  triangulos: TodosTriangulos;
  dataNascimento: string;
  vidaAnchor: string;
  vidaNoAnexo?: ReactNode;
  contexto: 'bebe' | 'artista';
  tema: TemaAnexos;
  pageStyle: Style;
  nomeCabecalho: string;
  /** Rodapé do PDF que usa os anexos (aviso e número da página). */
  rodape?: ReactNode;
}) {
  const grupos = agruparTriangulosComplementares(triangulos, dataNascimento);
  const letras = letrasDe(nome);
  const cell = Math.min(13, Math.max(5, Math.floor(430 / Math.max(letras.length, 1)) - 1));
  const p = (s: string) => <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: tema.corpo, marginBottom: 8 }}>{s}</Text>;
  return (
    <>
      {grupos.map(({ primeira, dimensoes, titulo, coincideVida, coincidencia }, ordem) => {
        const tri = triangulos[primeira];
        return (
          <Page key={primeira} size="A4" style={pageStyle}>
            {ordem === 0 && <PDFSectionAnchor id="pdf-anexos" bookmark={{ title: 'Anexos', fit: true }} />}
            <Cabecalho titulo={titulo} rotulo={`Anexos · leitura complementar · ${ordem + 1} de ${grupos.length}`} tema={tema} nomeCabecalho={nomeCabecalho} />
            {dimensoes.map((dimensao) => (
              <PDFSectionAnchor key={dimensao} id={`pdf-anexos-triangulo-${dimensao}`} bookmark={{ title: DIMENSAO_TITULO[dimensao], fit: true }} />
            ))}
            <View style={{ backgroundColor: '#FFFFFF', borderRadius: 12, padding: 10, marginBottom: 8 }} wrap={false}>
              <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, color: tri.sequenciasNegativas.length > 0 ? '#92400E' : '#047857' }}>
                {tri.sequenciasNegativas.length > 0 ? `Sequência ${tri.sequenciasNegativas.join(', ')}` : 'Sem sequência repetida'}
              </Text>
            </View>
            {dimensoes.map((dimensao) => <View key={dimensao}>{p((contexto === 'bebe' ? LEITURA.trianguloBebe : LEITURA.trianguloArtistico)[dimensao]!)}</View>)}
            {coincidencia && p(coincidencia)}
            {coincideVida ? vidaNoAnexo ?? (
              <Link src={`#${vidaAnchor}`} style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, color: tema.destaque }}>
                Consulte o diagrama e o arcano no Triângulo da Vida.
              </Link>
            ) : (
              <>
                <View style={{ backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, alignItems: 'center' }}>
                  <TrianguloPiramideInline data={tri} label="" cellSize={cell} letras={letras} />
                </View>
                {tri.arcanoRegente ? <CartaoArcano numero={tri.arcanoRegente} rotulo="Arcano regente deste triângulo" tema={tema} contexto={contexto} /> : null}
              </>
            )}
            {rodape}
          </Page>
        );
      })}
      {triangulos.vida && (triangulos.vida.arcanosDePassagem ?? []).length > 0 && (
        <Page size="A4" style={pageStyle}>
          <PDFSectionAnchor id="pdf-anexos-ciclos" bookmark={{ title: contexto === 'bebe' ? 'Fases do crescimento' : 'Fases da carreira', fit: true }} />
          <Cabecalho
            titulo={contexto === 'bebe' ? 'Fases do crescimento' : 'Fases da carreira'}
            rotulo="Anexos · ciclos do nome"
            tema={tema}
            nomeCabecalho={nomeCabecalho}
          />
          {p(
            contexto === 'bebe'
              ? 'Os pares são formados pelos valores vizinhos da primeira linha do Triângulo da Vida. A sequência divide 90 anos pelo total de pares. Os cartões detalham as primeiras fases, com idades aproximadas.'
              : 'Os pares são formados pelos valores vizinhos da primeira linha do Triângulo da Vida. A sequência divide 90 anos pelo total de pares. A fase atual e as próximas aparecem com idades aproximadas.',
          )}
          <Ciclos triangulo={triangulos.vida} tema={tema} contexto={contexto} />
          {rodape}
        </Page>
      )}
    </>
  );
}
