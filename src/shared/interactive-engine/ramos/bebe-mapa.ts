/**
 * Mapa do bebê para o painel lateral do chat (DEV-359).
 *
 * O caminho do bebê não parte do nome de nascimento de quem usa o chat, então o painel padrão
 * (nota e estrela do nome de nascimento) não se aplica. Este módulo monta, só com cálculo puro e
 * sem IA, o que já dá para mostrar conforme a entrevista avança: data e Destino, números que
 * combinam, leitura dos sobrenomes e dos nomes dos pais. Mesmo padrão do `motor-radar.ts`: o front
 * usa o núcleo numerológico puro, sem rede.
 */

import type { ConexaoArcanoNumero } from '../../../backend/numerology/products/nome-bebe-chat/temperamento-pais';
import { coresDoNome, type CorNome } from '../../nome-bebe/cores-nome';
import { calcularCincoNumeros, calcularDestino, calcularExpressao, calcularMotivacao } from '../../../backend/numerology/numbers';
import { calcularTrianguloVida } from '../../../backend/numerology/triangle';
import { getArcano } from '../../../backend/numerology/arcanos';
import {
  ARCANO_BEBE,
  arquetipoBebe,
  conexoesArcanoNumeros,
  textoArcanoBebe,
} from '../../../backend/numerology/products/nome-bebe-chat/temperamento-pais';
import { TABELA_HARMONIZACAO, avaliarCompatibilidade } from '../../../backend/numerology/harmonization';
import { gerarJanelaDatas, parseDataPt } from '../../../backend/numerology/products/nome-bebe-chat/janela';
import {
  combinacoesLivresDeSobrenome,
  sobrenomesComSequencia,
} from '../../../backend/numerology/products/nome-bebe-chat/index';
import {
  DESTINO_BEBE,
  adaptGeneroTextoBebe,
  chaveNumeroBebe,
  textoConvivenciaPaisBebe,
} from '../../../backend/numerology/products/nome-bebe-chat/textos-pais';
import { BEBE_ESTILO_OPTIONS, BEBE_SEXO_OPTIONS } from './bebe';

export interface EntradaMapaBebe {
  bebeMae?: string | null;
  bebePai?: string | null;
  bebeSituacao?: string | null;
  bebeDataTipo?: string | null;
  bebeSexo?: string | null;
  bebeData?: string | null;
  bebeSobrenomes?: string[];
  bebeNomesPais?: string[];
  bebeNomeRegistrado?: string | null;
  bebeEstilos?: string[];
}

export interface PaiOuMaeMapa {
  papel: 'Mãe' | 'Pai';
  nome: string;
  expressao: number;
  motivacao: number;
  /** Como a Expressão de quem cuida conversa com o Destino do bebê. */
  sintonia: 'favoravel' | 'neutro' | 'desfavoravel' | null;
}

export interface SobrenomeMapa {
  sobrenome: string;
  expressao: number;
  /** Sequências que o sobrenome sozinho já forma no Triângulo da Vida. */
  sequencias: string[];
}

export interface MapaBebe {
  origem?: 'salva';
  /** Quantas informações já existem (0 = painel ainda vazio). */
  etapas: number;
  pais: PaiOuMaeMapa[];
  situacaoRotulo: string | null;
  /** Situação confirmada no fluxo, distinta do rótulo de apresentação. */
  jaRegistrado: boolean;
  data: string | null;
  dataRotulo: string | null;
  modoJanela: boolean;
  destino: { numero: number; titulo: string; resumo: string } | null;
  /** Destinos possíveis na janela da data prevista, com a quantidade de dias de cada um. */
  destinosJanela: Array<{ numero: number; dias: number }> | null;
  janelaDias: number | null;
  /** Números de Expressão que ficam em Ressonância com o Destino do bebê. */
  expressoesQueCombinam: number[];
  sexoRotulo: string | null;
  sobrenomes: SobrenomeMapa[];
  sobrenomesSequencia: string[];
  combinacoesLivres: string[];
  nomesPensados: string[];
  estilos: string[];
  nomeRegistrado: string | null;
  nomeParaTriangulo?: string;
}

