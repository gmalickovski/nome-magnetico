/**
 * Gera PDFs reais de exemplo (fictícios) do Nome Social, Nome Artístico, Nome do Bebê e do PDF gratuito
 * para as prévias da landing (public/landing/pdf/*.webp).
 * Uso: NM_PDF_OUT=<pasta> npx tsx scripts/generate-landing-pdf-previews.mts
 * Com NM_PDF_WEBP=1, também converte as páginas da tabela PAGES em public/landing/pdf/*.webp (precisa do pdftoppm).
 * Fixtures copiadas dos testes oficiais dos PDFs (nome-artistico-pdf.test.ts e nome-bebe-chat-pdf.test.ts).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import React from 'react';
import { renderToBuffer } from '@react-pdf/renderer';
import { NomeArtisticoPDF } from '../src/frontend/components/pdf/NomeArtisticoPDF.tsx';
import { NomeBebeChatPDF } from '../src/frontend/components/pdf/NomeBebeChatPDF.tsx';
import { gerarNomesBebe } from '../src/backend/numerology/products/nome-bebe-chat/index.ts';
import { NomeSocialPDF } from '../src/frontend/components/pdf/NomeSocialPDF.tsx';
import { PDF_TOC_ANCHOR_IDS, renderProductPdfBuffer } from '../src/frontend/components/pdf/shared/pdfDynamicRender.ts';
import { buildFreeLeadAnalysisRecord, renderFreeLeadPdfBase64 } from '../src/backend/public-free-analysis/generate-free-lead-pdf.ts';

process.env.SCORE_VERSION = 'v3';
const OUT = process.env.NM_PDF_OUT ?? 'tmp-pdf';
mkdirSync(OUT, { recursive: true });

const artisticAnalysisFixture = {
  id: 'art-analysis-1',
  user_id: 'art-user-1',
  nome_completo: 'Larissa Macedo Machado',
  data_nascimento: '1993-03-30',
  product_type: 'nome_social',
  nome_harmonizado: 'Luna Vale',
  versao_score: 'v3',
  score_v3: 90,
  status: 'complete',
  created_at: '2026-11-22T12:00:00Z',
  frequencias_numeros: {
    selectedNomeSocial: 'Luna Vale',
    ranking: {
      nomeNascimento: 'Larissa Macedo Machado',
      dataNascimento: '30/03/1993',
      melhorNome: { nomeCompleto: 'Luna Vale' },
    },
    perfilChat: {
      motivo: 'artistico',
      areaArtistica: 'cantor',
      detalheArtistico: ['pop'],
      generoPersona: 'feminino',
      imagemArtistica: ['marcante'],
      tipoNomeArtistico: 'ambos',
    },
    nomesArtisticos: {
      escolhido: 'Luna Vale',
      novos: [
        {
          nome: 'Luna Vale',
          nota: 90,
          expressao: 3,
          afinidade: 1,
          explicacao: 'Curto, sonoro e fácil de lembrar para o palco.',
          tecnica: 'ia',
          secao: 'novo',
        },
        {
          nome: 'Aurora Lis',
          nota: 87,
          expressao: 6,
          afinidade: 0.9,
          explicacao: 'Voz acolhedora e conexão imediata com o público.',
          tecnica: 'banco',
          secao: 'novo',
        },
      ],
      proximos: [
        {
          nome: 'Lari Macedo',
          nota: 81,
          expressao: 11,
          afinidade: 0.9,
          explicacao: 'Mantém o apelido e o sobrenome da família.',
          tecnica: 'apelido_sobrenome',
          secao: 'proximo',
        },
        {
          nome: 'Lari Machado',
          nota: 74,
          expressao: 1,
          afinidade: 0.7,
          explicacao: 'Direto, com presença forte.',
          tecnica: 'apelido_sobrenome',
          secao: 'proximo',
        },
      ],
    },
  },
};


const realMotorPrevista = gerarNomesBebe({
  sobrenomes: ['Silva'],
  data: '15/06/2027',
  modoData: 'janela',
  sexo: 'menina',
  estilos: ['classico'],
  nomesPais: ['Laura'],
});
const escolhidoReal = realMotorPrevista.sugestoes[0]!;
const seusNomesComBloqueio = [
  ...(realMotorPrevista.seusNomes.map((s) => ({
    nome: s.nomeCompleto,
    nota: s.score,
    expressao: s.expressao,
    bloqueios: s.bloqueios.length > 0 ? s.bloqueios.map((b) => b.codigo) : ['555'],
    diasBons: s.diasBons,
    diasTotal: s.diasTotal,
    grupo: 'seu' as const,
  }))),
];

const fixtureMeninaPrevista = {
  id: 'bebe-1',
  user_id: 'u-1',
  nome_completo: escolhidoReal.nomeCompleto,
  data_nascimento: '2027-06-15',
  product_type: 'nome_social',
  status: 'complete',
  frequencias_numeros: {
    selectedNomeSocial: escolhidoReal.nomeCompleto,
    perfilChat: {
      motivo: 'bebe',
      bebeMae: 'Mariana Silva',
      bebePai: 'Rafael Costa',
      bebeSituacao: 'nao_nasceu',
      bebeDataTipo: 'prevista',
      bebeSexo: 'menina',
      bebeData: '15/06/2027',
      bebeSobrenomes: ['Silva'],
      bebeNomesPais: ['Laura'],
    },
    nomesBebe: {
      escolhido: escolhidoReal.nomeCompleto,
      seusNomes: seusNomesComBloqueio,
      sugestoes: realMotorPrevista.sugestoes.map((s) => ({
        nome: s.nomeCompleto,
        nota: s.score,
        expressao: s.expressao,
        bloqueios: s.bloqueios.map((b) => b.codigo),
        diasBons: s.diasBons,
        diasTotal: s.diasTotal,
        grupo: s.grupo === 'seu' ? 'menina' : s.grupo,
      })),
      janela: realMotorPrevista.janela,
    },
  },
};


const art = await renderToBuffer(
  React.createElement(NomeArtisticoPDF, {
    analysis: artisticAnalysisFixture as any,
    magneticNames: [],
    userName: 'Larissa',
  }) as any,
);
writeFileSync(`${OUT}/artistico.pdf`, art);

const bebe = await renderToBuffer(
  React.createElement(NomeBebeChatPDF, {
    analysis: fixtureMeninaPrevista as any,
    magneticNames: [],
    userName: 'Mariana',
  }) as any,
);
writeFileSync(`${OUT}/bebe.pdf`, bebe);

const socialNascimento = 'Alexandra Mendes Vale';
// Variação sem bloqueio, nota 77 e compatibilidade favorável (Destino 8).
const socialEscolhido = 'Aléxandra M. Vale';
const social = await renderProductPdfBuffer(NomeSocialPDF, {
  analysis: {
    id: 'social-1',
    user_id: 'social-user-1',
    nome_completo: socialNascimento,
    data_nascimento: '1990-02-14',
    created_at: '2026-12-01T12:00:00Z',
    nome_harmonizado: socialEscolhido,
    product_type: 'nome_social',
    status: 'complete',
    score_version: 'v3',
    frequencias_numeros: {
      selectedNomeSocial: socialEscolhido,
      ranking: {
        nomeNascimento: socialNascimento,
        dataNascimento: '14/02/1990',
        melhorNome: { nomeCompleto: socialEscolhido },
        nomesCandidatos: [
          { nomeCompleto: socialEscolhido, origemSugerida: 'ia' },
          { nomeCompleto: 'Alexândra M. Vale', origemSugerida: 'ia' },
          { nomeCompleto: 'Aléxandra Vále', origemSugerida: 'ia' },
        ],
      },
    },
  } as any,
  magneticNames: [],
  userName: 'Alexandra',
} as any, PDF_TOC_ANCHOR_IDS.nome_social);
writeFileSync(`${OUT}/social.pdf`, social);

const { record: freeRecord } = buildFreeLeadAnalysisRecord({
  nomeCompleto: 'Alexandra Mendes Vale',
  dataNascimentoPt: '14/02/1990',
  dataNascimentoDb: '1990-02-14',
  createdAt: '2026-12-01T12:00:00.000Z',
});
writeFileSync(`${OUT}/free.pdf`, Buffer.from(await renderFreeLeadPdfBase64(freeRecord, 'Alexandra'), 'base64'));

/** Página do PDF usada em cada prévia (confira com pdftotext se os templates mudarem). A ordem segue as legendas de PdfFlipScene e FreePdfPreviewScene. */
const PAGES: Record<string, number[]> = {
  social: [1, 4, 10, 18], // Capa, Resumo em 1 página, Triângulo da Vida, Seu nome novo
  artistico: [1, 3, 4, 8], // Capa, Resumo em 1 página, Parte 1 · Seu perfil artístico, Triângulo da Vida
  bebe: [1, 3, 6, 14], // Capa, Carta aos pais, Parte 2 · Janela de Datas, Parte 4 · Crescer juntos
  free: [1, 3, 5], // Capa, Seu mapa em 1 página, Parte 1 · Você hoje
};
if (process.env.NM_PDF_WEBP === '1') {
  mkdirSync('public/landing/pdf', { recursive: true });
  for (const [tema, paginas] of Object.entries(PAGES)) {
    for (const [i, pagina] of paginas.entries()) {
      const base = `${OUT}/${tema}-p${pagina}`;
      const r = spawnSync('pdftoppm', ['-r', '160', '-f', String(pagina), '-l', String(pagina), '-png', '-singlefile', `${OUT}/${tema}.pdf`, base]);
      if (r.status !== 0) throw new Error(String(r.stderr));
      await sharp(readFileSync(`${base}.png`))
        .resize({ width: 909, height: 1286, fit: 'fill' })
        .webp({ quality: 82 })
        .toFile(`public/landing/pdf/${tema}-${i + 1}.webp`);
    }
  }
}
console.log('OK', OUT);
