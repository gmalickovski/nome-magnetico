import type { ReactNode } from 'react';
import { Link, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { calcularValor, extrairLetras } from '../../../../backend/numerology/core';
import type { CincoNumeros } from '../../../../backend/numerology/numbers';
import { SCORE_CONFIG_V3 } from '../../../../backend/numerology/score-config';
import type { DescontoRegra } from '../../../../backend/numerology/score';
import type { Triangulo } from '../../../../backend/numerology/triangle';
import { Card, H1, H3, Nota, P, SeloParte } from '../layout/PDFLayoutBlocks';
import { faixaNotaPapel, LAYOUT_THEME_PADRAO, type PdfLayoutTheme } from '../layout/pdfLayoutTheme';
import { getTriangleCellFontSize, TrianguloPiramideInline } from './PDFMarkdownRenderer';
import { PDFPageHeader } from './PDFPageHeader';
import { PDFSectionAnchor } from './PDFSectionAnchor';

import { CALCULO_NOME_ID, CALCULO_NOME_TITLE } from './pdfTocCatalog';

const LARGURA_A4 = 595.28;
const ALTURA_A4 = 841.89;
const CELULA_TRIANGULO = 24;
const FONTE_MINIMA_TRIANGULO = 9;

const NUMEROS = [
  ['expressao', 'Expressão', 'todas as letras'],
  ['motivacao', 'Motivação', 'vogais'],
  ['impressao', 'Impressão', 'consoantes'],
  ['destino', 'Destino', 'data de nascimento'],
  ['missao', 'Missão', 'Destino + Expressão'],
] as const;

const CATEGORIAS = [
  ['sequencias_vida', 'Sequências no Triângulo da Vida', 'Sequência'],
  ['compatibilidade', 'Tensão entre Expressão e Destino', 'Tensão vibracional'],
  ['debitos', 'Débitos kármicos', 'Débito'],
  ['tendencias_ocultas', 'Tendências ocultas', 'Tendência'],
  ['licoes_carmicas', 'Lições kármicas', 'Lição'],
] as const;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  number: { width: '49%', minHeight: 31, padding: 5, borderRadius: 9, flexDirection: 'row', alignItems: 'center', gap: 7 },
  badge: { width: 22, height: 22, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
  numberLabel: { fontSize: 8, lineHeight: 1.25 },
  numberValue: { fontSize: 12, lineHeight: 1.1 },
  numberOrigin: { fontSize: 7, lineHeight: 1.3 },
  cell: { width: 36, padding: 3, borderRadius: 5, textAlign: 'center' },
  discount: { flexDirection: 'row', justifyContent: 'space-between', gap: 4, paddingVertical: 2 },
  card: { marginBottom: 8, padding: 9 },
});

interface NotaNome {
  nome: string;
  nota: number | null;
  descontos?: readonly DescontoRegra[];
}

