import type { PdfTocEntry } from './PDFTableOfContents.ts';

export const CALCULO_NOME_ID = 'pdf-calculo-nome';
export const CALCULO_NOME_TITLE = 'Como chegamos a este nome';

const calculoNomeEntry: PdfTocEntry = { id: CALCULO_NOME_ID, title: CALCULO_NOME_TITLE, level: 0 };

const essenciaSubassuntos: PdfTocEntry[] = [
  { id: 'pdf-essencia-destino', title: 'Destino (data de nascimento)', level: 1 },
  { id: 'pdf-essencia-expressao', title: 'Expressão', level: 2 },
  { id: 'pdf-essencia-motivacao', title: 'Motivação', level: 2 },
  { id: 'pdf-essencia-impressao', title: 'Impressão', level: 2 },
  { id: 'pdf-essencia-missao', title: 'Missão', level: 2 },
  { id: 'pdf-essencia-triangulo-vida', title: 'Triângulo da Vida', level: 2 },
  { id: 'pdf-essencia-triangulo-pessoal', title: 'Triângulo Pessoal', level: 2 },
  { id: 'pdf-essencia-triangulo-social', title: 'Triângulo Social', level: 2 },
  { id: 'pdf-essencia-triangulo-destino', title: 'Triângulo do Destino', level: 2 },
  { id: 'pdf-essencia-debitos', title: 'Débitos kármicos', level: 2 },
  { id: 'pdf-essencia-licoes', title: 'Lições kármicas', level: 2 },
  { id: 'pdf-essencia-tendencias', title: 'Tendências ocultas', level: 2 },
];

function buildEssenciaTocEntries(): PdfTocEntry[] {
  const entry = (id: string, title: string, level: 0 | 1 | 2 | 3): PdfTocEntry => ({ id, title, level });
  return [
    entry('pdf-essencia', 'A Essência (Nome de Nascimento)', 0),
    entry('pdf-essencia-destino', 'O Destino: A Estrada Imutável', 1),
    ...essenciaSubassuntos
      .filter(
        (e) =>
          !e.id.includes('triangulo-') &&
          e.id !== 'pdf-essencia-destino' &&
          !['debitos', 'licoes', 'tendencias'].some((k) => e.id.endsWith(k))
      )
      .map((e) => (e.id === 'pdf-essencia-expressao' ? { ...e, title: 'Os Números do Nome', level: 1 as const } : e)),
    entry('pdf-essencia-arquetipo', 'Arquétipo Vibracional (Nascimento)', 1),
    entry('pdf-essencia-triangulo-vida', 'Triângulo da Vida (Nascimento)', 1),
    entry('pdf-essencia-karma', 'O Peso do Passado: Débitos e Tendências', 1),
    ...essenciaSubassuntos.filter((e) => ['debitos', 'licoes', 'tendencias'].some((k) => e.id.endsWith(k))),
  ];
}

/** Entradas do sumário gratuito (alinhado ao bloco A Essência + páginas finais). */
export function buildGratuitoTocEntries(options: { hasPotencialCta?: boolean } = {}): PdfTocEntry[] {
  const hasPotencialCta = options.hasPotencialCta !== false;
  return [
    { id: 'pdf-resumo', title: 'Seu mapa em 1 página', level: 0 },
    { id: 'pdf-intro-leitura', title: 'Como ler este relatório', level: 0 },
    ...buildEssenciaTocEntries().map((e) => (e.id === 'pdf-essencia' ? { ...e, title: 'Parte 1 · Você hoje' } : e)),
    { id: 'pdf-mapa', title: 'O que este mapa mostrou', level: 0 },
    { id: 'pdf-score', title: 'Como chegamos à sua nota', level: 1 },
    ...(hasPotencialCta ? [{ id: 'pdf-nome-social', title: 'Potencial da sua assinatura', level: 1 as const }] : []),
    calculoNomeEntry,
  ];
}

