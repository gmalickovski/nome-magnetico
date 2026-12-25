import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToBuffer } from '@react-pdf/renderer';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { NomeBebeChatPDF } from './NomeBebeChatPDF.tsx';
import {
  gerarNomesBebe,
  analisarNomeRegistradoBebe,
  harmonizarNomeRegistradoBebe,
} from '../../../backend/numerology/products/nome-bebe-chat/index.ts';
import { assertPdfOfflineHarnessReady } from './shared/pdfOfflinePrerequisites.ts';
import { coresDoNome } from '../../../shared/nome-bebe/cores-nome.ts';

const FORBIDDEN_BABY_SNIPPETS = [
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
  '15 dias',
  '60 dias',
  '90 dias',
];

function inspectPdf(buf: Buffer): { text: string } {
  const dir = mkdtempSync(join(tmpdir(), 'nm-bebe-pdf-'));
  const path = join(dir, 'bebe.pdf');
  writeFileSync(path, buf);
  const info = spawnSync('pdfinfo', [path], { encoding: 'utf8', timeout: 30_000 });
  const run = spawnSync('pdftotext', [path, '-'], { encoding: 'utf8', timeout: 60_000 });
  rmSync(dir, { recursive: true, force: true });
  assert.equal(info.status, 0);
  assert.equal(run.status, 0);
  const pagesMatch = info.stdout.match(/Pages:\s+(\d+)/);
  const pageText = run.stdout.split('\f').filter((page) => page.trim());
  const calcPages = pageText.filter((page) => /letra por letra/i.test(page));
  assert.equal(calcPages.length, 1);
  assert.equal((run.stdout.match(/Como\s+chegamos a este nome/g) ?? []).length, 2);
  if (/Dias possíveis do parto/i.test(run.stdout)) {
    assert.match(calcPages[0], /Janela de Datas/);
    assert.match(calcPages[0], /consulte a tabela dos dias na Parte 2/i);
    assert.doesNotMatch(calcPages[0], /14 dias anteriores|Não prevê a data real/i);
    assert.doesNotMatch(calcPages[0], /Junho 2027/);
    assert.equal((run.stdout.match(/Junho 2027/g) ?? []).length, 1);
  }
  assert.equal(pageText.length, Number(pagesMatch?.[1]), 'nenhuma página sem texto');
  assert.match(pageText.at(-1) ?? '', /Consulte o Triângulo da Vida do nome em análise/);
  assert.ok(pageText.slice(2, -1).some(page => /Triângulos? Pessoal/i.test(page)));
  assert.ok(pageText.slice(2, -1).some(page => /Fases do crescimento/i.test(page)));
  return { text: run.stdout };
}

function assertCleanBabyText(text: string): void {
  const lower = text.toLowerCase();
  for (const s of FORBIDDEN_BABY_SNIPPETS) {
    assert.equal(lower.includes(s), false, `Termo proibido encontrado no PDF do bebê: "${s}"`);
  }
}