function PDFNotaDoNome({ nota, descontos, rotulo, theme }: Omit<NotaNome, 'nome'> & { rotulo: string; theme: PdfLayoutTheme }) {
  const faixa = nota == null ? null : faixaNotaPapel(nota);
  const grupos = CATEGORIAS.map(([categoria, titulo, rotuloItem]) => {
    const linhas = descontos?.filter((item) => item.categoria === categoria) ?? [];
    const pontos = linhas.reduce((total, item) => total + (item.codigo === 'TETO' ? -item.pontos : item.pontos), 0);
    const itens = linhas.flatMap((linha) => {
      if (linha.codigo === 'TETO') return [{ titulo: 'Ajuste pelo limite da categoria', pontos: linha.pontos }];
      if (linha.itens) {
        const itensContagem = linha.itens.map(({ codigo, pontos }) => ({ titulo: `${rotuloItem} ${codigo}`, pontos: -pontos }));
        const ajuste = linha.itens.reduce((soma, item) => soma + item.pontos, 0) - linha.pontos;
        return ajuste > 0 ? [...itensContagem, { titulo: 'Ajuste pelo limite da categoria', pontos: ajuste }] : itensContagem;
      }
      return [{ titulo: categoria === 'compatibilidade' ? rotuloItem : `${rotuloItem} ${linha.codigo}`, pontos: -linha.pontos }];
    });
    return { titulo, pontos, itens };
  });
  const totalDescontos = grupos.reduce((total, { pontos }) => total + pontos, 0);
  const { base, piso } = SCORE_CONFIG_V3;
  const ajustePiso = Math.max(0, piso - (base - totalDescontos));

  return (
    <>
      <Text style={{ color: faixa?.texto ?? theme.tinta, fontFamily: theme.fonteTextoBold, fontSize: 12 }}>
        {nota == null ? 'Nota indisponível nesta análise.' : `${rotulo}: ${nota} de 100.`}
      </Text>
      {descontos ? (
        <>
          <Nota theme={theme}>A conta parte de 100 e aplica os descontos abaixo.</Nota>
          <View style={styles.row}>
            {grupos.map(({ titulo, pontos, itens }) => (
              <View key={titulo} style={{ width: '49%' }} wrap={false}>
                <View style={styles.discount}>
                  <Text style={{ flex: 1, fontSize: 8, fontFamily: theme.fonteTextoBold }}>{titulo}</Text>
                  <Text style={{ fontSize: 8 }}>{pontos > 0 ? `−${pontos}` : pontos} pontos</Text>
                </View>
                {itens.map((item) => (
                  <View key={item.titulo} style={[styles.discount, { paddingLeft: 8 }]}>
                    <Text style={{ fontSize: 8 }}>{item.titulo}</Text>
                    <Text style={{ fontSize: 8 }}>{item.pontos < 0 ? '−' : item.pontos > 0 ? '+' : ''}{Math.abs(item.pontos)} pontos</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
          {ajustePiso > 0 && <Nota theme={theme}>Piso da nota: {piso} (+{ajustePiso} {ajustePiso === 1 ? 'ponto' : 'pontos'}).</Nota>}
        </>
      ) : <Nota theme={theme}>O detalhamento por categoria não está disponível para esta nota.</Nota>}
    </>
  );
}

export function PDFComoCalculamosNome({
  nome, numeros, triangulo, nota, descontos, comparacao, triangleAnchor, referencia, children, header, sectionLabel, footer, theme = LAYOUT_THEME_PADRAO,
}: {
  nome: string;
  numeros: CincoNumeros;
  triangulo: Triangulo;
  nota: number | null;
  descontos?: readonly DescontoRegra[];
  comparacao?: NotaNome & { rotulo: string };
  referencia?: string;
  triangleAnchor?: string;
  children?: ReactNode;
  theme?: PdfLayoutTheme;
  header?: ReactNode;
  sectionLabel?: ReactNode;
  footer?: ReactNode;
}) {
  const letras = extrairLetras(nome).map((letra) => {
    const valor = calcularValor(letra);
    const base = letra.normalize('NFD').replace(/\p{M}|['’]/gu, '');
    return { letra, valor, ajuste: valor - calcularValor(base) };
  }).filter(({ valor }) => valor > 0);
  const soma = letras.reduce((total, { valor }) => total + valor, 0);
  const quantidadeLinhas = triangulo.linhas.length;
  const cabecalhoDeLetrasSeparado = quantidadeLinhas <= 3;
  const margemHorizontal = header ? 46 : 36;
  const larguraMargens = 2 * (margemHorizontal + styles.card.padding);
  const colunas = triangulo.linhas[0]?.length ?? 0;
  // Usa a largura toda da folha. Para nomes longos, amplia a própria folha para preservar a leitura a 100%.
  const larguraMinimaTriangulo = colunas * (CELULA_TRIANGULO + 1) * FONTE_MINIMA_TRIANGULO
    / getTriangleCellFontSize(CELULA_TRIANGULO);
  const larguraFolhaTriangulo = Math.max(LARGURA_A4, Math.ceil(larguraMinimaTriangulo + larguraMargens));
  const tamanhoFolhaTriangulo = larguraFolhaTriangulo === LARGURA_A4
    ? 'A4' as const
    : { width: larguraFolhaTriangulo, height: Math.ceil(larguraFolhaTriangulo * ALTURA_A4 / LARGURA_A4) };
  const larguraTriangulo = larguraFolhaTriangulo - larguraMargens;
  const pageStyle = {
    backgroundColor: theme.paginaFundo, paddingTop: header ? 44 : 36, paddingHorizontal: margemHorizontal,
    paddingBottom: footer ? 59 : triangleAnchor ? 39 : 28, fontFamily: theme.fonteTexto, fontSize: 9, color: theme.tinta,
  };
  const pageHeader = header ?? <PDFPageHeader brand={theme.marca} subtitle="Cálculo do nome" />;

  return (
    <>
      <Page size="A4" style={pageStyle}>
        <PDFSectionAnchor id={CALCULO_NOME_ID} bookmark={{ title: CALCULO_NOME_TITLE, fit: true }} />
        {pageHeader}
        {sectionLabel ?? <SeloParte theme={theme}>Seu cálculo</SeloParte>}
        <H1 theme={theme}>{CALCULO_NOME_TITLE}</H1>
        <View style={{ marginBottom: 8 }}><P theme={theme}>{nome}</P></View>

        <Card theme={theme} style={styles.card} wrap>
          <H3 theme={theme} color={theme.destaqueTexto}>Letra por letra</H3>
          <Nota theme={theme}>Os valores incluem acentos e apóstrofos. Soma antes da redução: {soma}.</Nota>
          <Nota theme={theme}>
            Na primeira linha do Triângulo da Vida, somamos os algarismos de cada valor até sobrar um só. Em Antônio, o Ô vale 14 na tabela e vira 5 (1 + 4). Nas linhas seguintes, somamos os números vizinhos e reduzimos cada soma do mesmo jeito.
          </Nota>
          <View style={[styles.row, { marginTop: 4 }]}>
            {letras.map(({ letra, valor, ajuste }, i) => (
              <View key={i} style={[styles.cell, { backgroundColor: theme.cardFundoAlt }]} wrap={false}>
                <Text style={{ fontFamily: theme.fonteTextoBold, color: theme.destaqueTexto }}>{letra}</Text>
                <Text>{valor}{ajuste > 0 ? ` (+${ajuste})` : ''}</Text>
              </View>
            ))}
          </View>
        </Card>

        <Card theme={theme} style={styles.card}>
          <H3 theme={theme} color={theme.destaqueTexto}>De onde vêm os cinco números</H3>
          <View style={styles.row}>
            {NUMEROS.map(([chave, rotulo, origem], i) => (
              <View key={chave} style={[styles.number, { backgroundColor: theme.cardFundoAlt, width: i === NUMEROS.length - 1 ? '100%' : '49%' }]}>
                <View style={[styles.badge, { backgroundColor: theme.cardFundo }]}>
                  <Text style={[styles.numberValue, { fontFamily: theme.fonteTitulo, color: theme.destaqueTexto }]}>{numeros[chave] || '—'}</Text>
                </View>
                <View>
                  <Text style={[styles.numberLabel, { fontFamily: theme.fonteTextoBold, color: theme.destaqueTexto }]}>{rotulo}</Text>
                  <Text style={[styles.numberOrigin, { color: theme.apagado }]}>{origem}</Text>
                </View>
              </View>
            ))}
          </View>
        </Card>

        <Card theme={theme} style={styles.card} wrap>
          <H3 theme={theme} color={theme.destaqueTexto}>Como a nota é formada</H3>
          <PDFNotaDoNome nota={nota} descontos={descontos} rotulo="Nota do nome" theme={theme} />
        </Card>
        {comparacao && (
          <Card theme={theme} style={styles.card} wrap={false}>
            <H3 theme={theme} color={theme.destaqueTexto}>{comparacao.rotulo} · {comparacao.nome}</H3>
            <PDFNotaDoNome nota={comparacao.nota} descontos={comparacao.descontos} rotulo="Nota de referência" theme={theme} />
          </Card>
        )}
        {referencia && <Card theme={theme} style={styles.card}><H3 theme={theme} color={theme.destaqueTexto}>Referência do método</H3><P theme={theme} size={9}>{referencia}</P></Card>}
        {children && <Card theme={theme} style={styles.card}>{children}</Card>}
        {triangleAnchor && (
          <Link
            fixed={!footer}
            src={`#${triangleAnchor}`}
            style={{
              color: theme.destaqueTexto,
              ...(!footer && { position: 'absolute', bottom: 22, left: margemHorizontal }),
            }}
          >
            Consulte o Triângulo da Vida do nome em análise.
          </Link>
        )}
        {footer}
      </Page>
      {!triangleAnchor && quantidadeLinhas > 0 && (
        <Page size={tamanhoFolhaTriangulo} style={pageStyle}>
          {pageHeader}
          <Card theme={theme} style={styles.card}>
            <H3 theme={theme} color={theme.destaqueTexto}>Triângulo da Vida</H3>
            <Nota theme={theme}>Somamos os números vizinhos e reduzimos cada soma a um algarismo para formar a próxima linha.</Nota>
            {cabecalhoDeLetrasSeparado && (
              <View style={{ flexDirection: 'row', marginTop: 6 }}>
                {letras.map(({ letra }, index) => (
                  <Text key={index} style={{ flex: 1, textAlign: 'center', color: theme.destaqueTexto, fontFamily: theme.fonteTextoBold }}>
                    {letra}
                  </Text>
                ))}
              </View>
            )}
            <TrianguloPiramideInline
              data={triangulo}
              label=""
              cellSize={CELULA_TRIANGULO}
              papel={{ celula: theme.cardFundoAlt, texto: theme.destaqueTexto, largura: larguraTriangulo }}
              letras={cabecalhoDeLetrasSeparado ? undefined : letras.map(({ letra }) => letra)}
            />
            <Nota theme={theme}>{triangulo.sequenciasNegativas.length
              ? `Sequências repetidas: ${triangulo.sequenciasNegativas.join(', ')}.`
              : 'Sem sequência repetida no Triângulo da Vida.'}</Nota>
          </Card>

          {footer}
        </Page>
      )}
    </>
  );
}