function limpa(s: string | null | undefined): string {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

function nomeValido(s: string): boolean {
  return /^[A-Za-zÀ-ÖØ-öø-ÿ' ]{2,80}$/.test(s);
}

function rotuloData(situacao: string | null | undefined, tipo: string | null | undefined): string {
  if (situacao === 'nao_nasceu') return tipo === 'marcada' ? 'Data marcada' : 'Data prevista';
  return 'Data de nascimento';
}

/** Monta o mapa do bebê a partir das respostas do chat. Nunca lança erro. */
export function montarMapaBebe(e: EntradaMapaBebe): MapaBebe {
  const data = limpa(e.bebeData);
  const dataOk = Boolean(parseDataPt(data));
  const modoJanela = dataOk && e.bebeSituacao === 'nao_nasceu' && e.bebeDataTipo === 'prevista';

  let destino: MapaBebe['destino'] = null;
  let destinosJanela: MapaBebe['destinosJanela'] = null;
  let janelaDias: number | null = null;
  let expressoesQueCombinam: number[] = [];
  let destinoNum: number | null = null;
  if (dataOk) {
    try {
      destinoNum = calcularDestino(data);
      const copy = DESTINO_BEBE[chaveNumeroBebe(destinoNum)] ?? DESTINO_BEBE[1]!;
      destino = { numero: destinoNum, titulo: copy.titulo, resumo: copy.resumo };
      const linha = TABELA_HARMONIZACAO[destinoNum] ?? TABELA_HARMONIZACAO[chaveNumeroBebe(destinoNum)];
      expressoesQueCombinam = linha ? [...linha.favoravel] : [];
      if (modoJanela) {
        const j = gerarJanelaDatas(data);
        if (j) {
          const cont = new Map<number, number>();
          for (const d of j.datas) {
            const n = calcularDestino(d);
            cont.set(n, (cont.get(n) ?? 0) + 1);
          }
          janelaDias = j.datas.length;
          destinosJanela = [...cont.entries()]
            .map(([numero, dias]) => ({ numero, dias }))
            .sort((a, b) => b.dias - a.dias || a.numero - b.numero);
        }
      }
    } catch {
      destino = null;
    }
  }

  const pais: PaiOuMaeMapa[] = [];
  for (const [papel, bruto] of [
    ['Mãe', e.bebeMae],
    ['Pai', e.bebePai],
  ] as const) {
    const nome = limpa(bruto);
    if (!nome || !nomeValido(nome)) continue;
    try {
      const expressao = calcularExpressao(nome);
      pais.push({
        papel,
        nome,
        expressao,
        motivacao: calcularMotivacao(nome),
        sintonia: destinoNum != null ? avaliarCompatibilidade(expressao, destinoNum) : null,
      });
    } catch {
      /* ignora nome que não calcula */
    }
  }

  const listaSobrenomes = (e.bebeSobrenomes ?? []).map(limpa).filter((s) => s && nomeValido(s));
  const dataRef = dataOk ? data : '01/01/2000';
  let sobrenomes: SobrenomeMapa[] = [];
  let sobrenomesSequencia: string[] = [];
  let combinacoesLivres: string[] = [];
  if (listaSobrenomes.length > 0) {
    try {
      const comSeq = sobrenomesComSequencia(listaSobrenomes, dataRef);
      sobrenomes = listaSobrenomes.map((s) => ({
        sobrenome: s,
        expressao: calcularExpressao(s),
        sequencias: comSeq.find((x) => x.sobrenome === s)?.codigos ?? [],
      }));
      sobrenomesSequencia = [...new Set(comSeq.flatMap((x) => x.codigos))];
      combinacoesLivres = comSeq.length > 0 ? combinacoesLivresDeSobrenome(listaSobrenomes, dataRef) : [];
    } catch {
      sobrenomes = listaSobrenomes.map((s) => ({ sobrenome: s, expressao: 0, sequencias: [] }));
    }
  }

  const sexoRotulo = BEBE_SEXO_OPTIONS.find((o) => o.id === e.bebeSexo)?.label ?? null;
  const estilos = (e.bebeEstilos ?? [])
    .map((id) => BEBE_ESTILO_OPTIONS.find((o) => o.id === id)?.label)
    .filter((x): x is string => Boolean(x));
  const nomesPensados = (e.bebeNomesPais ?? []).map(limpa).filter(Boolean).slice(0, 5);
  const nomeRegistrado = limpa(e.bebeNomeRegistrado) || null;
  const situacaoRotulo =
    e.bebeSituacao === 'nao_nasceu'
      ? 'Ainda não nasceu'
      : e.bebeSituacao === 'nasceu_sem_registro'
        ? 'Já nasceu, sem registro'
        : e.bebeSituacao === 'nasceu_registrado'
          ? 'Já nasceu e foi registrado'
          : null;

  const etapas =
    pais.length +
    (situacaoRotulo ? 1 : 0) +
    (destino ? 1 : 0) +
    (sexoRotulo ? 1 : 0) +
    sobrenomes.length +
    estilos.length +
    nomesPensados.length;

  return {
    etapas,
    pais,
    situacaoRotulo,
    jaRegistrado: e.bebeSituacao === 'nasceu_registrado',
    data: dataOk ? data : null,
    dataRotulo: dataOk ? rotuloData(e.bebeSituacao, e.bebeDataTipo) : null,
    modoJanela,
    destino,
    destinosJanela,
    janelaDias,
    expressoesQueCombinam,
    sexoRotulo,
    sobrenomes,
    sobrenomesSequencia,
    combinacoesLivres,
    nomesPensados,
    estilos,
    nomeRegistrado,
  };
}

// ── Leitura do nome escolhido (DEV-359), mesmo padrão do manual em PDF ───────

export interface LeituraNomeBebe {
  nome: string;
  primeiroNome: string;
  /** As cinco pontas da estrela. */
  numeros: Array<{ rotulo: string; numero: number }>;
  arcano: {
    numero: number;
    nome: string;
    tema: string;
    ladoEmocional: string;
    observar: string;
    comoAcolher: string;
    conexoes: ConexaoArcanoNumero[];
  } | null;
  arquetipo: { nome: string; expressao: number; temperamento: string; comoApoiar: string };
  /** Cores que combinam com o nome (número de Expressão). */
  cores: CorNome[];
  /** Fica fora dos cinco números: compara a Expressão de quem cuida com a do nome do bebê. */
  convivencia: { texto: string; dica: string; numeros: string[] } | null;
}

export function montarLeituraNomeBebe(
  nomeCompleto: string,
  e: EntradaMapaBebe,
  /** Como a criança é chamada, quando o nome lido é uma forma harmonizada do registro. */
  chamadoDe?: string,
): LeituraNomeBebe | null {
  const nome = limpa(nomeCompleto);
  const data = limpa(e.bebeData);
  if (!nome || !parseDataPt(data)) return null;
  try {
    const n = calcularCincoNumeros(nome, data);
    if (n.destino == null || n.expressao == null || n.motivacao == null || n.missao == null || n.impressao == null) {
      return null;
    }
    const primeiro = nome.split(' ')[0]!;
    const g = (texto: string) => adaptGeneroTextoBebe(texto, e.bebeSexo);
    const regente = calcularTrianguloVida(nome).arcanoRegente;
    const leituraArcano = regente ? ARCANO_BEBE[regente] : undefined;
    const arq = arquetipoBebe(n.expressao);
    const cuidam = [limpa(e.bebeMae), limpa(e.bebePai)]
      .filter((x) => x && nomeValido(x))
      .map((x) => ({ quem: x.split(' ')[0]!, n: calcularExpressao(x) }));
    const conv = cuidam.length
      ? textoConvivenciaPaisBebe(cuidam.map((c) => c.n), n.expressao, n.destino, chamadoDe || primeiro)
      : null;
    return {
      nome,
      primeiroNome: primeiro,
      numeros: [
        { rotulo: 'Destino', numero: n.destino },
        { rotulo: 'Expressão', numero: n.expressao },
        { rotulo: 'Motivação', numero: n.motivacao },
        { rotulo: 'Missão', numero: n.missao },
        { rotulo: 'Impressão', numero: n.impressao },
      ],
      arcano:
        regente && leituraArcano
          ? {
              numero: regente,
              nome: getArcano(regente).nome,
              tema: leituraArcano.tema,
              ladoEmocional: g(textoArcanoBebe(leituraArcano.ladoEmocional, primeiro)),
              observar: g(leituraArcano.observar),
              comoAcolher: g(leituraArcano.comoAcolher),
              conexoes: conexoesArcanoNumeros({
                primeiroNome: primeiro,
                arcano: regente,
                destino: n.destino,
                expressao: n.expressao,
                motivacao: n.motivacao,
                missao: n.missao,
                impressao: n.impressao,
              }),
            }
          : null,
      arquetipo: { nome: arq.nome, expressao: n.expressao, temperamento: g(arq.temperamento), comoApoiar: g(arq.comoApoiar) },
      cores: coresDoNome(n.expressao),
      convivencia: conv
        ? {
            texto: g(conv.texto),
            dica: g(conv.dica),
            numeros: [
              ...cuidam.map((c) => `${c.quem} · Expressão ${c.n}`),
              `${chamadoDe || primeiro} · Expressão ${n.expressao}`,
            ],
          }
        : null,
    };
  } catch {
    return null;
  }
}