describe('DEV-330 · NomeBebeChatPDF', () => {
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

  it('menina + data prevista + 2 pais + bloqueio dos pais: gera o PDF com calendário dos dias e sem termos proibidos', async () => {
    assertPdfOfflineHarnessReady();
    const buf = await renderToBuffer(
      React.createElement(NomeBebeChatPDF, {
        analysis: fixtureMeninaPrevista as any,
        magneticNames: [],
        userName: 'Mariana',
      }) as any,
    );
    assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-');
    const { text } = inspectPdf(buf);
    assertCleanBabyText(text);
    assert.equal(escolhidoReal.grupo, 'menina');
    assert.ok(text.includes(escolhidoReal.nomeCompleto));
    assert.match(text.replace(/\s+/g, ' '), /compreensão e empatia pelo que os outros sentem \(9\)/);
    assert.match(text, /Tendências ocultas:/);
    assert.match(text, /Débitos cármicos \(cenário da data prevista\):/);
    assert.match(text, /Mariana/);
    assert.match(text, /Rafael/);
    assert.match(text, /Dias possíveis do parto/i);
    assert.match(text, /Laura Silva\s+Bloqueio na Vida: 444/);
    assert.doesNotMatch(text, /Bloqueio na Vida:.*(?:111|777)/);
    assert.match(text.replace(/\s+/g, ' '), /15\/06\/2027 e os 14 dias de cada lado. Cada célula usa dia, mês e ano/);
    assert.match(text.replace(/\s+/g, ' '), /Para este nome, um dia favorável exige nota 80 ou mais/);
    assert.match(text.replace(/\s+/g, ' '), /Sugestões do sistema exigem nota 80 ou mais/);
    assert.match(text, /Para guardar/);
    // DEV-359: calendário com dias reais, convivência à parte da estrela, arcano e arquétipo.
    assert.match(text, /Junho 2027/);
    assert.doesNotMatch(text, /\+14/);
    assert.match(text, /Os cinco números da estrela/i);
    assert.match(text, /à parte dos cinco\s+números da estrela/);
    assert.match(text, /Arcano regente/i);
    assert.match(text, /Arquétipo de /i);
    assert.match(text, /No campo das emoções/);
    // Anexos: triângulos complementares e fases, sempre com o texto para os pais.
    assert.match(text, /Fases do crescimento/i);
    assert.doesNotMatch(text, /depress|tentaç|ciclo doloroso|apetite|libido/i);
    assert.match(text, /O arcano e os números/i);
    assert.match(text, /vida íntima e afetiva/);
    const paginas = text.split('\f').map((p) => p.replace(/\s+/g, ' '));
    const comparativo = paginas.find((p) => p.includes('Bloqueio é uma sequência no Triângulo da Vida'));
    assert.ok(comparativo?.includes('Laura Silva'), 'o aviso fica na página dos nomes comparados');
    assert.match(comparativo!, /(?:Maior média na janela|Empate na média exibida)/i);
    assert.match(comparativo!, /Dias sem bloqueio não equivalem a dias favoráveis/i);
    assert.match(comparativo!, /Nota prevista/i);
    assert.match(comparativo!, /A nota da data prevista é a do dia central/i);
    assert.match(comparativo!, /Dias favoráveis/i);
    assert.match(comparativo!, /Média [\d,]+ · faixa [\d–]+/i);
    assert.match(comparativo!, /\d+ sem bloqueio/i);
    const visaoEmocional = paginas.find((p) => p.includes('No campo das emoções'));
    assert.ok(visaoEmocional && /Arquétipo de /i.test(visaoEmocional), 'arcano e arquétipo ocupam a mesma página');
    assert.equal((text.match(/Não prevê a data real nem orienta o parto/g) ?? []).length, 1);
    assert.match(paginas.filter(Boolean).at(-1) ?? '', /letra por letra/i);
    assert.match(text, /As cores de /i);
    assert.match(text, /Ideias para usar/i);
    // Nada interno na tela do cliente: fonte do material, método ou conta.
    assert.doesNotMatch(text, /\bcursos?\b|\baulas?\b|método|Dia natalício/i);
  });

  it('exibe ressalva verificada só no nome gerado, inclusive quando é o escolhido', async () => {
    const analysis = structuredClone(fixtureMeninaPrevista);
    const nomes = analysis.frequencias_numeros.nomesBebe;
    Object.assign(nomes.sugestoes[0]!, { aderenciaEstilo: 'fora' });
    if (nomes.seusNomes[0]) Object.assign(nomes.seusNomes[0], { aderenciaEstilo: 'parcial' });
    const buf = await renderToBuffer(React.createElement(NomeBebeChatPDF, {
      analysis: analysis as any, magneticNames: [], userName: 'Mariana',
    }) as any);
    const text = inspectPdf(buf).text.replace(/\s+/g, ' ');
    assert.match(text, /Fora do estilo escolhido/);
    assert.doesNotMatch(text, /Combina com parte dos estilos escolhidos/);
  });

  it('DEV-460: aviso usa a previsão salva, não a data legada ou o centro de outra janela', async () => {
    assertPdfOfflineHarnessReady();
    const analysis = {
      ...fixtureMeninaPrevista,
      data_nascimento: '2027-06-16',
      frequencias_numeros: {
        ...fixtureMeninaPrevista.frequencias_numeros,
        nomesBebe: {
          ...fixtureMeninaPrevista.frequencias_numeros.nomesBebe,
          janela: { dias: 29, centro: '19/06/2027' },
        },
      },
    };
    const { text } = inspectPdf(await renderToBuffer(
      React.createElement(NomeBebeChatPDF, { analysis: analysis as any, magneticNames: [], userName: 'Mariana' }) as any,
    ));
    const phrase = /Estimativa pela data prevista de 15\/06\/2027\. Os números que dependem da data podem mudar após o nascimento\./;
    const pages = text.split('\f').map(page => page.replace(/\s+/g, ' '));
    const star = pages.find(page => /A estrela do nome.*Nota \d+/i.test(page)) ?? '';
    assert.match(star, phrase);
    const flat = text.replace(/\s+/g, ' ');
    assert.match(flat, /Data prevista: 15\/06\/2027 · cenário central da janela/i);
    assert.match(flat, /Destino · cenário da data prevista/i);
    assert.match(flat, /Missão · cenário da data prevista/i);
    assert.match(flat, /Data prevista · 15\/06\/2027/i);
    assert.ok(star.indexOf('Estimativa pela data prevista de') > star.indexOf('Nota '));
    assert.equal((text.match(/Estimativa pela data prevista de/g) ?? []).length, 1);
  });

  it('DEV-460: com previsão legada, usa a data da análise; data marcada não recebe aviso', async () => {
    assertPdfOfflineHarnessReady();
    const { perfilChat } = fixtureMeninaPrevista.frequencias_numeros;
    for (const [tipo, data, aviso] of [
      ['prevista', undefined, /Estimativa pela data prevista de 16\/06\/2027/],
      ['marcada', '16/06/2027', null],
    ] as const) {
      const analysis = {
        ...fixtureMeninaPrevista,
        data_nascimento: '2027-06-16',
        frequencias_numeros: {
          ...fixtureMeninaPrevista.frequencias_numeros,
          perfilChat: { ...perfilChat, bebeDataTipo: tipo, bebeData: data },
        },
      };
      const { text } = inspectPdf(await renderToBuffer(
        React.createElement(NomeBebeChatPDF, { analysis: analysis as any, magneticNames: [], userName: 'Mariana' }) as any,
      ));
      if (aviso) assert.match(text.replace(/\s+/g, ' '), aviso);
      else assert.doesNotMatch(text, /Estimativa pela data prevista de/);
    }
  });

  it('menino + data exata + só mãe: gera o PDF sem "Dias possíveis do parto"', async () => {
    assertPdfOfflineHarnessReady();
    const fixtureMeninoExata = {
      id: 'bebe-2',
      user_id: 'u-2',
      nome_completo: 'Theo Souza',
      data_nascimento: '2026-10-10',
      product_type: 'nome_social',
      status: 'complete',
      frequencias_numeros: {
        selectedNomeSocial: 'Theo Souza',
        perfilChat: {
          motivo: 'bebe',
          bebeMae: 'Camila Souza',
          bebeSituacao: 'nasceu_sem_registro',
          bebeDataTipo: 'marcada',
          bebeSexo: 'menino',
          bebeData: '10/10/2026',
          bebeSobrenomes: ['Souza'],
        },
        nomesBebe: {
          escolhido: 'Theo Souza',
          seusNomes: [],
          sugestoes: [
            {
              nome: 'Theo Souza',
              nota: 89,
              expressao: 4,
              bloqueios: [],
              grupo: 'menino',
            },
          ],
          janela: null,
        },
      },
    };
    const buf = await renderToBuffer(
      React.createElement(NomeBebeChatPDF, {
        analysis: fixtureMeninoExata as any,
        magneticNames: [],
        userName: 'Camila',
      }) as any,
    );
    const { text } = inspectPdf(buf);
    assertCleanBabyText(text);
    assert.equal(text.includes('Dias possíveis do parto'), false);
    assert.doesNotMatch(text, /Estimativa pela data prevista de/);
    assert.match(text, /Camila/);
    assert.match(text, /Querido Theo/);
    assert.match(text.replace(/\s+/g, ' '), /compreensão e empatia pelo que os outros sentem \(9\)/);
    assert.doesNotMatch(text, /conjunto visualmente equilibrado|Folha de treino de assinatura/i);
    // Já nasceu, sem registro: texto de quem chegou.
    assert.match(text, /Quem chegou/i);
    assert.match(text, /As cores de Theo/i);
    assert.doesNotMatch(text, /\bcursos?\b|\baulas?\b|método|Dia natalício/i);
  });

  it('indefinido (neutro) + bebê registrado sem nomes dos pais: gera o PDF com dados mínimos', async () => {
    assertPdfOfflineHarnessReady();
    const fixtureNeutro = {
      id: 'bebe-3',
      user_id: 'u-3',
      nome_completo: 'Alex Oliveira',
      data_nascimento: '2026-11-01',
      product_type: 'nome_social',
      status: 'complete',
      frequencias_numeros: {
        selectedNomeSocial: 'Alex Oliveira',
        perfilChat: {
          motivo: 'bebe',
          bebeSituacao: 'nasceu_registrado',
          bebeSexo: 'indefinido',
          bebeData: '01/11/2026',
          bebeNomeRegistrado: 'Alex Oliveira',
        },
      },
    };
    const buf = await renderToBuffer(
      React.createElement(NomeBebeChatPDF, {
        analysis: fixtureNeutro as any,
        magneticNames: [],
        userName: 'Família',
      }) as any,
    );
    const { text } = inspectPdf(buf);
    assertCleanBabyText(text);
    assert.match(text, /Alex Oliveira/);
    assert.doesNotMatch(text, /A família e o nome|O que liga Alex a vocês/i);
    assert.match(text, /Os cinco números da estrela/i);
    assert.match(text, /Para a família/);
    // Registrado: leitura do nome do registro, sem falar em sugestões nem em escolha.
    assert.match(text, /como ele está no registro/);
    assert.match(text, /Registrado/);
    assert.doesNotMatch(text, /Estimativa pela data prevista de/);
    assert.doesNotMatch(text, /Escolher um nome é/);
    assert.doesNotMatch(text, /com as sugestões|que vocês pensaram/);
    assert.doesNotMatch(text, /\bcursos?\b|\baulas?\b|método|Dia natalício/i);
  });

  it('mantém a grafia oficial e explica uso de apelido sem recomendar nova grafia', async () => {
    const dataPt = '08/09/2026';
    const registro = analisarNomeRegistradoBebe('Lucas Rocha Prado', dataPt)!;
    const opcoes = harmonizarNomeRegistradoBebe(registro.nomeCompleto, dataPt);
    assert.ok(opcoes.length > 1);
    const item = (s: typeof registro) => ({ nome:s.nomeCompleto, nota:s.score,
      expressao:s.expressao, bloqueios:[], grupo:s.grupo });
    const manual = { ...item(opcoes[0]!), grupo:'seu' as const };
    const fixture = (sugestoes: ReturnType<typeof item>[]) => ({
      id:'bebe-registro-oficial', user_id:'u-fixture', nome_completo:registro.nomeCompleto,
      data_nascimento:'2026-09-08', product_type:'nome_social', status:'complete',
      frequencias_numeros: { selectedNomeSocial:registro.nomeCompleto,
        perfilChat:{ motivo:'bebe', bebeSituacao:'nasceu_registrado', bebeData:dataPt, bebeNomeRegistrado:registro.nomeCompleto },
        nomesBebe:{ escolhido:registro.nomeCompleto, seusNomes:[item(registro),manual], sugestoes, janela:null },
      },
    });
    const render = async (sugestoes: ReturnType<typeof item>[]) => inspectPdf(await renderToBuffer(
      React.createElement(NomeBebeChatPDF, { analysis: fixture(sugestoes) as any, magneticNames: [], userName:'Família' }) as any,
    )).text.replace(/\s+/g, ' ');
    const valido = await render([{ ...item(opcoes[0]!) }, ...opcoes.slice(1).map(item)]);
    assert.match(valido, /O registro não precisa mudar/);
    assert.match(valido, /um apelido usado com carinho/);
    assert.ok(opcoes.every(o => !valido.includes(o.nomeCompleto)), 'nenhuma variação vira recomendação');
    const sem = await render([]);
    assert.match(sem, /O registro não precisa mudar/);
    assert.match(sem, /sem substituir o nome em documentos/);
  });

  it('bebê registrado com harmonização escolhida: compara o registrado com o harmonizado', async () => {
    assertPdfOfflineHarnessReady();
    const dataPt = '08/09/2026';
    const registrado = analisarNomeRegistradoBebe('Lucas Rocha Prado', dataPt)!;
    const opcoes = harmonizarNomeRegistradoBebe(registrado.nomeCompleto, dataPt);
    const escolhido = opcoes[0]!;
    const item = (s: typeof registrado) => ({
      nome: s.nomeCompleto,
      nota: s.score,
      expressao: s.expressao,
      bloqueios: s.bloqueios.map((b) => b.codigo),
      grupo: s.grupo,
    });
    const buf = await renderToBuffer(
      React.createElement(NomeBebeChatPDF, {
        analysis: {
          id: 'bebe-4',
          user_id: 'u-4',
          nome_completo: escolhido.nomeCompleto,
          data_nascimento: '2026-09-08',
          product_type: 'nome_social',
          status: 'complete',
          frequencias_numeros: {
            selectedNomeSocial: escolhido.nomeCompleto,
            perfilChat: {
              motivo: 'bebe',
              bebeMae: 'Mariana Lima Rocha',
              bebeSituacao: 'nasceu_registrado',
              bebeData: dataPt,
              bebeNomeRegistrado: registrado.nomeCompleto,
            },
            nomesBebe: {
              escolhido: escolhido.nomeCompleto,
              seusNomes: [item(registrado)],
              sugestoes: opcoes.map(item),
              janela: null,
            },
          },
        } as any,
        magneticNames: [],
        userName: 'Mariana',
      }) as any,
    );
    const { text } = inspectPdf(buf);
    // A quebra de linha muda conforme a versão do pdftotext: compara o texto corrido.
    const corrido = text.replace(/\s+/g, ' ');
    const ladoEmocional = text.split('\f').find(pagina => /O lado emocional de Lucas/i.test(pagina));
    assert.match(ladoEmocional ?? '', /Para brincar:/i);
    assertCleanBabyText(corrido);
    assert.match(corrido, /Do registrado ao harmonizado/i);
    assert.doesNotMatch(corrido, /um apelido usado com carinho/);
    assert.match(corrido, /é um ponto de atenção, e não uma sentença sobre a criança/i);
    assert.doesNotMatch(corrido, /conversem com o cartório ou com um advogado/i);
    assert.match(corrido, /Triângulos Social e da Vida/i);
    assert.match(corrido, /Triângulos Pessoal e do Destino/i);
    assert.match(corrido, /Sequência 444/);
    assert.match(corrido, /Lição \d.*?pontos/i);
    assert.match(corrido, /Bloqueios na Vida 444 Nenhum/);
    assert.match(corrido, /Nome de registro.*?Nota de referência: 54 de 100/i);
    assert.doesNotMatch(corrido, /Janela de Datas|Os dias possíveis do parto/i);
    assert.match(corrido, /Triângulo da Vida do nome harmonizado.*?Os valores das letras do nome harmonizado.*?Arcano regente do nome harmonizado/i);
    const secoes = text.split('').map((page) => page.replace(/\s+/g, ' '));
    const anexo = secoes.findIndex((page) => /Leitura complementar, não muda a nota/i.test(page));
    const registradoNoAnexo = secoes.findIndex((page) => /Cada letra vira um número e os pares são somados/i.test(page));
    assert.ok(anexo >= 0 && registradoNoAnexo >= anexo);
    assert.match(corrido, /Como usar/);
    assert.match(corrido, /como está no registro/);
    assert.match(corrido, /As cores de Lucas/i);
    assert.match(corrido, /estas são as cores do nome de registro/i);
    assert.ok(corrido.includes(`Nome de registro: ${coresDoNome(registrado.expressao).map((cor) => cor.nome).join(' · ')}`));
    assert.ok(corrido.includes(`Nome harmonizado: ${coresDoNome(escolhido.expressao).map((cor) => cor.nome).join(' · ')}`));
    // Nada de quem ainda vai escolher o nome.
    assert.doesNotMatch(corrido, /Escolher um nome é|que vocês pensaram|antes do registro/);
    assert.match(corrido, /O que não muda/);
    assert.match(corrido, /Harmonização do nome/i);
    assert.ok(corrido.includes(registrado.nomeCompleto));
    assert.ok(corrido.includes(escolhido.nomeCompleto));
    assert.doesNotMatch(corrido, /\bcursos?\b|\baulas?\b|método/i);
  });
});