/** Sumário pago (DEV-327 / DEV-322) — inclui ranking quando há candidatos do chat. */
export function buildPaidTocEntries(hasRanking: boolean, options: { hasConclusion?: boolean } = {}): PdfTocEntry[] {
  const entry = (id: string, title: string, level: 0 | 1 | 2 | 3): PdfTocEntry => ({ id, title, level });
  return [
    entry('pdf-resumo', 'Resumo em 1 página', 0),
    entry('pdf-intro-leitura', 'Como ler este relatório', 0),
    ...(hasRanking ? [entry('pdf-ranking', 'Opções avaliadas', 0)] : []),
    entry('pdf-essencia', 'Parte 1 · Essência — Você hoje', 0),
    entry('pdf-essencia-destino', 'O Destino: A Estrada Imutável', 1),
    entry('pdf-essencia-expressao', 'Os Números do Nome', 1),
    entry('pdf-essencia-motivacao', 'Motivação', 2),
    entry('pdf-essencia-impressao', 'Impressão', 2),
    entry('pdf-essencia-missao', 'Missão', 2),
    entry('pdf-essencia-arquetipo', 'Arquétipo Vibracional (Nascimento)', 1),
    entry('pdf-essencia-triangulo-vida', 'Triângulo da Vida do nome de nascimento', 1),
    entry('pdf-essencia-karma', 'O Peso do Passado: Débitos e Tendências', 1),
    entry('pdf-essencia-debitos', 'Débitos kármicos', 2),
    entry('pdf-essencia-licoes', 'Lições kármicas', 2),
    entry('pdf-essencia-tendencias', 'Tendências ocultas', 2),
    entry('pdf-harmonizacao', 'Parte 2 · Harmonização — O que muda para você', 0),
    entry('pdf-harmonizacao-estrela', 'Estrela comparativa', 1),
    entry('pdf-harmonizacao-mapa', 'Mapa Vibracional', 1),
    entry('pdf-harmonizacao-comparativa', 'Antes e depois, item por item', 1),
    entry('pdf-harmonizacao-corpo', 'Tabela comparativa', 2),
    entry('pdf-harmonizado-triangulo-vida', 'Triângulo da Vida do nome novo', 1),
    entry('pdf-nome-harmonizado', 'Parte 3 · Seu nome novo', 0),
    entry('pdf-harmonizado-arquetipo', 'Arquétipo do nome novo', 1),
    ...(options.hasConclusion ? [entry('pdf-conclusao', 'Conclusão: O Encerramento do Seu Mapa', 1)] : []),
    entry('pdf-guia', 'Parte 4 · Como usar', 0),
    entry('pdf-score', 'Como chegamos às sugestões', 1),
    entry('pdf-treino', 'Folha de treino de assinatura', 1),
    entry('pdf-anexos', 'Anexos', 0),
    entry('pdf-anexos-triangulos', 'Leitura complementar', 1),
    entry('pdf-anexos-essencia', 'Essência', 2),
    entry('pdf-essencia-triangulo-pessoal', 'Triângulo Pessoal', 3),
    entry('pdf-essencia-triangulo-social', 'Triângulo Social', 3),
    entry('pdf-essencia-triangulo-destino', 'Triângulo do Destino', 3),
    entry('pdf-anexos-harmonizado', 'Harmonização', 2),
    entry('pdf-harmonizado-triangulo-pessoal', 'Triângulo Pessoal', 3),
    entry('pdf-harmonizado-triangulo-social', 'Triângulo Social', 3),
    entry('pdf-harmonizado-triangulo-destino', 'Triângulo do Destino', 3),
    entry('pdf-anexos-ciclos', 'Ciclos do nome', 1),
    entry('pdf-anexos-transicoes', 'Arcanos de Transição', 1),
    entry('pdf-arcanos', 'Todos os arcanos do mapa', 1),
    calculoNomeEntry,
  ];
}

/** Entradas sintéticas para stress-test de sumário multipágina (>22). */
export function buildStressTocEntries(count: number): PdfTocEntry[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `pdf-stress-${i + 1}`,
    title: `Entrada de teste ${i + 1}`,
    level: (i % 4) as 0 | 1 | 2 | 3,
  }));
}

export function gratuitoTocAnchorIds(): string[] {
  return buildGratuitoTocEntries().map((e) => e.id);
}

export function paidTocAnchorIds(hasRanking: boolean): string[] {
  return buildPaidTocEntries(hasRanking, { hasConclusion: true }).map((e) => e.id);
}

