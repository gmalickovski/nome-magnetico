import { ressalvaEstiloBebe, type AderenciaEstiloBebe } from '../../../../shared/nome-bebe/estilo-curadoria';
/**
 * Motor do caminho do bebê no chat (DEV-326).
 *
 * Separado do motor do Nome Social, do nome artístico e do `nome-bebe.ts` antigo: só
 * compartilha o avaliador neutro (`products/shared/avaliar-candidato.ts`).
 *
 * - Nomes dos pais (até 5) entram no ranking com a etiqueta "Seu nome", analisados mesmo
 *   quando não passam nas regras (a pessoa pediu para ver).
 * - Sugestões: zero bloqueio nos 4 triângulos, sem tensão vibracional e nota mínima de 80.
 * - Data prevista: cada nome é calculado em todos os dias da janela; ganha quem fica bom no
 *   maior número de dias ("Bom em X dos Y dias possíveis").
 * - Ordem dos sobrenomes: testa as permutações (até 3 sobrenomes) e usa a melhor.
 * - Sugestão NUNCA tem bloqueio (DEV-359). Quando um sobrenome já forma uma sequência sozinho (ex.:
 *   Malickovski forma 444 no Triângulo da Vida), nenhum primeiro nome a apaga. Nesse caso as
 *   sugestões usam combinações menores dos sobrenomes, com as mesmas regras, e os pais são avisados.
 */

import {
  avaliarCandidatoLivre,
  candidatoOfertavel,
  NOTA_MINIMA_NOME_LIVRE,
  NOTA_MINIMA_NOME_NOVO,
  type AvaliacaoCandidato,
} from '../shared/avaliar-candidato';
import { gerarJanelaDatas, parseDataPt, JANELA_PADRAO_DIAS } from './janela';
import { analisarNomesSocial } from '../nome-social';
import type { DiaNome } from '../../../../shared/nome-bebe/calendario';
import { validarNomeManual } from '../../../../shared/nome-social/manual-name-limits';
import { NOME_SOCIAL_SUGESTOES_POR_RODADA, NOME_SOCIAL_MAX_SUGESTOES_TOTAL } from '../../../../shared/nome-social/gerar-mais-limits';
import {
  aderenciaEstilo,
  estilosValidos,
  poolPorSexo,
  type EstiloNome,
  type SexoBebe,
} from './pool';

export type SecaoBebe = 'seus_nomes' | 'sugestao';
export type GrupoBebe = 'menina' | 'menino' | 'neutro' | 'seu' | 'harmonizado';

export interface EntradaNomesBebe {
  /** Sobrenomes do bebê, na ordem informada. */
  sobrenomes: string[];
  /** Data do nascimento (real, marcada ou prevista), dd/mm/aaaa. */
  data: string;
  /** "janela": data prevista, calcula os dias em volta. "exata": data real ou marcada. */
  modoData: 'exata' | 'janela';
  sexo: SexoBebe;
  estilos?: string[];
  /** Nomes que os pais já estão pensando (até 5). */
  nomesPais?: string[];
  evitar?: string[];
  /** Nomes já mostrados (para "Gerar outras opções"). */
  excluir?: string[];
  janelaDias?: number;
  /** Bebê já registrado: só analisa os nomes informados, sem sugerir outros. */
  apenasAnalisar?: boolean;
}

export interface NomeBebeSugerido extends AvaliacaoCandidato {
  secao: SecaoBebe;
  grupo: GrupoBebe;
  primeiroNome: string;
  /** Dias da janela em que o nome é bom (sem bloqueio, sem tensão e nota mínima). */
  diasBons: number;
  diasTotal: number;
  explicacao: string;
  aderenciaEstilo?: AderenciaEstiloBebe;
  /** Situação do nome em cada dia da janela (só com data prevista), para o calendário (DEV-359). */
  calendario?: DiaNome[];
  /** Sobrenomes informados que ficaram fora desta sugestão por formarem sequência (DEV-359). */
  sobrenomesOmitidos?: string[];
}