it('DEV-505: em Bebê registrado, comparação com nome digitado bloqueado não é apresentada como harmonização', async () => {
  assertPdfOfflineHarnessReady();
  const data = '10/08/2026';
  const registro = analisarNomeRegistradoBebe('Luna Silva', data)!;
  const teste = analisarNomeRegistradoBebe('Lua Brisa', data)!;
  assert.equal(teste.score, 59);
  assert.ok(teste.temBloqueio);
  const item = (v: typeof registro) => ({
    nome: v.nomeCompleto, nota: v.score, expressao: v.expressao,
    bloqueios: v.bloqueios.map((b) => b.codigo), grupo: 'seu',
  });
  const buf = await renderToBuffer(
    React.createElement(NomeBebeChatPDF, { analysis: {
      id: 'manual-sintetico', user_id: 'u-sintetico', nome_completo: teste.nomeCompleto,
      data_nascimento: '2026-08-10', product_type: 'nome_social', status: 'complete',
      frequencias_numeros: {
        selectedNomeSocial: teste.nomeCompleto,
        perfilChat: { motivo: 'bebe', bebeSituacao: 'nasceu_registrado', bebeData: data, bebeNomeRegistrado: registro.nomeCompleto },
        nomesBebe: { escolhido: teste.nomeCompleto, seusNomes: [item(registro), item(teste)], sugestoes: [], janela: null },
      },
    } as any, magneticNames: [], userName: 'Conta de teste' }) as any,
  );
  const text = inspectPdf(buf).text.replace(/\s+/g, ' ');
  assert.match(text, /Comparação com o nome testado/);
  assert.match(text, /não é recomendação do sistema e não muda o registro/i);
  assert.match(text, /Triângulo da Vida do nome testado/);
  assert.match(text, /Sequência 777/);
  assert.doesNotMatch(text, /Com a harmonização Lua Brisa|Do registrado ao harmonizado/);
});