/** DEV-359 · Sumário do PDF do Nome Artístico (mesma Essência e comparativo do Nome Social). */
export function buildArtisticoTocEntries(options: { radar?: boolean } = {}): PdfTocEntry[] {
  const entry = (id: string, title: string, level: 0 | 1 | 2 | 3): PdfTocEntry => ({ id, title, level });
  return [
    entry('pdf-resumo', 'Seu nome artístico em 1 página', 0),
    entry('pdf-artistico-perfil', 'Parte 1 · Seu perfil artístico', 0),
    entry('pdf-artistico-afinidade', 'Por que o número combina com a área', 1),
    entry('pdf-artistico-nome', 'Parte 2 · O nome em detalhe', 0),
    entry('pdf-artistico-estrela', 'A estrela do nome', 1),
    entry('pdf-artistico-arquetipo', 'O arquétipo do nome', 1),
    ...(options.radar === false ? [] : [entry('pdf-artistico-radar', 'Mapa Vibracional', 1)]),
    entry('pdf-artistico-triangulo', 'Triângulo da Vida e arcano', 1),
    entry('pdf-artistico-complementares', 'Leituras complementares do nome', 1),
    entry('pdf-artistico-voce', 'Parte 3 · Você e o nome', 0),
    entry('pdf-artistico-opcoes', 'Parte 4 · As opções que você viu', 0),
    entry('pdf-artistico-palco', 'Parte 5 · No palco', 0),
    entry('pdf-artistico-assinatura', 'A assinatura artística', 1),
    entry('pdf-artistico-kit', 'Kit de lançamento', 1),
    entry('pdf-anexos', 'Anexos · triângulos complementares', 0),
    entry('pdf-anexos-ciclos', 'Fases da carreira', 1),
    calculoNomeEntry,
  ];
}

/** DEV-359 · Sumário do manual do bebê. */
export function buildBebeChatTocEntries(
  options: { dataPrevista?: boolean; jaNasceu?: boolean; harmonizado?: boolean; manual?: boolean; familia?: boolean; radar?: boolean } = {},
): PdfTocEntry[] {
  const entry = (id: string, title: string, level: 0 | 1 | 2 | 3): PdfTocEntry => ({ id, title, level });
  return [
    entry('pdf-bebe-carta', 'Carta aos pais', 0),
    entry('pdf-bebe-parte1', options.jaNasceu ? 'Parte 1 · Quem chegou' : 'Parte 1 · Quem está chegando', 0),
    entry('pdf-bebe-estrela', 'A estrela do nome', 1),
    ...(options.radar === false ? [] : [entry('pdf-bebe-radar', 'Mapa Vibracional', 1)]),
    entry('pdf-bebe-parte2', 'Parte 2 · O nome', 0),
    ...(options.dataPrevista ? [entry('pdf-bebe-dias', 'Os dias possíveis do parto', 1)] : []),
    ...(options.familia === false ? [] : [entry('pdf-bebe-familia', 'A família e o nome', 1)]),
    ...(!options.harmonizado ? [entry('pdf-bebe-triangulo', 'Triângulo da Vida do nome', 1)] : []),
    entry('pdf-bebe-temperamento', 'Arcano e arquétipo: o lado emocional', 2),
    entry('pdf-bebe-arcano-numeros', 'O arcano e os números do bebê', 2),
    entry('pdf-bebe-parte3', 'Parte 3 · Entender o bebê', 0),
    ...(options.harmonizado
      ? [entry('pdf-bebe-harmonizacao', options.manual ? 'Comparação com o nome testado' : 'Harmonização do nome', 0), entry('pdf-bebe-harmonizado', options.manual ? 'O nome testado' : 'O nome harmonizado', 1), entry('pdf-bebe-triangulo', options.manual ? 'Triângulo da Vida do nome testado' : 'Triângulo da Vida do nome harmonizado', 2)]
      : []),
    entry('pdf-bebe-parte4', 'Parte 4 · Crescer juntos', 0),
    entry('pdf-bebe-cores', 'As cores do bebê', 1),
    entry('pdf-bebe-guardar', 'Para guardar', 0),
    entry('pdf-anexos', 'Anexos · triângulos complementares', 0),
    entry('pdf-anexos-ciclos', 'Fases do crescimento', 1),
    ...(options.harmonizado ? [entry('pdf-bebe-triangulo-registrado', 'Triângulo da Vida do nome registrado', 1)] : []),
    calculoNomeEntry,
  ];
}

export function artisticoTocAnchorIds(): string[] {
  return buildArtisticoTocEntries().map((e) => e.id);
}

export function bebeChatTocAnchorIds(): string[] {
  return buildBebeChatTocEntries({ dataPrevista: true, harmonizado: true }).map((e) => e.id);
}
