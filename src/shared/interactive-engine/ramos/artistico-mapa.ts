/**
 * Painel do nome artístico (DEV-359). O nome artístico não é harmonização do nome civil: a
 * referência é o perfil artístico. Cálculo puro, sem IA e sem rede (mesmo padrão do `bebe-mapa.ts`).
 */

import { montarFasesDoTrianguloVida, selecionarFasesDaCarreira } from '../../fases-triangulo-vida';
import { computeContextualRadarAxes, motorRadarToRecord, type MotorRadarKey } from '../motor-radar';
import { dataPtValida } from './bebe';
import { rotuloAfinidadeArtistica } from './artistico-rotulos';
import { avaliarCandidatoLivre, type AvaliacaoCandidato } from '../../../backend/numerology/products/shared/avaliar-candidato';
import { avaliarNome } from '../../../backend/numerology/score';
import { calcularTrianguloVida } from '../../../backend/numerology/triangle';
import { getArcano } from '../../../backend/numerology/arcanos';
import { getArquetipo } from '../../../backend/numerology/archetypes';
import {
  QUALIDADE_ARTISTICA_POR_EXPRESSAO,
  ARQUETIPO_NO_PALCO,
  afinidadeExpressaoArea,
  explicarAfinidade,
} from '../../../backend/numerology/products/nome-artistico/afinidade-area';
import {
  labelAreaArtistica,
  labelDetalheArtistico,
  labelImagemArtistica,
} from './artistico';

export interface EntradaMapaArtistico {
  areaArtistica?: string | null;
  areaArtisticaOutro?: string | null;
  detalheArtistico?: string[];
  generoPersona?: string | null;
  imagemArtistica?: string[];
  tipoNomeArtistico?: string | null;
  nomeUsoBase?: string | null;
  sobrenomesObrigatorios?: string[];
  preferenciasAssinatura?: string[];
  outrosUsos?: string[];
}

const PERSONA: Record<string, string> = { feminino: 'Feminina', masculino: 'Masculina', neutro: 'Neutra ou ambígua' };
const TIPO: Record<string, string> = {
  proximo: 'Próximo do meu nome',
  diferente: 'Totalmente diferente',
  ambos: 'As duas coisas',
};

const USOS: Record<string, string> = {
  empresa_cnpj: 'Empresa ou CNPJ',
  contratos: 'Contratos',
  redes_sociais: 'Redes sociais',
  registro_marca: 'Registro de marca',
  documentos: 'Documentos',
};
const PREFERENCIAS: Record<string, string> = {
  manter_primeiro_nome: 'Manter o primeiro nome',
  sem_acento: 'Grafia sem acento',
};

export interface MapaArtistico {
  etapas: number;
  personagem: boolean;
  origem?: 'salva';
  outrosUsos?: string[];
  linhas: Array<{ rotulo: string; valor: string }>;
}

export function rotuloArea(e: EntradaMapaArtistico): string | null {
  if (!e.areaArtistica) return null;
  if (e.areaArtistica === 'area_artistica_outro' || e.areaArtistica === 'outra') {
    return e.areaArtisticaOutro?.trim() || 'Outra área';
  }
  return labelAreaArtistica(e.areaArtistica);
}

