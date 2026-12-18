import type { ArchetypeSummary } from '../../../../shared/archetype-summary';
/**
 * DEV-235 · Tipos centrais do Chat Conversacional Nome Magnético (v2)
 */

import type { ReactNode } from 'react';

export interface ResultPanelData {
  arquetipo?: ArchetypeSummary | null;
  nome: string;
  score: number;
  expressao: number;
  destino: number;
  motivacao: number;
  missao: number;
  impressao: number;
  potencial: number;
  bloqueiosCount: number;
  bloqueios: Array<{
    codigo: string;
    titulo: string;
    triangulos?: string[];
  }>;
  vidaBloqueiosCodigos?: string[];
  trianguloVida: {
    topo: number;
    base: number[];
  };
  compatibilidade?: string;
  isHarmonized?: boolean;
}

export interface RadarAxesData {
  expressao: number;
  motivacao: number;
  destino: number;
  harmonia_triangulo: number;
  sequencias: number;
}

export interface ReadingSummaryItem {
  label: string;
  value: string;
}

/** Blocos numerológicos completos (painel lateral / drawer) — espelha buildChatReadingSummary. */
export interface ChatReadingSummary {
  nomeExibido: string;
  triangulos: {
    vida: ChatTrianguloData;
    pessoal: ChatTrianguloData;
    social: ChatTrianguloData;
    destino: ChatTrianguloData;
  };
  bloqueios: ChatBloqueioData[];
  licoesCarmicas: ChatLicaoCarmica[];
  tendenciasOcultas: ChatTendenciaOculta[];
  debitosCarmicos: ChatDebitoCarmico[];
  frequencias: Record<number, number>;
  arcanos: Record<
    number,
    {
      numero: number;
      nome: string;
      palavraChave: string;
      descricao: string;
      desafio: string;
    }
  >;
}

export interface ChatTrianguloData {
  tipo: string;
  linhas: number[][];
  arcanoRegente: number | null;
  arcanosDoMinantes: number[];
  sequenciasNegativas: string[];
  arcanosDePassagem?: number[];
  arcanoAtual?: {
    numero: number | null;
    periodo: string;
    idadeInicio: number;
    idadeFim: number;
  } | null;
  contagemSequencias?: Record<string, number>;
}

export interface ChatBloqueioData {
  codigo: string;
  titulo: string;
  descricao: string;
  triangulos: string[];
  aspectoSaude?: string;
  repeticoesPortriangulo?: Partial<Record<string, number>>;
  totalOcorrencias?: number;
}

export interface ChatLicaoCarmica {
  numero: number;
  titulo: string;
  descricao: string;
  comoTrabalhar: string;
}

export interface ChatTendenciaOculta {
  numero: number;
  frequencia: number;
  titulo: string;
  descricao: string;
  comoEquilibrar: string;
}

export interface ChatDebitoCarmico {
  numero: number;
  titulo: string;
  descricao: string;
  fontes?: string[];
  fixo?: boolean;
}

export interface CandidateSuggestion {
  origem?: 'manual' | 'gerado';
  /** DEV-321: seção do ramo artístico (nomes próximos do nascimento ou nomes novos). */
  secao?: 'proximo' | 'novo';
  tecnica?: string;
  afinidade?: number;
  explicacao?: string;
  /** DEV-326: grupo do caminho do bebê e dias bons da janela de datas. */
  grupoBebe?: 'seu' | 'harmonizado' | 'menina' | 'menino' | 'neutro';
  diasBons?: number;
  diasTotal?: number;
  /** DEV-359: situação em cada dia da janela do parto (calendário). */
  calendario?: import('../../../../shared/nome-bebe/calendario').DiaNome[];
  /** DEV-359: sobrenomes que ficaram fora da sugestão por formarem sequência. */
  provaEstilo?: string;
  sobrenomesOmitidos?: string[];
  bloqueiosCodigos?: string[];
  scoreVersion?: 'v3';
  radarAxes?: RadarAxesData;
  id: string;
  nome: string;
  score: number;
  expressao: number;
  compatibilidade: string;
  bloqueiosEliminados: number;
  bloqueiosRestantes: number;
  arcanosPositivos: number;
  dimensoes: {
    amor: number;
    carreira: number;
    espiritual: number;
  };
  destaque?: string;
  /** DEV-301: sugestão de maior nota entre as oferecidas. */
  maiorNota?: boolean;
  /** DEV-317: maior nota entre as que atendem à entrevista. */
  principal?: boolean;
  panel: ResultPanelData;
}

export type MessageSender = 'assistant' | 'user';

export type MessageType =
  | 'text'
  | 'text_input'
  | 'date_input'
  | 'profile_confirm'
  | 'birth_card'
  | 'guess'
  | 'pills'
  | 'questionnaire'
  | 'suggestions'
  | 'free_birth_analysis'
  | 'free_paywall'
  | 'free_post_pdf'
  | 'custom';

export interface ChatMessage {
  id: string;
  sender: MessageSender;
  type: MessageType;
  content: string;
  eyebrow?: string;
  wide?: boolean;
  stepId?: string;
  timestamp?: number;
  options?: Array<{ id: string; label: string; p?: number }>;
  hypotheticalText?: string;
  customNode?: ReactNode;
}

export interface NextQuestionSpec {
  id: string;
  tipo: 'texto' | 'escolha' | 'palpite' | 'nome_data' | 'conclusao' | 'questionnaire';
  prompt: string;
  eyebrow?: string;
  wide?: boolean;
  options?: Array<{ id: string; label: string; p?: number }>;
  palpiteTexto?: string;
  mode?: 'single' | 'multi';
  maxSelect?: number;
  minSelect?: number;
  allowOther?: boolean;
  otherMaxLength?: number;
  caption?: string;
  needsArtisticName?: boolean;
}

export interface DecideLiveResponse {
  next_step: string;
  remaining: number;
  reading: string;
  radarAxes: RadarAxesData | null;
  summary: ReadingSummaryItem[];
  readingSummary?: ChatReadingSummary;
  panel?: ResultPanelData;
  previewTop3: CandidateSuggestion[];
  semOpcoesElegiveis?: boolean;
  scoreNascimento?: number;
  /** DEV-301: nota mínima de qualquer sugestão (piso 70 / acima do nascimento). */
  scoreMinimoSugestao?: number;
  analysisId?: string;
  next_question?: NextQuestionSpec;
  providerUsed?: string;
}