export interface SobrenomeComSequencia {
  sobrenome: string;
  /** Sequências que o sobrenome sozinho forma no Triângulo da Vida. */
  codigos: string[];
}

export interface ResultadoNomesBebe {
  seusNomes: NomeBebeSugerido[];
  sugestoes: NomeBebeSugerido[];
  /** Nomes dos pais ignorados por não serem válidos (texto com números, muito longos). */
  nomesPaisIgnorados: string[];
  semSugestoes: boolean;
  /** Grupos pedidos (pelo sexo escolhido) que ficaram sem nenhuma sugestão. */
  gruposSemSugestoes: Array<'menina' | 'menino' | 'neutro'>;
  /**
   * Por que não saíram sugestões: `sobrenomes_bloqueiam` quando os sobrenomes escolhidos já formam
   * uma sequência em todos os nomes testados (nenhum primeiro nome resolve); `regras` nos demais casos.
   */
  motivoSemSugestoes: 'sobrenomes_bloqueiam' | 'regras' | 'data_invalida' | null;
  janela: { dias: number; centro: string } | null;
  /** `sobrenomes_reduzidos`: parte das sugestões usa só alguns dos sobrenomes (DEV-359). */
  modoSugestoes: 'padrao' | 'sobrenomes_reduzidos';
  /** Sobrenomes que, sozinhos, já formam sequência no Triângulo da Vida. */
  sobrenomesComSequencia: SobrenomeComSequencia[];
  /** Combinações dos sobrenomes informados (na ordem dada) livres de sequência no Triângulo da Vida. */
  combinacoesLivres: string[];
}

/** Fração mínima de dias bons da janela para sugerir um nome. */
export const FRACAO_MINIMA_DIAS_BONS = 0.5;
export const MAX_NOMES_PAIS = 5;
const MAX_SOBRENOMES_PERMUTADOS = 3;

