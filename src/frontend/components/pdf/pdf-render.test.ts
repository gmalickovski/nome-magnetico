import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import React from 'react';
import { Document, Page, renderToBuffer } from '@react-pdf/renderer';
import { NomeAtualPDF } from './NomeAtualPDF.tsx';
import { NomeSocialPDF } from './NomeSocialPDF.tsx';
import { calcularValor, extrairLetras } from '../../../backend/numerology/core';
import { calcularCincoNumeros } from '../../../backend/numerology/numbers';
import { avaliarNome } from '../../../backend/numerology/score';
import { calcularTrianguloVida } from '../../../backend/numerology/triangle';
import { PDFCalendarioDias } from './shared/PDFCalendarioDias';
import { TrianguloPiramideInline } from './shared/PDFMarkdownRenderer';
import { PDFComoCalculamosNome } from './shared/PDFComoCalculamosNome';
import { PDFTriangleDetailsBlock } from './shared/PDFTriangleDetailsBlock.tsx';

function assertCalculationPage(pdf: Buffer, name: string) {
  const result = spawnSync('pdftotext', ['-', '-'], { input: pdf, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const pages = result.stdout.split('\f');
  assert.equal(pages.filter((page) => /Como\s+chegamos a este nome/.test(page)).length, 2);
  const detail = pages.find((page) => /letra por letra/i.test(page));
  assert.ok(detail?.includes(name));
  assert.match(detail, /De onde vêm os cinco números/i);
  assert.match(pages.filter(page => page.trim()).at(-1) ?? '', /Consulte o Triângulo da Vida do nome em análise/);
}

describe('PDF Render Tests (DEV-192)', () => {
  const baseAnalysis = {
    id: 'test-analysis-123',
    user_id: 'test-user-456',
    nome_completo: 'Guilherme Malickovski Correa',
    data_nascimento: '1990-02-14',
    nome_harmonizado: 'Guilherme Málickovski',
    expressao_harmonizada: 95,
    analise_texto: '## 1. Introdução\nTexto de teste para validação de PDF.\n## Conclusão\nFinalização do teste.',
    versao_score: 'v3',
    score_v3: 66,
    nivel_score_v3: 'N3',
    status: 'complete',
    created_at: '2026-10-18T00:00:00Z',
  };

  const sampleMagneticNames = [
    {
      id: 'mn-1',
      analysis_id: 'test-analysis-123',
      nome_proposto: 'Guilherme Málickovski',
      score: 95,
      score_v3: 95,
      nivel_v3: 'N5',
      origem: 'etapa_2',
      explicacao: 'Harmonização de alta potência',
    },
  ];

  it('renders NomeAtualPDF (Gratuito) successfully to valid PDF buffer', async () => {
    const element = React.createElement(NomeAtualPDF, {
      analysis: baseAnalysis as any,
      magneticNames: sampleMagneticNames as any,
      userName: 'Guilherme',
      upgradeOfferLabel: 'R$ 97,00',
    });

    const buffer = await renderToBuffer(element as any);
    assert.ok(buffer);
    assert.ok(buffer.length > 1000);
    // PDF header starts with %PDF-
    assert.equal(buffer.subarray(0, 5).toString('ascii'), '%PDF-');
    assertCalculationPage(buffer, baseAnalysis.nome_completo);
    const text = spawnSync('pdftotext', ['-', '-'], { input: buffer, encoding: 'utf8' });
    assert.equal(text.status, 0, text.stderr);
    assert.doesNotMatch(text.stdout, /\bAnexos\b|Triângulo (?:Pessoal|Social|do Destino)/i);
  });

  it('renders NomeSocialPDF successfully to valid PDF buffer under v3', async () => {
    const element = React.createElement(NomeSocialPDF, {
      analysis: { ...baseAnalysis, frequencias_numeros: { selectedNomeSocial: 'Guilherme Málickovski' } } as any,
      magneticNames: sampleMagneticNames as any,
      userName: 'Guilherme',
    });

    const buffer = await renderToBuffer(element as any);
    assert.ok(buffer);
    assert.ok(buffer.length > 1000);
    assert.equal(buffer.subarray(0, 5).toString('ascii'), '%PDF-');
    assertCalculationPage(buffer, 'Guilherme Málickovski');
  });

  it('renders NomeSocialPDF with fallback v1 analysis', async () => {
    const v1Analysis = {
      ...baseAnalysis,
      versao_score: 'v1',
      score_v3: undefined,
      nivel_score_v3: undefined,
    };

    const element = React.createElement(NomeSocialPDF, {
      analysis: v1Analysis as any,
      magneticNames: sampleMagneticNames as any,
      userName: 'Guilherme',
      selectedSocialName: 'Guilherme Málickovski',
    });

    const buffer = await renderToBuffer(element as any);
    assert.ok(buffer);
    assert.ok(buffer.length > 1000);
    assert.equal(buffer.subarray(0, 5).toString('ascii'), '%PDF-');
  });

  it('renderiza as somas e os cinco números de três nomes de referência', async () => {
    const scenarios = [['Antônio Araújo', 57], ['D’Angelo', 30], ['Luna Vale', 30]] as const;
    const date = '14/02/1990';
    const pages = scenarios.map(([nome]) => {
      const { score_v3, descontos } = avaliarNome(nome, date);
      return React.createElement(PDFComoCalculamosNome, {
        key: nome, nome, numeros: calcularCincoNumeros(nome, date),
        triangulo: calcularTrianguloVida(nome), nota: score_v3, descontos,
      });
    });
    const pdf = await renderToBuffer(React.createElement(Document, {}, ...pages));
    const result = spawnSync('pdftotext', ['-layout', '-', '-'], { input: pdf, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const pdfPages = result.stdout.split('\f').filter((page) => page.trim());
    assert.equal(pdfPages.length, scenarios.length * 2);
    const [nomeAcentuado] = scenarios[0];
    const posicao = extrairLetras(nomeAcentuado.toUpperCase()).indexOf('Ô');
    const [linhaBase, segundaLinha] = calcularTrianguloVida(nomeAcentuado).linhas;
    assert.equal(calcularValor('Ô'), 14);
    assert.equal(linhaBase[posicao], 5);
    assert.equal(segundaLinha[posicao], 1, '5 + 5 = 10, reduzido a 1');
    assert.match(pdfPages[0].replace(/\s+/g, ' '), /Em Antônio, o Ô vale 14 na tabela e vira 5 \(1 \+ 4\)\. Nas linhas seguintes, somamos os números vizinhos e reduzimos cada soma do mesmo jeito\./);
    assert.match(pdfPages[0], /Nota do nome: 65 de 100\./);
    assert.match(pdfPages[0], /Sequências no Triângulo da Vida +0 pontos/);
    assert.match(pdfPages[0], /Tensão vibracional +−18 pontos/);
    assert.match(pdfPages[0], /Tensão entre Expressão e Destino +−18 pontos/);
    assert.match(pdfPages[0], /Débitos kármicos +−8 pontos/);
    assert.match(pdfPages[0], /Tendências ocultas +−3 pontos/);
    assert.match(pdfPages[0], /Lições kármicas +−6 pontos/);
    assert.match(pdfPages[1], /1 +5 +4 +5 +5 +1 +7 +1 +2 +1 +8 +1 +7/);
    assert.match(pdfPages[1], /6 +9 +9 +1 +6 +8 +8 +3 +3 +9 +9 +8/);
    for (const [i, [nome, soma]] of scenarios.entries()) {
      const page = pdfPages[i * 2];
      assert.match(pdfPages[i * 2 + 1], /Somamos os números vizinhos e reduzimos cada soma/);
      assert.match(page.replace(/\s+/g, ' '), new RegExp(`Soma antes da redução: ${soma}`), nome);
      assert.match(page, /Expressão +Motivação\s+3 +todas as letras +4 +vogais/);
      assert.match(page, /Impressão +Destino\s+8 +consoantes +8 +data de nascimento/);
      assert.match(page, /Missão\s+11 +Destino \+ Expressão/);
    }
  });

  it('mantém triângulos curtos e longos inteiros em uma folha própria', async () => {
    const data = '14/02/1990';
    const nomeLongo = 'Maria Carolina Albuquerque Costa de Oliveira dos Santos Ferreira';
    const nomes = ['Li', 'Ana', nomeLongo];
    const colunas = extrairLetras(nomeLongo).length;
    const pages = nomes.map((nome) => React.createElement(PDFComoCalculamosNome, {
      key: nome, nome, numeros: calcularCincoNumeros(nome, data), triangulo: calcularTrianguloVida(nome), nota: null,
    }));
    const pdf = await renderToBuffer(React.createElement(Document, {}, ...pages));
    const result = spawnSync('pdftotext', ['-layout', '-', '-'], { input: pdf, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const pdfPages = result.stdout.split('\f').filter((page) => page.trim());
    const trianglePages = pdfPages.filter((page) => page.includes('Somamos os números vizinhos e reduzimos cada soma'));
    assert.equal(trianglePages.length, nomes.length);
    for (const trianglePage of trianglePages) {
      assert.match(trianglePage, /[Ss]equências? repetidas?/);
    }
    assert.equal(trianglePages.at(-1)?.match(/\b\d\b/g)?.length, colunas * (colunas + 1) / 2);
    const info = spawnSync('pdfinfo', ['-f', '1', '-l', String(pdfPages.length), '-'], { input: pdf, encoding: 'utf8' });
    assert.equal(info.status, 0, info.stderr);
    assert.match(info.stdout, /Page\s+2 size:\s+595\.28 x 841\.89 pts/);
    const ultimaFolha = new RegExp(`Page\\s+${pdfPages.length} size:\\s+(\\d+(?:\\.\\d+)?) x`);
    const larguraUltimaFolha = Number(info.stdout.match(ultimaFolha)?.[1]);
    // Células de 24 pt com intervalo de 1 pt e fonte interna de 15 pt.
    assert.ok((larguraUltimaFolha - 90) * 15 / (colunas * 25) >= 9);
  });

  it('encaixa um triângulo longo inteiro na largura do card', () => {
    const nome = 'Maria Carolina Albuquerque Costa de Oliveira dos Santos Ferreira';
    const data = calcularTrianguloVida(nome);
    const letras = extrairLetras(nome);
    const result = TrianguloPiramideInline({
      data, letras, label: '', cellSize: 14,
      papel: { celula: '#F4F0E6', texto: '#8A6A12', largura: 480 },
    });
    const svg = React.Children.toArray(result.props.children).find((child) =>
      React.isValidElement<{ viewBox?: string }>(child) && child.props.viewBox,
    );
    assert.ok(React.isValidElement<{ width: number; height: number; children: React.ReactNode }>(svg));
    assert.equal(svg.props.width, 480);
    assert.ok(svg.props.height <= 680);
    const [, , viewWidth, viewHeight] = svg.props.viewBox!.split(' ').map(Number);
    assert.equal(viewWidth, letras.length * 15, 'Mantém a geometria horizontal das células de 14 pt');
    assert.ok(Math.abs(svg.props.width / viewWidth - svg.props.height / viewHeight) < 1e-9);
    const paths = React.Children.toArray(svg.props.children).filter((child) =>
      React.isValidElement<{ d?: string }>(child) && child.props.d,
    );
    for (const path of paths) {
      assert.ok(React.isValidElement<{ d: string }>(path));
      const corners = /^M([\d.]+),([\d.]+)H[\d.]+Q([\d.]+),[^V]+V[\d.]+Q[\d.]+,([\d.]+)/.exec(path.props.d);
      assert.ok(corners);
      const [, startX, top, right, bottom] = corners.map(Number);
      assert.equal(right - (startX - 3), bottom - top, 'Cada célula deve ser quadrada');
    }
    const textCells = React.Children.toArray(svg.props.children).filter((child) =>
      React.isValidElement<{ textAnchor?: string }>(child) && child.props.textAnchor === 'middle',
    );
    const expectedCells = data.linhas.reduce((total, row) => total + row.length, letras.length);
    assert.equal(textCells.length, expectedCells);
  });

  it('mantém as datas reais na faixa do bebê quando a janela cruza o mês', async () => {
    const faixa = React.createElement(PDFCalendarioDias, {
      dias: [
        { data: '31/05/2027', status: 'bom' },
        { data: '01/06/2027', status: 'bom' },
        { data: '02/06/2027', status: 'atencao' },
      ],
      dataPrevista: '01/06/2027',
      corTexto: '#5C2D1E',
    });
    const pdf = await renderToBuffer(React.createElement(Document, {}, React.createElement(Page, { size: 'A4' }, faixa)));
    const result = spawnSync('pdftotext', ['-layout', '-', '-'], { input: pdf, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Maio 2027\s+Junho 2027/);
    assert.match(result.stdout, /\b31\b/);
    assert.match(result.stdout, /\b1\b/);
    assert.doesNotMatch(result.stdout, /[•✓]/);
    assert.match(result.stdout, /2\s*!/);
    assert.match(result.stdout, /Data prevista/);
  });

  it('PDFTriangleDetailsBlock ordena Pirâmide -> Bloqueios -> Arcanos', () => {
    const tree = PDFTriangleDetailsBlock({
      data: {
        tipo: 'vida',
        linhas: [[1, 1, 1], [2, 2], [4]],
        arcanoRegente: 1,
        sequenciasNegativas: ['111'],
        arcanosDePassagem: [11, 22],
        arcanoAtual: { numero: 11, periodo: '0-30', idadeInicio: 0, idadeFim: 30 },
      },
      triangulo: 'vida',
      pyramidLabel: 'TRIÂNGULO DA VIDA',
      cellSize: 12,
      letras: ['A', 'A', 'A'],
      bloqueiosTitle: 'Bloqueios do Triângulo da Vida',
      arcanosTitle: 'Arcanos do Triângulo da Vida',
      allBloqueios: [
        {
          codigo: '111',
          titulo: 'Iniciação',
          descricao: 'Teste',
          aspectoSaude: 'Teste saúde',
          triangulos: ['vida'],
        },
      ],
    }) as React.ReactElement<{ children: React.ReactNode[] }>;

    const children = React.Children.toArray(tree.props.children) as React.ReactElement[];
    assert.equal(children.length, 3);
    const fnName = (el: React.ReactElement) =>
      typeof el.type === 'function' ? el.type.name : String(el.type);
    assert.equal(fnName(children[0]), 'TrianguloPiramideInline');
    // children[1] é o View contendo título + BloqueiosBlock
    assert.match(JSON.stringify(children[1]), /Bloqueios do Triângulo da Vida/);
    assert.equal(fnName(children[2]), 'PDFArcanosBlock');
  });
});
