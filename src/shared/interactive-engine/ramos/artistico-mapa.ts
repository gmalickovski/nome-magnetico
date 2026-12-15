/**
 * Painel do nome artístico (DEV-359). O nome artístico não é harmonização do nome civil: a
 * referência é o perfil artístico. Cálculo puro, sem IA e sem rede (mesmo padrão do `bebe-mapa.ts`).
 */

import { avaliarCandidatoLivre } from '../../../backend/numerology/products/shared/avaliar-candidato';
import { avaliarNome } from '../../../backend/numerology/score';
import { calcularTrianguloVida } from '../../../backend/numerology/triangle';
import { getArcano } from '../../../backend/numerology/arcanos';
import { getArquetipo } from '../../../backend/numerology/archetypes';
import {
  QUALIDADE_ARTISTICA_POR_EXPRESSAO,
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
}

const PERSONA: Record<string, string> = { feminino: 'Feminina', masculino: 'Masculina', neutro: 'Neutra ou ambígua' };
const TIPO: Record<string, string> = {
  proximo: 'Próximo do meu nome',
  diferente: 'Totalmente diferente',
  ambos: 'As duas coisas',
};

export interface MapaArtistico {
  etapas: number;
  personagem: boolean;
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
  const linhas = [
    area ? { rotulo: 'Área', valor: area } : null,
    detalhes.length ? { rotulo: 'Estilo', valor: detalhes.join(' · ') } : null,
    e.generoPersona ? { rotulo: 'Persona', valor: PERSONA[e.generoPersona] ?? e.generoPersona } : null,
    imagens.length ? { rotulo: 'Imagem', valor: imagens.join(' · ') } : null,
    e.tipoNomeArtistico ? { rotulo: 'Tipo de nome', valor: TIPO[e.tipoNomeArtistico] ?? e.tipoNomeArtistico } : null,
  ].filter((x): x is { rotulo: string; valor: string } => x !== null);
  return { etapas: linhas.length, personagem: e.areaArtistica === 'personagem', linhas };
}

export interface LeituraNomeArtistico {
  nome: string;
  nota: number;
  bloqueios: string[];
  numeros: Array<{ rotulo: string; numero: number }>;
  afinidade: { expressao: number; qualidade: string; nivel: string; texto: string };
  arquetipo: { nome: string; essencia: string };
  arcano: { numero: number; nome: string; palavraChave: string } | null;
  sintonia: 'favoravel' | 'neutro' | 'desfavoravel';
}

function nivelAfinidade(peso: number): string {
  if (peso >= 1) return 'Maior afinidade com a área';
  if (peso >= 0.8) return 'Alta afinidade com a área';
  if (peso >= 0.5) return 'Boa afinidade com a área';
  return 'Afinidade neutra com a área';
}

export function montarLeituraNomeArtistico(
  nome: string,
  dataNascimento: string,
  e: EntradaMapaArtistico,
): LeituraNomeArtistico | null {
  const limpo = nome.trim().replace(/\s+/g, ' ');
  if (!limpo || !/^\d{2}\/\d{2}\/\d{4}$/.test(dataNascimento.trim())) return null;
  try {
    const a = avaliarCandidatoLivre(limpo, dataNascimento.trim());
    const regente = calcularTrianguloVida(limpo).arcanoRegente;
    const arc = regente ? getArcano(regente) : null;
    const arq = getArquetipo(a.expressao);
    const area = rotuloArea(e) ?? 'artista';
    return {
      nome: limpo,
      nota: avaliarNome(limpo, dataNascimento.trim()).score_v3,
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
        nivel: nivelAfinidade(afinidadeExpressaoArea(a.expressao, e.areaArtistica)),
        texto: explicarAfinidade(a.expressao, e.areaArtistica, area.toLowerCase()),
      },
      arquetipo: { nome: arq.nome, essencia: arq.essencia },
      arcano: regente && arc ? { numero: regente, nome: arc.nome, palavraChave: arc.palavraChave } : null,
      sintonia: a.compatibilidade,
    };
  } catch {
    return null;
  }
}