const NOME_VALIDO = /^[A-Za-zÀ-ÖØ-öø-ÿ' ]{2,30}$/;

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function limparNome(bruto: string): string | null {
  const t = String(bruto ?? '').replace(/\s+/g, ' ').trim();
  if (!NOME_VALIDO.test(t)) return null;
  return t.split(' ').map(cap).join(' ');
}

function semAcento(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * O chat envia nomes completos. Retira cada sobrenome inteiro no máximo uma vez,
 * preservando as palavras do prenome composto e as partículas de sobrenomes como "de Souza".
 */
function primeirosNomesVistos(vistos: readonly string[], sobrenomes: readonly string[]): Set<string> {
  const daFamilia = sobrenomes
    .map((s) => semAcento(s.trim().replace(/\s+/g, ' ')))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  return new Set(vistos.flatMap((v) => {
    const completo = semAcento(v.trim().replace(/\s+/g, ' '));
    let prenome = completo;
    const restantes = [...daFamilia];
    while (restantes.length > 0) {
      const indice = restantes.findIndex((s) => prenome.endsWith(' ' + s));
      if (indice < 0) break;
      const [sobrenome] = restantes.splice(indice, 1);
      prenome = prenome.slice(0, -(sobrenome!.length + 1));
    }
    return [completo, prenome];
  }));
}

/** Aceita também o nome já completo, sem consumir um prenome igual ao sobrenome. */
function semSobrenomesJaInformados(nome: string, sobrenomes: readonly string[]): string {
  const palavras = nome.split(' ');
  const sufixo = sobrenomes.join(' ').trim().split(/\s+/).filter(Boolean);
  if (sufixo.length === 0 || palavras.length <= sufixo.length) return nome;
  const inicio = palavras.length - sufixo.length;
  const comparar = (palavra: string) => palavra.normalize('NFC').toLocaleLowerCase('pt-BR');
  return sufixo.every((palavra, i) => comparar(palavra) === comparar(palavras[inicio + i]!))
    ? palavras.slice(0, inicio).join(' ')
    : nome;
}

/** Todas as ordens dos sobrenomes (até 3). Com mais, só a ordem informada. */
export function ordensDeSobrenomes(sobrenomes: readonly string[]): string[][] {
  const lista = sobrenomes.map((s) => s.trim()).filter(Boolean);
  if (lista.length <= 1 || lista.length > MAX_SOBRENOMES_PERMUTADOS) return [lista];
  const out: string[][] = [];
  const usa = (rest: string[], atual: string[]) => {
    if (rest.length === 0) {
      out.push(atual);
      return;
    }
    rest.forEach((s, i) => usa([...rest.slice(0, i), ...rest.slice(i + 1)], [...atual, s]));
  };
  usa(lista, []);
  return out;
}

function nomeCompleto(primeiro: string, sobrenomes: readonly string[]): string {
  return [primeiro, ...sobrenomes].filter(Boolean).join(' ');
}

function avisoOrdemSobrenomes(informados: readonly string[], usados: readonly string[]): string {
  if (!usados.some((sobrenome, indice) => sobrenome !== informados[indice])) return '';
  return 'A ordem dos sobrenomes mudou em relação à que vocês informaram.';
}

interface MelhorOrdem {
  avaliacao: AvaliacaoCandidato;
  sobrenomes: string[];
}

/** Melhor ordem dos sobrenomes para um primeiro nome na data de referência. */
function melhorOrdem(primeiro: string, ordens: string[][], dataRef: string): MelhorOrdem {
  let melhor: MelhorOrdem | null = null;
  for (const ordem of ordens) {
    const a = avaliarCandidatoLivre(nomeCompleto(primeiro, ordem), dataRef);
    const pontos = (x: AvaliacaoCandidato) => (x.temBloqueio ? -1000 : 0) + x.score;
    if (!melhor || pontos(a) > pontos(melhor.avaliacao)) melhor = { avaliacao: a, sobrenomes: ordem };
  }
  return melhor!;
}

interface EstatisticaJanela {
  diasBons: number;
  diasTotal: number;
  mediaNota: number;
}

function estatisticaJanela(
  nome: string,
  datas: readonly string[],
  notaMinima = NOTA_MINIMA_NOME_LIVRE,
): EstatisticaJanela {
  let bons = 0;
  let soma = 0;
  for (const d of datas) {
    const a = avaliarCandidatoLivre(nome, d);
    if (candidatoOfertavel(a, notaMinima)) bons++;
    soma += a.score;
  }
  return { diasBons: bons, diasTotal: datas.length, mediaNota: datas.length > 0 ? soma / datas.length : 0 };
}

/** Situação do nome em cada data: bom, pede atenção (nota ou tensão) ou forma bloqueio. */
export function calendarioDoNome(nomeDoBebe: string, datas: readonly string[], notaMinima: number): DiaNome[] {
  return datas.map((data) => {
    const a = avaliarCandidatoLivre(nomeDoBebe, data);
    return { data, status: candidatoOfertavel(a, notaMinima) ? 'bom' : a.temBloqueio ? 'bloqueio' : 'atencao' };
  });
}

function textoDias(diasBons: number, diasTotal: number): string {
  if (diasTotal <= 1) return '';
  if (diasBons === 0) return `Não fica bom em nenhum dos ${diasTotal} dias possíveis para o nascimento.`;
  if (diasBons === diasTotal) return `Bom em todos os ${diasTotal} dias possíveis para o nascimento.`;
  return `Bom em ${diasBons} dos ${diasTotal} dias possíveis para o nascimento.`;
}

// ── Sobrenome que já forma sequência (DEV-359) ────────────────────────────────

function temSequenciaNaVida(nome: string, data: string): string[] {
  return avaliarCandidatoLivre(nome, data)
    .bloqueios.filter((b) => b.triangulos.includes('vida'))
    .map((b) => b.codigo);
}

/** Leitura de cada sobrenome sozinho no Triângulo da Vida. */
export function sobrenomesComSequencia(sobrenomes: readonly string[], data: string): SobrenomeComSequencia[] {
  return sobrenomes
    .map((x) => x.trim())
    .filter(Boolean)
    .map((sobrenome) => ({ sobrenome, codigos: temSequenciaNaVida(sobrenome, data) }))
    .filter((x) => x.codigos.length > 0);
}

/** Subconjuntos próprios dos sobrenomes, na ordem informada, com `tamanho` itens. */
function subconjuntos(lista: readonly string[], tamanho: number): string[][] {
  const out: string[][] = [];
  for (let mask = 1; mask < 1 << lista.length; mask++) {
    const combo = lista.filter((_, i) => mask & (1 << i));
    if (combo.length === tamanho) out.push(combo);
  }
  return out;
}

/** Combinações menores dos sobrenomes livres no Triângulo da Vida, das maiores para as menores. */
export function combinacoesLivresDeSobrenome(sobrenomes: readonly string[], data: string): string[] {
  const lista = sobrenomes.map((x) => x.trim()).filter(Boolean).slice(0, 4);
  const out: string[] = [];
  for (let n = lista.length - 1; n >= 1; n--) {
    for (const combo of subconjuntos(lista, n)) {
      if (temSequenciaNaVida(combo.join(' '), data).length === 0) out.push(combo.join(' '));
    }
  }
  return out.slice(0, 3);
}

/** "O sobrenome Malickovski já forma a sequência 444 no Triângulo da Vida". */
export function textoSobrenomeComSequencia(lista: readonly SobrenomeComSequencia[]): string {
  if (lista.length === 0) return '';
  const codigos = [...new Set(lista.flatMap((s) => s.codigos))];
  const seq = codigos.length > 1 ? `as sequências ${codigos.join(', ')}` : `a sequência ${codigos[0]}`;
  if (lista.length === 1) return `O sobrenome ${lista[0]!.sobrenome} já forma ${seq} no Triângulo da Vida`;
  const nomes = lista.map((s) => s.sobrenome);
  return `Os sobrenomes ${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)} já formam ${seq} no Triângulo da Vida`;
}

type ItemPool = ReturnType<typeof poolPorSexo>[number];

interface Escolhido {
  p: ItemPool;
  ordem: MelhorOrdem;
  est: EstatisticaJanela;
  estilo: number;
}

/**
 * Seleção de um grupo com as regras de sugestão: zero bloqueio, sem tensão vibracional, nota 80 ou
 * mais, bom em pelo menos metade dos dias da janela. O estilo escolhe quem entra.
 */
function selecionarSugestoes(
  candidatos: readonly ItemPool[],
  quant: number,
  ordens: string[][],
  centro: string,
  datas: readonly string[],
  estilos: EstiloNome[],
  aoAvaliar?: (temBloqueio: boolean) => void,
): Escolhido[] {
  // Fase 1: data de referência, melhor ordem de sobrenomes.
  const fase1 = candidatos
    .map((p) => {
      const ordem = melhorOrdem(p.nome, ordens, centro);
      aoAvaliar?.(ordem.avaliacao.temBloqueio);
      return { p, ordem, estilo: aderenciaEstilo(p, estilos) };
    })
    // As regras de oferta são aplicadas antes de considerar o estilo.
    .filter((x) => candidatoOfertavel(x.ordem.avaliacao, NOTA_MINIMA_NOME_NOVO))
    .sort(
      (a, b) =>
        b.estilo - a.estilo ||
        b.ordem.avaliacao.score - a.ordem.avaliacao.score ||
        a.p.nome.localeCompare(b.p.nome, 'pt-BR'),
    )
    .slice(0, Math.max(quant * 3, quant));

  // Fase 2: janela inteira (só para os melhores da fase 1).
  return fase1
    .map((x) => ({
      ...x,
      est: estatisticaJanela(nomeCompleto(x.p.nome, x.ordem.sobrenomes), datas, NOTA_MINIMA_NOME_NOVO),
    }))
    .filter((x) => x.est.diasTotal <= 1 || x.est.diasBons / x.est.diasTotal >= FRACAO_MINIMA_DIAS_BONS)
    .sort(
      (a, b) =>
        b.estilo - a.estilo ||
        b.ordem.avaliacao.score - a.ordem.avaliacao.score ||
        b.est.mediaNota - a.est.mediaNota ||
        a.p.nome.localeCompare(b.p.nome, 'pt-BR'),
    )
    .slice(0, quant);
}

/** Quantas sugestões por grupo, conforme o sexo. */
export function quantidadePorGrupo(sexo: SexoBebe): Record<'menina' | 'menino' | 'neutro', number> {
  if (sexo === 'menina') return { menina: 4, menino: 0, neutro: 2 };
  if (sexo === 'menino') return { menina: 0, menino: 4, neutro: 2 };
  return { menina: 3, menino: 3, neutro: 2 };
}

function montar(
  primeiro: string,
  secao: SecaoBebe,
  grupo: GrupoBebe,
  ordem: MelhorOrdem,
  est: EstatisticaJanela,
  extra: string,
): NomeBebeSugerido {
  const dias = textoDias(est.diasBons, est.diasTotal);
  let explicacao = dias;
  if (secao === 'seus_nomes' && !candidatoOfertavel(ordem.avaliacao)) {
    const motivo = ordem.avaliacao.temBloqueio
      ? 'Este nome forma uma sequência que pede atenção no mapa.'
      : 'Este nome tem uma combinação que pede atenção com o mapa do bebê.';
    explicacao = [motivo, dias].filter(Boolean).join(' ');
  }
  if (extra) explicacao = [explicacao, extra].filter(Boolean).join(' ');
  return {
    ...ordem.avaliacao,
    secao,
    grupo,
    primeiroNome: primeiro,
    diasBons: est.diasBons,
    diasTotal: est.diasTotal,
    explicacao,
  };
}

/**
 * Teste manual depois da curadoria. Calcula exatamente a grafia digitada, sem acrescentar
 * ou trocar sobrenomes e sem rejeitar nota baixa, tensão ou sequência repetida.
 */
export function avaliarNomeManualBebe(
  digitado: string,
  data: string,
  prevista: boolean,
): { item: NomeBebeSugerido; janela: ResultadoNomesBebe['janela'] } | null {
  const nome = digitado.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (validarNomeManual(nome) || !parseDataPt(data)) return null;
  const janelaDatas = prevista ? gerarJanelaDatas(data) : null;
  if (prevista && !janelaDatas) return null;
  const avaliacao = avaliarCandidatoLivre(nome, data);
  const calendario = calendarioDoNome(nome, janelaDatas?.datas ?? [data], NOTA_MINIMA_NOME_LIVRE);
  const diasBons = calendario.filter((dia) => dia.status === 'bom').length;
  const descricao = avaliacao.temBloqueio
    ? 'O nome digitado tem sequência repetida no mapa.'
    : 'Este resultado é do nome digitado, não uma sugestão do sistema.';
  return {
    item: {
      ...avaliacao,
      secao: 'seus_nomes',
      grupo: 'seu',
      primeiroNome: nome.split(' ')[0]!,
      diasBons,
      diasTotal: calendario.length,
      calendario: janelaDatas ? calendario : undefined,
      explicacao: [descricao, textoDias(diasBons, calendario.length)].filter(Boolean).join(' '),
    },
    janela: janelaDatas ? { centro: janelaDatas.centro, dias: calendario.length } : null,
  };
}

export function gerarNomesBebe(entrada: EntradaNomesBebe): ResultadoNomesBebe {
  const janelaDatas =
    entrada.modoData === 'janela'
      ? gerarJanelaDatas(entrada.data, entrada.janelaDias ?? JANELA_PADRAO_DIAS, entrada.janelaDias ?? JANELA_PADRAO_DIAS)
      : null;
  if (!parseDataPt(entrada.data)) {
    return { seusNomes: [], sugestoes: [], nomesPaisIgnorados: [], semSugestoes: true, gruposSemSugestoes: [], motivoSemSugestoes: 'data_invalida', janela: null, modoSugestoes: 'padrao', sobrenomesComSequencia: [], combinacoesLivres: [] };
  }
  const datas = janelaDatas?.datas ?? [entrada.data];
  const centro = janelaDatas?.centro ?? entrada.data;
  const ordens = ordensDeSobrenomes(entrada.sobrenomes);
  const excluir = primeirosNomesVistos(entrada.excluir ?? [], entrada.sobrenomes);
  const evitar = new Set((entrada.evitar ?? []).map((n) => semAcento(n.trim())).filter(Boolean));
  const estilos: EstiloNome[] = estilosValidos(entrada.estilos);
  const sobrenomes = entrada.sobrenomes.map((x) => x.trim()).filter(Boolean);
  const sobrenomesSeq = sobrenomesComSequencia(sobrenomes, centro);
  const sobrenomesBloqueados = new Set(sobrenomesSeq.map((item) => item.sobrenome));
  const extras = {
    sobrenomesComSequencia: sobrenomesSeq,
    combinacoesLivres: sobrenomesSeq.length > 0 ? combinacoesLivresDeSobrenome(sobrenomes, centro) : [],
  };

  // 1) Nomes dos pais: sempre analisados.
  const ignorados: string[] = [];
  const seusNomes: NomeBebeSugerido[] = [];
  const vistosPais = new Set<string>();
  for (const bruto of (entrada.nomesPais ?? []).slice(0, MAX_NOMES_PAIS)) {
    const informado = limparNome(bruto);
    if (!informado) {
      if (String(bruto ?? '').trim()) ignorados.push(String(bruto).trim().slice(0, 40));
      continue;
    }
    const nome = semSobrenomesJaInformados(informado, sobrenomes);
    const chave = semAcento(nome);
    if (vistosPais.has(chave) || excluir.has(chave)) continue;
    vistosPais.add(chave);
    const ordem = melhorOrdem(nome, ordens, centro);
    const est = estatisticaJanela(nomeCompleto(nome, ordem.sobrenomes), datas);
    const itemPais = montar(nome, 'seus_nomes', 'seu', ordem, est, avisoOrdemSobrenomes(sobrenomes, ordem.sobrenomes));
    if (datas.length > 1) itemPais.calendario = calendarioDoNome(itemPais.nomeCompleto, datas, NOTA_MINIMA_NOME_LIVRE);
    seusNomes.push(itemPais);
  }

  if (entrada.apenasAnalisar) {
    return { seusNomes, sugestoes: [], nomesPaisIgnorados: ignorados, semSugestoes: false, gruposSemSugestoes: [], motivoSemSugestoes: null, janela: null, modoSugestoes: 'padrao', ...extras };
  }

  // 2) Sugestões por grupo.
  const quantidades = quantidadePorGrupo(entrada.sexo);
  const pool = poolPorSexo(entrada.sexo).filter((p) => {
    const k = semAcento(p.nome);
    return !excluir.has(k) && !evitar.has(k) && !vistosPais.has(k);
  });

  const sugestoes: NomeBebeSugerido[] = [];
  let testados = 0;
  let testadosComBloqueio = 0;
  const gruposSemSugestoes: Array<'menina' | 'menino' | 'neutro'> = [];
  for (const grupo of ['menina', 'menino', 'neutro'] as const) {
    const quant = quantidades[grupo];
    if (quant <= 0) continue;
    // O estilo é preferência: os nomes que combinam vêm primeiro, mas não eliminam os demais
    // (com certos sobrenomes, poucos nomes passam nas regras).
    const candidatos = pool.filter((p) => p.grupo === grupo);

    const escolhidos: Array<Escolhido & { omitidos: string[] }> = [];
    if (sobrenomesBloqueados.size > 0) {
      // Uma sequência interna do sobrenome permanece em qualquer ordem ou combinação que o use.
      testados += candidatos.length;
      testadosComBloqueio += candidatos.length;
    } else {
      const nomes = selecionarSugestoes(
        candidatos,
        quant,
        ordens,
        centro,
        datas,
        estilos,
        (temBloqueio) => {
          testados++;
          if (temBloqueio) testadosComBloqueio++;
        },
      );
      escolhidos.push(...nomes.map((x) => ({ ...x, omitidos: [] })));
    }

    // DEV-359: um sobrenome já forma sequência. Completa o grupo com combinações menores dos
    // sobrenomes (primeiro as que mantêm mais nomes da família), com as mesmas regras.
    if (sobrenomesSeq.length > 0) {
      for (let n = Math.min(sobrenomes.length, 4) - 1; n >= 1 && escolhidos.length < quant; n--) {
        const ordensMenores = subconjuntos(sobrenomes.slice(0, 4), n)
          .filter((combo) => combo.every((sobrenome) => !sobrenomesBloqueados.has(sobrenome)))
          .flatMap(ordensDeSobrenomes);
        if (ordensMenores.length === 0) continue;
        const usados = new Set(escolhidos.map((x) => x.p.nome));
        const novos = selecionarSugestoes(
          candidatos.filter((p) => !usados.has(p.nome)),
          quant - escolhidos.length,
          ordensMenores,
          centro,
          datas,
          estilos,
        );
        escolhidos.push(
          ...novos.map((x) => ({ ...x, omitidos: sobrenomes.filter((sb) => !x.ordem.sobrenomes.includes(sb)) })),
        );
      }
    }

    // O estilo só seleciona finalistas. A ordem exibida segue nota, média e nome.
    const ordenados = escolhidos.sort(
      (a, b) =>
        b.ordem.avaliacao.score - a.ordem.avaliacao.score ||
        b.est.mediaNota - a.est.mediaNota ||
        a.p.nome.localeCompare(b.p.nome, 'pt-BR'),
    );

    for (const x of ordenados) {
      const aderencia = aderenciaEstilo(x.p, estilos);
      const statusEstilo = !estilos.length ? undefined
        : aderencia >= estilos.length ? 'total' : aderencia === 0 ? 'fora' : 'parcial';
      const notaEstilo = ressalvaEstiloBebe(statusEstilo);
      const notas = [
        avisoOrdemSobrenomes(sobrenomes.filter((sobrenome) => !x.omitidos.includes(sobrenome)), x.ordem.sobrenomes),
        x.omitidos.length > 0 ? `Sem ${x.omitidos.join(' e ')} no nome, para ficar livre de sequências.` : '',
        notaEstilo,
      ]
        .filter(Boolean)
        .join(' ');
      const item = montar(x.p.nome, 'sugestao', grupo, x.ordem, x.est, notas);
      if (statusEstilo) item.aderenciaEstilo = statusEstilo;
      if (x.omitidos.length > 0) item.sobrenomesOmitidos = x.omitidos;
      if (datas.length > 1) item.calendario = calendarioDoNome(item.nomeCompleto, datas, NOTA_MINIMA_NOME_NOVO);
      sugestoes.push(item);
    }
    if (escolhidos.length === 0) gruposSemSugestoes.push(grupo);
  }

  return {
    seusNomes,
    sugestoes,
    nomesPaisIgnorados: ignorados,
    semSugestoes: sugestoes.length === 0,
    gruposSemSugestoes,
    motivoSemSugestoes:
      sugestoes.length > 0 ? null : testados > 0 && testadosComBloqueio === testados ? 'sobrenomes_bloqueiam' : 'regras',
    janela: janelaDatas ? { dias: janelaDatas.datas.length, centro: janelaDatas.centro } : null,
    modoSugestoes: sugestoes.some((x) => x.sobrenomesOmitidos) ? 'sobrenomes_reduzidos' : 'padrao',
    ...extras,
  };
}

/** Mesmo ritmo do Nome Social: 3 opções por rodada, até 9 no total. */
export const HARMONIZACOES_POR_RODADA = NOME_SOCIAL_SUGESTOES_POR_RODADA;
export const MAX_HARMONIZACOES_REGISTRADO = NOME_SOCIAL_MAX_SUGESTOES_TOTAL;

/**
 * Bebê já registrado (DEV-359): harmonização do nome registrado com a mesma lógica do Nome Social
 * (nome de nascimento x nome harmonizado). Usa o motor do Nome Social sem alterá-lo, então valem as
 * regras dele: nenhuma opção com bloqueio e nota acima da do nome registrado. A ordem e todas
 * as partes do nome registrado são mantidas; só acentos ou duplicação de letra podem mudar.
 */
export function harmonizarNomeRegistradoBebe(
  nomeRegistrado: string,
  dataPt: string,
  excluir: string[] = [],
  nomesInformadosExcluidos: string[] = [],
): NomeBebeSugerido[] {
  const registrado = analisarNomeRegistradoBebe(nomeRegistrado, dataPt);
  if (!registrado) return [];
  const chave = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  const jaVistos = new Set(excluir.map(chave).filter((x) => x !== chave(registrado.nomeCompleto)));
  const restam = Math.min(HARMONIZACOES_POR_RODADA, MAX_HARMONIZACOES_REGISTRADO - jaVistos.size);
  const indisponiveis = new Set([...jaVistos, ...nomesInformadosExcluidos.map(chave)]);
  if (restam <= 0) return [];

  const base = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/(.)\1+/g, '$1');
  const palavrasRegistro = registrado.nomeCompleto.trim().split(/\s+/).map(base);
  const preservarGrafiaBase = (nome: string) => {
    const palavras = nome.trim().split(/\s+/).map(base);
    return palavras.length === palavrasRegistro.length && palavras.every((p, i) => p === palavrasRegistro[i]);
  };
  const resultado = analisarNomesSocial([], registrado.nomeCompleto, dataPt, {
    manterPrimeiroNome: true,
    sobrenomesObrigatorios: registrado.nomeCompleto.trim().split(/\s+/).slice(1).filter((s) => !/^(de|da|do|dos|das|e)$/i.test(s)),
    nomesExcluidos: [...indisponiveis],
  });

  return resultado.nomesCandidatos
    .filter((c) => !c.temBloqueio && c.score >= NOTA_MINIMA_NOME_LIVRE && c.score > registrado.score)
    .filter((c) => chave(c.nomeCompleto) !== chave(registrado.nomeCompleto) && !indisponiveis.has(chave(c.nomeCompleto)))
    .filter((c) => preservarGrafiaBase(c.nomeCompleto))
    .slice(0, restam)
    .map((c) => {
      const avaliacao = avaliarCandidatoLivre(c.nomeCompleto, dataPt);
      return {
        ...avaliacao,
        secao: 'sugestao' as const,
        grupo: 'harmonizado' as const,
        primeiroNome: avaliacao.nomeCompleto.split(' ')[0]!,
        diasBons: 1,
        diasTotal: 1,
        explicacao: `Sem bloqueios, e a nota vai de ${registrado.score} para ${avaliacao.score}. Opção de uso no dia a dia; não muda o nome registrado.`,
      };
    });
}

/**
 * Bebê já registrado: leitura do nome completo registrado (a base da comparação).
 * Devolve `null` quando o texto não é um nome válido ou a data é inválida.
 */
export function analisarNomeRegistradoBebe(nomeCompletoRegistrado: string, dataPt: string): NomeBebeSugerido | null {
  const partes = String(nomeCompletoRegistrado ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!/^[A-Za-zÀ-ÖØ-öø-ÿ' ]{2,80}$/.test(partes) || !parseDataPt(dataPt)) return null;
  const nome = partes.split(' ').map(cap).join(' ');
  const avaliacao = avaliarCandidatoLivre(nome, dataPt);
  let explicacao = '';
  if (!candidatoOfertavel(avaliacao)) {
    explicacao = avaliacao.temBloqueio
      ? 'Este nome forma uma sequência que pede atenção no mapa do bebê.'
      : 'Este nome tem uma combinação que pede atenção com o mapa do bebê.';
  }
  return {
    ...avaliacao,
    secao: 'seus_nomes',
    grupo: 'seu',
    primeiroNome: nome.split(' ')[0]!,
    diasBons: candidatoOfertavel(avaliacao) ? 1 : 0,
    diasTotal: 1,
    explicacao,
  };
}