export function montarMapaArtistico(e: EntradaMapaArtistico): MapaArtistico {
  const area = rotuloArea(e);
  const detalhes = (e.detalheArtistico ?? [])
    .map((id) => labelDetalheArtistico(e.areaArtistica, id))
    .filter((x): x is string => Boolean(x));
  const imagens = (e.imagemArtistica ?? []).map(labelImagemArtistica).filter((x): x is string => Boolean(x));
  const usos = (e.outrosUsos ?? []).map((id) => USOS[id]).filter(Boolean);
  const preferencias = (e.preferenciasAssinatura ?? []).map((id) => PREFERENCIAS[id]).filter(Boolean);
  const linhas = [
    area ? { rotulo: 'Área', valor: area } : null,
    detalhes.length ? { rotulo: 'Estilo', valor: detalhes.join(' · ') } : null,
    e.generoPersona ? { rotulo: 'Persona', valor: PERSONA[e.generoPersona] ?? e.generoPersona } : null,
    imagens.length ? { rotulo: 'Imagem', valor: imagens.join(' · ') } : null,
    e.tipoNomeArtistico ? { rotulo: 'Tipo de nome', valor: TIPO[e.tipoNomeArtistico] ?? e.tipoNomeArtistico } : null,
    e.nomeUsoBase?.trim() ? { rotulo: 'Como te chamam', valor: e.nomeUsoBase.trim() } : null,
    e.tipoNomeArtistico !== 'diferente' && e.sobrenomesObrigatorios?.length
      ? { rotulo: 'Sobrenomes', valor: e.sobrenomesObrigatorios.join(' · ') } : null,
    preferencias.length ? { rotulo: 'Preferências', valor: preferencias.join(' · ') } : null,
    usos.length ? { rotulo: 'Onde usar', valor: usos.join(' · ') } : null,
  ].filter((x): x is { rotulo: string; valor: string } => x !== null);
  return { etapas: linhas.length, personagem: e.areaArtistica === 'personagem', outrosUsos: e.outrosUsos, linhas };
}

export interface BlocoComplementarArtistico {
  titulo: string;
  contexto: string;
  itens: string[];
}

const ORIGEM_DEBITO: Record<AvaliacaoCandidato['debitosCarmicos'][number]['fontes'][number], string> = {
  dia_natalicio: 'dia de nascimento', destino: 'Destino', motivacao: 'Motivação', expressao: 'Expressão',
};

/** Apresentação das leituras já calculadas, compartilhada por painel e PDF. */
export function leiturasComplementaresArtisticas(
  a: Pick<AvaliacaoCandidato, 'bloqueios' | 'licoesCarmicas' | 'tendenciasOcultas' | 'debitosCarmicos'>,
): BlocoComplementarArtistico[] {
  return [
    {
      titulo: 'Sequências que pedem atenção',
      contexto: 'São repetições no Triângulo da Vida. A leitura é simbólica, não uma previsão.',
      itens: [...new Set(a.bloqueios.filter((b) => b.triangulos.includes('vida')).map((b) => b.codigo))],
    },
    {
      titulo: 'Débitos Kármicos',
      contexto: 'Dia e Destino vêm da data; Expressão e Motivação vêm da grafia. Trocar o nome não muda a data.',
      itens: a.debitosCarmicos.map((d) => `${d.titulo.replace(/^Débito Kármico /, '')} · ${d.fontes.map((f) => ORIGEM_DEBITO[f]).join(' e ')}`),
    },
    {
      titulo: 'Lições Kármicas',
      contexto: 'Números de 1 a 9 ausentes na grafia. Na tradição, são temas para desenvolver, não limitações.',
      itens: a.licoesCarmicas.map((l) => l.titulo.replace(/^Lição Kármica /, '')),
    },
    {
      titulo: 'Tendências Ocultas',
      contexto: 'Números que aparecem pelo menos quatro vezes nas letras do nome.',
      itens: a.tendenciasOcultas.map((t) => `${t.numero} · ${t.frequencia} ocorrências · ${t.titulo.replace(/^Tendência Oculta \d+\s*[—–-]\s*/, '')}`),
    },
  ];
}

export function calcularRadarNomeArtistico(nome: string, data: string): {
  axes: Record<MotorRadarKey, number>; score: number;
} | null {
  const limpo = nome.trim().replace(/\s+/g, ' ');
  if (!limpo || !dataPtValida(data)) return null;
  return {
    axes: motorRadarToRecord(computeContextualRadarAxes(limpo, data, null)),
    score: avaliarNome(limpo, data).score_v3,
  };
}

