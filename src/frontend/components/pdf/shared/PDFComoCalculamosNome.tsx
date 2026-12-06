import type { ReactNode } from 'react';
import { Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { calcularValor, extrairLetras } from '../../../../backend/numerology/core';
import type { CincoNumeros } from '../../../../backend/numerology/numbers';
import type { DescontoRegra } from '../../../../backend/numerology/score';
import type { Triangulo } from '../../../../backend/numerology/triangle';
import { BODY_FONT, BODY_FONT_BOLD } from './PDFFonts';
import { PDFPageHeader } from './PDFPageHeader';
import { PDFSectionAnchor } from './PDFSectionAnchor';

import { CALCULO_NOME_ID, CALCULO_NOME_TITLE } from './pdfTocCatalog';

const NUMEROS = [
  ['expressao', 'Expressão', 'todas as letras'],
  ['motivacao', 'Motivação', 'vogais'],
  ['impressao', 'Impressão', 'consoantes'],
  ['destino', 'Destino', 'data de nascimento'],
  ['missao', 'Missão', 'Destino + Expressão'],
] as const;

const CATEGORIAS = [
  ['sequencias_vida', 'Sequências no Triângulo da Vida'],
  ['compatibilidade', 'Tensão entre Expressão e Destino'],
  ['debitos', 'Débitos kármicos'],
  ['tendencias_ocultas', 'Tendências ocultas'],
  ['licoes_carmicas', 'Lições kármicas'],
] as const;

const styles = StyleSheet.create({
  page: { padding: 38, fontFamily: BODY_FONT, fontSize: 9, color: '#292524', lineHeight: 1.45 },
  title: { fontFamily: BODY_FONT_BOLD, fontSize: 21, lineHeight: 1.2, color: '#292524', marginBottom: 7 },
  heading: { fontFamily: BODY_FONT_BOLD, marginTop: 10, marginBottom: 3, fontSize: 11, lineHeight: 1.3 },
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: 38, padding: 2, textAlign: 'center', backgroundColor: '#f5f1e8', margin: 2 },
  strong: { fontFamily: BODY_FONT_BOLD },
  triangle: { textAlign: 'center', fontSize: 8 },
});

export function PDFComoCalculamosNome({
  nome, numeros, triangulo, nota, descontos, referencia, children,
}: {
  nome: string;
  numeros: CincoNumeros;
  triangulo: Triangulo;
  nota: number | null;
  descontos?: readonly DescontoRegra[];
  referencia?: string;
  children?: ReactNode;
}) {
  const letras = extrairLetras(nome).map((letra) => {
    const valor = calcularValor(letra);
    const base = letra.normalize('NFD').replace(/\p{M}|['’]/gu, '');
    return { letra, valor, ajuste: valor - calcularValor(base) };
  }).filter(({ valor }) => valor > 0);
  const soma = letras.reduce((total, { valor }) => total + valor, 0);
  const linhas = triangulo.linhas.slice(-7);
  const grupos = CATEGORIAS.map(([categoria, rotulo]) => {
    const pontos = descontos?.filter((item) => item.categoria === categoria)
      .reduce((total, item) => total + (item.codigo === 'TETO' ? -item.pontos : item.pontos), 0) ?? 0;
    return { rotulo, pontos };
  });
  const totalDescontos = grupos.reduce((total, { pontos }) => total + pontos, 0);

  return (
    <Page size="A4" style={styles.page}>
      <PDFSectionAnchor id={CALCULO_NOME_ID} bookmark={{ title: CALCULO_NOME_TITLE, fit: true }} />
      <PDFPageHeader subtitle="Cálculo do nome" />
      <Text style={styles.title}>{CALCULO_NOME_TITLE}</Text>
      <Text>{nome}</Text>

      <Text style={styles.heading}>Letra por letra</Text>
      <Text>Os valores incluem o efeito dos acentos e apóstrofos. Soma antes da redução: {soma}.</Text>
      <View style={styles.row}>
        {letras.map(({ letra, valor, ajuste }, i) => (
          <View key={i} style={styles.cell} wrap={false}>
            <Text style={styles.strong}>{letra}</Text>
            <Text>{valor}{ajuste > 0 ? ` (+${ajuste})` : ''}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.heading}>De onde vêm os cinco números</Text>
      {NUMEROS.map(([chave, rotulo, origem]) => (
        <Text key={chave}>{rotulo} {numeros[chave] || '—'} · {origem}</Text>
      ))}

      <Text style={styles.heading}>Triângulo da Vida</Text>
      <Text>Os valores das letras são somados de dois em dois para formar cada nova linha.</Text>
      {triangulo.linhas.length > linhas.length && <Text>Miniatura das últimas {linhas.length} linhas.</Text>}
      {linhas.map((linha, i) => <Text key={i} style={styles.triangle}>{linha.join('   ')}</Text>)}
      <Text>{triangulo.sequenciasNegativas.length
        ? `Sequências repetidas: ${triangulo.sequenciasNegativas.join(', ')}.`
        : 'Sem sequência repetida no Triângulo da Vida.'}</Text>

      <Text style={styles.heading}>Como a nota é formada</Text>
      <Text>{nota == null ? 'Nota indisponível nesta análise.' : `Nota do nome: ${nota} de 100.`}</Text>
      {descontos ? (
        <>
          <Text>A conta parte de 100 e aplica os descontos abaixo.</Text>
          {grupos.map(({ rotulo, pontos }) => <Text key={rotulo}>{rotulo} · {pontos} pontos</Text>)}
          {nota != null && nota > 100 - totalDescontos && <Text>O cálculo aplica um piso à nota.</Text>}
        </>
      ) : <Text>O detalhamento por categoria não está disponível para esta nota.</Text>}
      {referencia && <><Text style={styles.heading}>Referência do método</Text><Text>{referencia}</Text></>}
      {children}
    </Page>
  );
}