it('explica a lição 9 apenas se o cálculo a encontrou, no painel e no PDF Bebê', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { ChatBabyMapPanel } = await import('../app/chat/ChatBabyMapPanel.tsx');
  const { montarMapaBebe, montarLeituraNomeBebe } = await import('../../../shared/interactive-engine/ramos/bebe-mapa.ts');
  const { avaliarCandidatoLivre } = await import('../../../backend/numerology/products/shared/avaliar-candidato.ts');
  const explicacao = 'Na leitura simbólica, a lição 9 convida a cultivar compaixão e solidariedade. Na rotina da família, isso pode aparecer em gestos simples, como ouvir com atenção e ajudar alguém.';
  const perfil = { motivo: 'bebe', bebeSituacao: 'nasceu_sem_registro', bebeData: '10/08/2025' } as const;
  for (const [nome, esperaLicao9] of [['Luna Santos', true], ['Luna Góes', false]] as const) {
    const av = avaliarCandidatoLivre(nome, perfil.bebeData);
    assert.equal(av.licoesCarmicas.some(l => l.numero === 9), esperaLicao9);
    const analysis = {
      id: 'fixture-licao-9', user_id: 'ficticio', nome_completo: nome, data_nascimento: '2025-08-10',
      product_type: 'nome_social', status: 'complete', is_free: false,
      frequencias_numeros: { selectedNomeSocial: nome, perfilChat: perfil, nomesBebe: { escolhido: nome } },
    };
    const leitura = montarLeituraNomeBebe(nome, perfil);
    assert.ok(leitura);
    const panel = renderToStaticMarkup(React.createElement(ChatBabyMapPanel, {
      mapa: montarMapaBebe(perfil), selecionado: { leitura, nota: av.score },
    }));
    assert.equal(panel.includes(explicacao), esperaLicao9);
    const pdf = await renderToBuffer(React.createElement(NomeBebeChatPDF, {
      analysis: analysis as any, magneticNames: [], userName: 'Pessoa fictícia',
    }) as any);
    const { text } = inspectPdf(pdf);
    assert.equal(text.replace(/\s+/g, ' ').includes(explicacao), esperaLicao9);
    assert.match(text, /Qualidades para cultivar juntos/);
    if (esperaLicao9) {
      const bbox = spawnSync('pdftotext', ['-bbox', '-', '-'], { input: pdf, encoding: 'utf8', maxBuffer: 10_000_000 });
      assert.equal(bbox.status, 0, bbox.stderr);
      const pagina = [...bbox.stdout.matchAll(/<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g)]
        .find(([, , , body]) => body.includes('solidariedade.'));
      assert.ok(pagina, 'descrição localizada na página do PDF');
      const [, largura, altura, body] = pagina;
      for (const [, xMin, yMin, xMax, yMax] of body.matchAll(/<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">/g)) {
        assert.ok(Number(xMin) >= 0 && Number(yMin) >= 0 && Number(xMax) <= Number(largura) && Number(yMax) <= Number(altura));
      }
    }
  }
});