export interface LeituraNomeArtistico {
  nome: string;
  nota: number;
  radar: Record<MotorRadarKey, number> | null;
  radarNascimento?: NonNullable<ReturnType<typeof calcularRadarNomeArtistico>>;
  bloqueios: string[];
  numeros: Array<{ rotulo: string; numero: number }>;
  afinidade: { expressao: number; qualidade: string; nivel: string; texto: string };
  arquetipo: { nome: string; essencia: string; palco?: { presenca: string; publico: string; cuidado: string } };
  leiturasComplementares: BlocoComplementarArtistico[];
  arcano: { numero: number; nome: string; palavraChave: string } | null;
  sintonia: 'favoravel' | 'neutro' | 'desfavoravel';
  fasesCarreira: Array<{ indice: number; numero: number; idadeInicio: number; idadeFim: number; atual: boolean; titulo: string; tema: string }>;
}

export function montarLeituraNomeArtistico(
  nome: string,
  dataNascimento: string,
  e: EntradaMapaArtistico,
  nomeCivilDaAnalise?: string | null,
): LeituraNomeArtistico | null {
  const limpo = nome.trim().replace(/\s+/g, ' ');
  if (!limpo || !/^\d{2}\/\d{2}\/\d{4}$/.test(dataNascimento.trim())) return null;
  try {
    const a = avaliarCandidatoLivre(limpo, dataNascimento.trim());
    const data = dataNascimento.trim();
    const triangulo = calcularTrianguloVida(limpo, dataPtValida(data) ? data : undefined);
    const regente = triangulo.arcanoRegente;
    const indiceAtual = triangulo.arcanoAtual?.indice;
    const fasesCarreira = indiceAtual === undefined ? [] :
      selecionarFasesDaCarreira(montarFasesDoTrianguloVida(triangulo.arcanosDePassagem, indiceAtual), indiceAtual)
        .map(({ indice, numero, idadeInicio, idadeFim, atual }) => {
          const arcano = getArcano(numero);
          return { indice, numero, idadeInicio, idadeFim, atual, titulo: arcano.nome, tema: arcano.palavraChave };
        });
    const arc = regente ? getArcano(regente) : null;
    const arq = getArquetipo(a.expressao);
    const area = rotuloArea(e) ?? 'artista';
    const radarNascimento = nomeCivilDaAnalise ? calcularRadarNomeArtistico(nomeCivilDaAnalise, data) : null;
    return {
      nome: limpo,
      nota: avaliarNome(limpo, dataNascimento.trim()).score_v3,
      ...(radarNascimento ? { radarNascimento } : {}),
      radar: dataPtValida(data) ? motorRadarToRecord(computeContextualRadarAxes(limpo, data, null)) : null,
      bloqueios: a.bloqueios.map((b) => b.codigo),
      numeros: [
        { rotulo: 'Destino', numero: a.destino },
        { rotulo: 'Expressão', numero: a.expressao },
        { rotulo: 'Motivação', numero: a.motivacao },
        { rotulo: 'Missão', numero: a.missao },
        { rotulo: 'Impressão', numero: a.impressao },
      ],
      afinidade: {
        expressao: a.expressao,
        qualidade: QUALIDADE_ARTISTICA_POR_EXPRESSAO[a.expressao] ?? '',
        nivel: `${rotuloAfinidadeArtistica(afinidadeExpressaoArea(a.expressao, e.areaArtistica))} com a área`,
        texto: explicarAfinidade(a.expressao, e.areaArtistica, area.toLowerCase()),
      },
      arquetipo: { nome: arq.nome, essencia: arq.essencia, palco: ARQUETIPO_NO_PALCO[a.expressao] },
      leiturasComplementares: leiturasComplementaresArtisticas(a),
      arcano: regente && arc ? { numero: regente, nome: arc.nome, palavraChave: arc.palavraChave } : null,
      sintonia: a.compatibilidade,
      fasesCarreira,
    };
  } catch {
    return null;
  }
}
