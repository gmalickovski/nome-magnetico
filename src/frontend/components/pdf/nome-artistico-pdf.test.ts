import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChatArtisticPanel } from '../app/chat/ChatArtisticPanel';
import { HarmonySuggestionCard } from '../landing/ProductResultFrame';
import { mapCandidateToHarmonySuggestion } from '../app/chat/harmony-suggestion-mapper';
import { afinidadeExpressaoArea } from '../../../backend/numerology/products/nome-artistico/afinidade-area';
import { avaliarCandidatoLivre } from '../../../backend/numerology/products/shared/avaliar-candidato';
import { montarLeituraNomeArtistico, montarMapaArtistico } from '../../../shared/interactive-engine/ramos/artistico-mapa';
import { renderToBuffer } from '@react-pdf/renderer';
import { writeFileSync, mkdtempSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { gerarNomesArtisticos } from '../../../backend/numerology/products/nome-artistico';
import { avaliarNome } from '../../../backend/numerology/score';
import { calcularExpressao } from '../../../backend/numerology/numbers';
import { mapArtisticNamesToCandidates } from '../app/chat/artistic-suggestions-client';
import { NomeArtisticoPDF } from './NomeArtisticoPDF.tsx';
import { assertPdfOfflineHarnessReady } from './shared/pdfOfflinePrerequisites.ts';

const FORBIDDEN_SNIPPETS = [
  'motor v3',
  'motor v4',
  'regra n5',
  'regras ocultas',
  ' pts',
  'n4 ·',
  'n5 ·',
  '(n4)',
  '(n5)',
  'incompatível',
  'incompativel',
  'radiestesia',
  'pêndulo',
  'pendulo',
];

function pdfToText(buf: Buffer): string {
  const dir = mkdtempSync(join(tmpdir(), 'nm-art-pdf-'));
  const path = join(dir, 'art.pdf');
  writeFileSync(path, buf);
  const run = spawnSync('pdftotext', [path, '-'], { encoding: 'utf8', timeout: 60_000 });
  try {
    unlinkSync(path);
  } catch {
    /* ignore */
  }
  assert.equal(run.status, 0, 'pdftotext deve estar disponível (poppler-utils)');
  return run.stdout;
}

describe('DEV-329 · NomeArtisticoPDF', () => {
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

  it('renderiza NomeArtisticoPDF para buffer PDF válido', async () => {
    const buf = await renderToBuffer(
      React.createElement(NomeArtisticoPDF, {
        analysis: artisticAnalysisFixture as any,
        magneticNames: [],
        userName: 'Larissa',
      }) as any,
    );
    assert.ok(buf.length > 2000);
    assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-');
  });

  it('gera PDF completo, contém conteúdo esperado e nenhum termo proibido', async () => {
    assertPdfOfflineHarnessReady();
    const buf = await renderToBuffer(
      React.createElement(NomeArtisticoPDF, {
        analysis: artisticAnalysisFixture as any,
        magneticNames: [],
        userName: 'Larissa',
      }) as any,
    );
    const dir = mkdtempSync(join(tmpdir(), 'nm-art-info-'));
    const path = join(dir, 'art.pdf');
    writeFileSync(path, buf);
    const info = spawnSync('pdfinfo', [path], { encoding: 'utf8', timeout: 30_000 });
    try {
      unlinkSync(path);
    } catch {
      /* ignore */
    }
    assert.equal(info.status, 0);
    const pagesMatch = info.stdout.match(/Pages:\s+(\d+)/);
    assert.ok(Number(pagesMatch?.[1]) >= 8, 'PDF artístico com as 5 partes (DEV-359)');

    const text = pdfToText(buf);
    assert.equal((text.match(/Como\s+chegamos a este nome/g) ?? []).length, 2);
    assert.match(text, /A afinidade orienta a ordem das sugestões/i);
    assert.match(text.split('\f').filter(page => page.trim()).at(-1) ?? '', /Consulte o Triângulo da Vida do nome em análise/);
    assert.match(text, /Triângulos? Pessoal/);
    assert.match(text, /Fases da carreira/);
    const folhas = text.split('\f').map((p) => p.replace(/\s+/g, ' '));
    const autografo = folhas.find((page) => page.includes('Isso vale para autógrafos.'));
    assert.ok(autografo);
    assert.match(autografo, /conjunto visualmente equilibrado.*Em capas e redes, mantenha a mesma grafia/);
    assert.doesNotMatch(folhas.find((page) => page.includes('Assinatura de e-mail')) ?? '', /conjunto visualmente equilibrado/);
    const corrido = text.replace(/\s+/g, ' ');
    assert.match(corrido, /no Triângulo da Vida.*?reúne as letras do nome artístico.*?L U N A V A L E.*?O Mago · Vontade e Iniciativa/i);

    assert.doesNotMatch(text, /\bo homem\b|cantor ou cantora/i);
    const lower = text.toLowerCase();

    for (const forbidden of FORBIDDEN_SNIPPETS) {
      assert.equal(
        lower.includes(forbidden),
        false,
        `Termo proibido encontrado no PDF artístico: "${forbidden}"`,
      );
    }

    assert.match(text, /LUNA VALE/);
    assert.match(text, /Larissa Macedo Machado/);
    assert.match(text, /Parte 1/);
    assert.match(text, /Parte 2/);
    assert.match(text, /Parte 3/);
    assert.match(text, /Escolhido/);
    // DEV-359: o nome artístico não é harmonização do nome civil.
    assert.match(text, /Seu perfil artístico/);
    assert.match(text, /O nome em detalhe/);
    assert.doesNotMatch(text, /O que muda para você|Antes e depois|Estrela comparativa|Sua essência/);
    assert.match(text, /INPI/);
    assert.match(text, /nome civil/i);
  });
});

it('revalida opções artísticas por nome e descarta uma opção legada que não passa no motor', async () => {
  assertPdfOfflineHarnessReady();
  const data = '14/02/1990';
  const nomeNascimento = 'Tália do Vale Inventado';
  const perfil = { sobrenomesExcluidos: ['Vale'], motivo: 'artistico', tipoNomeArtistico: 'ambos', areaArtistica: 'cantor', generoPersona: 'feminino' };
  const opcoes = gerarNomesArtisticos({ nomeNascimento, dataNascimento: data, perfil });
  assert.ok(opcoes.proximos.length > 0);
  const chat = mapArtisticNamesToCandidates({ proximos: opcoes.proximos.map(c => ({ ...c })) });
  assert.deepEqual(chat.map(c => c.nome), opcoes.proximos.map(c => c.nomeCompleto));
  assert.ok(chat.every(c => !/vale/i.test(c.nome.normalize('NFD').replace(/\p{M}/gu, ''))));
  assert.equal(opcoes.novos.length, 3);
  const parte4 = (text: string) => text.split('\f').find((page) => /Próximos e totalmente novos|Próximos do seu nome/.test(page)) ?? '';
  const render = async (escolhido: string, proximos: unknown[], novos: unknown[]) => pdfToText(await renderToBuffer(
    React.createElement(NomeArtisticoPDF, {
      analysis: {
        nome_completo: nomeNascimento, data_nascimento: '1990-02-14', product_type: 'nome_social',
        nome_harmonizado: escolhido, created_at: '2026-12-07T12:00:00Z',
        frequencias_numeros: { perfilChat: perfil, nomesArtisticos: { escolhido, proximos, novos } },
      } as any,
      magneticNames: [],
    }) as any,
  ));

  const real = opcoes.novos[0]!;
  const item = (s: typeof real) => ({ nome: s.nomeCompleto, nota: s.score, expressao: s.expressao, afinidade: s.afinidade });
  const completo = await render(real.nomeCompleto, opcoes.proximos.map(s => ({ ...item(s), tecnica: s.tecnica })), opcoes.novos.map(item));
  const realPdf = parte4(completo);
  assert.match(completo, /Técnica:/);
  const kit = completo.split('\f').find(page => page.includes('Cartão para compartilhar'));
  assert.ok(kit?.includes(real.nomeCompleto));
  assert.match(kit!, /Bio curta/);
  assert.match(kit!, /Assinatura de e-mail/);
  assert.doesNotMatch(realPdf, /\bo homem\b|cantor ou cantora/i);
  for (const candidato of [...opcoes.novos, ...opcoes.proximos]) {
    assert.ok(realPdf.includes(candidato.nomeCompleto));
  }

  // Caso negativo intencional: o payload antigo não é considerado uma resposta válida do motor.
  const escolhido = 'Tália Luar';
  const antigo = parte4(await render(escolhido, opcoes.proximos.map(item), [
    { nome: escolhido, nota: 90, expressao: 3, afinidade: 1 }, { nome: 'Aurora Lis', nota: 87, expressao: 6 },
  ])).replace(/\s+/g, ' ');
  assert.match(antigo, new RegExp(`Tália Luar.*?${avaliarNome(escolhido, data).score_v3}.*?Expressão ${calcularExpressao(escolhido)}`));
  assert.doesNotMatch(antigo, /Técnica:/);
  assert.doesNotMatch(antigo, /Aurora Lis|90 ·|Expressão 3 · maior afinidade/);
});

it('DEV-505: afere nota 78, relação neutra com Destino e boa afinidade com a área em chat e PDF', async () => {
  assertPdfOfflineHarnessReady();
  const nome = 'Guy';
  const data = '14/02/1989'; // Data fictícia, distinta da usada no relatório.
  const perfil = { motivo: 'artistico', areaArtistica: 'cantor' };
  const resultado = avaliarCandidatoLivre(nome, data);
  const afinidade = afinidadeExpressaoArea(resultado.expressao, perfil.areaArtistica);
  assert.equal(resultado.score, 78);
  assert.equal(resultado.expressao, 1);
  assert.equal(resultado.compatibilidade, 'neutro');
  assert.equal(afinidade, 0.7);
  const [candidato] = mapArtisticNamesToCandidates({ proximos: [{ ...resultado, secao: 'proximo', afinidade }] });
  const card = renderToStaticMarkup(React.createElement(HarmonySuggestionCard, { c: mapCandidateToHarmonySuggestion(candidato!), stagger: false, delayIndex: 0 }));
  // O mapeamento textual anterior lia "favor" dentro de "desfavoravel".
  assert.equal(mapCandidateToHarmonySuggestion({ ...candidato!, compatibilidade: 'desfavoravel' }).rotuloCompatibilidade,
    'Tensão Vibracional com o seu Destino');
  const leitura = montarLeituraNomeArtistico(nome, data, perfil)!;
  assert.equal(leitura.nota, 78);
  const painel = renderToStaticMarkup(React.createElement(ChatArtisticPanel, { mapa: montarMapaArtistico(perfil), selecionado: leitura }));
  for (const html of [card, painel]) {
    assert.match(html, /Boa afinidade com a área/);
    assert.match(html, /Relação neutra com o seu Destino/);
    assert.match(html, /78/);
  }

  const pdfText = pdfToText(await renderToBuffer(React.createElement(NomeArtisticoPDF, {
    analysis: {
      nome_completo: 'Cláudio Monte Vale', data_nascimento: '1989-02-14', product_type: 'nome_social',
      nome_harmonizado: nome, created_at: '2026-12-07T12:00:00Z',
      frequencias_numeros: { perfilChat: perfil, nomesArtisticos: { escolhido: nome, proximos: [], novos: [] } },
    } as any,
  }) as any));
  const dataPage = pdfText.split('\f').find(pagina => pagina.includes('O nome e a sua data'));
  assert.match(dataPage ?? '', /Nome avaliado/);
  assert.match(dataPage ?? '', /Veja o significado do Destino na estrela do nome/);
  const texto = pdfText.replace(/\s+/g, ' ');
  assert.match(texto, /NOTA DO NOME 78/);
  assert.match(texto.replace(/\s+/g, ''), /AFINIDADECOMAÁREA·REFERÊNCIADOMÉTODOBoaafinidade/);
  assert.match(texto, /Expressão 1 · Relação neutra com o seu Destino/);
  assert.doesNotMatch(texto, /Guy não apresenta bloqueios nos triângulos e combina com a sua data/i);
});


it('DEV-505: PDF usa blocos reais sem prometer disponibilidade do nome', async () => {
  assertPdfOfflineHarnessReady();
  const nome = 'Lua Brisa';
  const data = '03/03/1993';
  const resultado = avaliarCandidatoLivre(nome, data);
  const texto = pdfToText(await renderToBuffer(React.createElement(NomeArtisticoPDF, {
    analysis: {
      nome_completo: 'Cláudio Monte Vale', data_nascimento: '1993-03-03', product_type: 'nome_social',
      nome_harmonizado: nome, created_at: '2026-12-07T12:00:00Z',
      frequencias_numeros: {
        perfilChat: { motivo: 'artistico', areaArtistica: 'cantor', tipoNomeArtistico: 'proximo', outrosUsos: ['redes_sociais', 'documentos'] },
        nomesArtisticos: { escolhido: nome, proximos: [], novos: [] },
      },
    } as any,
  }) as any));
  const paginas = texto.split('\f').map((pagina) => pagina.replace(/\s+/g, ' '));
  const compacto = (v: string) => v.replace(/\s+/g, '').toLowerCase();
  const temSequencias = (p: string) => compacto(p).includes('sequênciasquepedematenção') && compacto(p).includes('débitoskármicos');
  const complementares = paginas.find(temSequencias);
  assert.ok(complementares);
  assert.match(compacto(complementares), /débitoskármicos.*liçõeskármicas.*tendênciasocultas/);
  assert.ok(complementares.includes(resultado.bloqueios.find((b) => b.triangulos.includes('vida'))!.codigo));
  for (const l of resultado.licoesCarmicas) assert.ok(complementares.includes(l.titulo.replace(/^Lição Kármica /, '')));
  assert.equal(paginas.filter(temSequencias).length, 1);
  const kit = paginas.find((pagina) => pagina.includes('Identificador para conferir nas redes'));
  assert.ok(kit);
  assert.match(kit, /@luabrisa.*Nenhuma disponibilidade foi verificada/);
  assert.match(kit, /Cartão para compartilhar/);
  assert.match(paginas.join(' '), /Onde usar: Redes sociais · Documentos/);
});

it('DEV-505: omite imagem não respondida e distingue opções com mesma Expressão pela técnica salva', async () => {
  assertPdfOfflineHarnessReady();
  const civil = 'Ana Vale Silva';
  const perfil = { motivo: 'artistico', tipoNomeArtistico: 'proximo', areaArtistica: 'cantor' };
  const opcoes = gerarNomesArtisticos({ nomeNascimento: civil, dataNascimento: '14/02/1990', perfil });
  const proximos = opcoes.proximos.filter(({ nomeCompleto }) => ['Vale', 'Wale'].includes(nomeCompleto));
  assert.deepEqual(proximos.map(({ expressao, tecnica }) => [expressao, tecnica]), [[6, 'prenome'], [6, 'grafia']]);
  const text = pdfToText(await renderToBuffer(React.createElement(NomeArtisticoPDF, {
    analysis: {
      nome_completo: civil, data_nascimento: '1990-02-14', product_type: 'nome_social',
      nome_harmonizado: 'Vale', created_at: '2026-12-07T12:00:00Z',
      frequencias_numeros: { perfilChat: perfil, nomesArtisticos: {
        escolhido: 'Vale', proximos: proximos.map(({ nomeCompleto, tecnica, expressao, score }) => ({
          nome: nomeCompleto, nota: score, expressao, tecnica, secao: 'proximo',
        })), novos: [],
      } },
    } as any,
  }) as any));
  const paginas = text.split('\f').map(p => p.replace(/\s+/g, ' '));
  const resumo = paginas.find(p => p.includes('O nome escolhido para o palco'));
  assert.ok(resumo);
  assert.doesNotMatch(resumo, /\bautêntica\b|com imagem/i);
  const ficha = paginas.find(p => p.includes('O artista por trás do nome'));
  assert.ok(ficha);
  assert.doesNotMatch(ficha, /\bImagem\b/i);
  const parte4 = paginas.find(p => p.includes('Prenome isolado'));
  assert.ok(parte4);
  assert.match(parte4, /Vale.{0,70}Técnica: Prenome isolado/);
  assert.match(parte4, /Wale.{0,70}Técnica: Grafia artística/);
  assert.equal((parte4.match(/Referência do método: Expressão 6/g) ?? []).length, 2);
});
