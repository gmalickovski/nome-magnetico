import type { ReactNode } from 'react';
/**
 * Anexos de um nome só (DEV-359): triângulos Pessoal, Social e do Destino e os ciclos do nome
 * (arcanos de trânsito), para o manual do bebê e o PDF do nome artístico. Leitura complementar:
 * não entra na nota. Cada triângulo ocupa a largura inteira, com o arcano e o texto completo abaixo.
 */
import { Page, View, Text } from '@react-pdf/renderer';
import type { Style } from '@react-pdf/types';
import { BODY_FONT, BODY_FONT_BOLD, TITLE_FONT } from './PDFFonts';
import { TrianguloPiramideInline } from './PDFMarkdownRenderer';
import { PDFSectionAnchor } from './PDFSectionAnchor';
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

const DIMENSOES: Array<{ k: 'pessoal' | 'social' | 'destino'; titulo: string; bebe: string; artista: string }> = [
  { k: 'pessoal', titulo: 'Triângulo Pessoal', bebe: 'O mundo de dentro: como tende a sentir e reagir. Cada letra recebe o dia do nascimento.', artista: 'O lado íntimo de quem sobe ao palco: como você tende a sentir e reagir. Cada letra recebe o dia do nascimento.' },
  { k: 'social', titulo: 'Triângulo Social', bebe: 'O mundo de fora: como os outros tendem a perceber. Cada letra recebe o mês do nascimento.', artista: 'A imagem pública: como o público tende a perceber o nome. Cada letra recebe o mês do nascimento.' },
  { k: 'destino', titulo: 'Triângulo do Destino', bebe: 'Os caminhos de longo prazo. Cada letra recebe a soma do dia e do mês do nascimento.', artista: 'Os resultados de longo prazo da carreira. Cada letra recebe a soma do dia e do mês do nascimento.' },
];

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
function CartaoArcano({ numero, rotulo, tema, contexto }: { numero: number; rotulo: string; tema: TemaAnexos; contexto: 'bebe' | 'artista' }) {
  const arc = getArcano(numero);
  const bebe = contexto === 'bebe' ? ARCANO_BEBE[raizDoArcano(numero)] : undefined;
  const texto = { fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: tema.corpo } as const;
  return (
    <View style={{ backgroundColor: tema.arcanoFundo, borderRadius: 12, padding: 10, marginTop: 6 }} wrap={false}>
      <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 9, letterSpacing: 0.8, textTransform: 'uppercase', color: tema.arcanoTexto }}>{rotulo}</Text>
      <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 11, color: tema.tinta, marginTop: 2, marginBottom: 3 }}>
        {numero} · {arc.nome}
        {bebe ? ` · ${bebe.tema}` : ` · ${arc.palavraChave}`}
      </Text>
      {bebe ? (
        <View style={{ gap: 3 }}>
          {numero > 9 ? <Text style={texto}>Este arcano é lido pelo tema do número {raizDoArcano(numero)}.</Text> : null}
          <Text style={texto}>{textoArcanoBebe(bebe.ladoEmocional, 'bebê').replace(/No nome de bebê, /g, 'Nesta leitura, ')}</Text>
          <Text style={texto}>O que observar com carinho: {bebe.observar}</Text>
          <Text style={texto}>Como acolher: {bebe.comoAcolher}</Text>
        </View>
      ) : (
        <Text style={texto}>{arc.descricao}</Text>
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
  const dur = 90 / pares.length;
  const atual = triangulo.arcanoAtual?.indice ?? 0;
  // No bebê, as fases até a adolescência; no artista, a fase atual e as duas seguintes.
  const mostrar = contexto === 'bebe'
    ? pares.map((n, i) => ({ n, i })).filter(({ i }) => i * dur < 21)
    : pares.map((n, i) => ({ n, i })).filter(({ i }) => i >= atual && i < atual + 3);
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
        {pares.map((n, i) => (
          <View
            key={`${i}-${n}`}
            style={{ width: 46, borderRadius: 8, paddingVertical: 4, alignItems: 'center', backgroundColor: contexto === 'artista' && i === atual ? tema.destaque : '#FFFFFF' }}
          >
            <Text style={{ fontFamily: TITLE_FONT, fontSize: 12, color: contexto === 'artista' && i === atual ? '#FFFFFF' : tema.tinta }}>{n}</Text>
            <Text style={{ fontFamily: BODY_FONT, fontSize: 8, color: contexto === 'artista' && i === atual ? '#FFFFFF' : tema.apagado }}>
              {Math.round(i * dur)}–{Math.round((i + 1) * dur)}
            </Text>
          </View>
        ))}
      </View>
      {mostrar.map(({ n, i }) => (
        <CartaoArcano
          key={`c-${i}`}
          numero={n}
          tema={tema}
          contexto={contexto}
          rotulo={`${contexto === 'bebe' ? 'Fase' : i === atual ? 'Fase atual' : 'Próxima fase'} · dos ${Math.round(i * dur)} aos ${Math.round((i + 1) * dur)} anos, aproximadamente`}
        />
      ))}
    </View>
  );
}

export function PDFAnexosNome({
  nome,
  triangulos,
  contexto,
  tema,
  pageStyle,
  nomeCabecalho,
  rodape = null,
}: {
  nome: string;
  triangulos: TodosTriangulos;
  contexto: 'bebe' | 'artista';
  tema: TemaAnexos;
  pageStyle: Style;
  nomeCabecalho: string;
  /** Rodapé do PDF que usa os anexos (aviso e número da página). */
  rodape?: ReactNode;
}) {
  const letras = letrasDe(nome);
  const cell = Math.min(13, Math.max(5, Math.floor(430 / Math.max(letras.length, 1)) - 1));
  const p = (s: string) => <Text style={{ fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: tema.corpo, marginBottom: 8 }}>{s}</Text>;
  return (
    <>
      {DIMENSOES.map((d, ordem) => {
        const tri = triangulos[d.k];
        if (!tri) return null;
        return (
          <Page key={d.k} size="A4" style={pageStyle}>
            {ordem === 0 && <PDFSectionAnchor id="pdf-anexos" bookmark={{ title: 'Anexos', fit: true }} />}
            <Cabecalho titulo={d.titulo} rotulo={`Anexos · leitura complementar · ${ordem + 1} de 3`} tema={tema} nomeCabecalho={nomeCabecalho} />
            {p(contexto === 'bebe' ? d.bebe : d.artista)}
            <View style={{ backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, alignItems: 'center' }} wrap={false}>
              <TrianguloPiramideInline data={tri} label="" cellSize={cell} letras={letras} />
              <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10, color: tri.sequenciasNegativas.length > 0 ? '#92400E' : '#047857', marginTop: 6 }}>
                {tri.sequenciasNegativas.length > 0 ? `Sequência ${tri.sequenciasNegativas.join(', ')}` : 'Sem sequência repetida'}
              </Text>
            </View>
            {tri.arcanoRegente ? <CartaoArcano numero={tri.arcanoRegente} rotulo="Arcano regente deste triângulo" tema={tema} contexto={contexto} /> : null}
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
              ? 'Cada par de letras vizinhas do nome forma um arcano. Eles se sucedem como fases da vida. Aqui estão as fases até o começo da vida adulta, para vocês acompanharem com carinho. As idades são aproximadas.'
              : 'Cada par de letras vizinhas do nome forma um arcano. Eles se sucedem como fases. Em destaque, a fase em que você está agora e as próximas, com o tema de cada uma. As idades são aproximadas.',
          )}
          <Ciclos triangulo={triangulos.vida} tema={tema} contexto={contexto} />
          {rodape}
        </Page>
      )}
    </>
  );
}
