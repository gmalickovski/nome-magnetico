import type { LeituraNomeArtistico, MapaArtistico } from '../../../../shared/interactive-engine/ramos/artistico-mapa.js';
import type { MapaBebe } from '../../../../shared/interactive-engine/ramos/bebe-mapa.js';
import type { NascimentoArtistico } from '../chat/artistic-suggestions-client.js';
import type { NomeBebeSelecionado } from '../chat/ChatBabyMapPanel.js';
import type {
  ChatReadingSummary,
  RadarAxesData,
  ResultPanelData,
} from '../chat/chat-types.js';
import type { HarmonySuggestionCardData } from '../../landing/ProductResultFrame.js';

import type { NomeComparadoNaJanela } from '../../../../backend/numerology/products/nome-bebe-chat/comparacao-janela.js';

export interface SavedAnalysisCandidateRow {
  nome: string;
  score: number;
  compatibilidade: string;
  expressao: number;
  motivacao: number;
  impressao: number;
  missao: number;
  bloqueios: number;
}

export interface SavedAnalysisPanelData {
  birthPanel: ResultPanelData | null;
  harmonizedPanel: ResultPanelData | null;
  showScoreCard: boolean;
  showStarDetail: boolean;
  starPanelData: ResultPanelData | null;
  isSuggestion: boolean;
  radarAxes: RadarAxesData | null;
  radarOverlayAxes: RadarAxesData | null;
  radarLabels?: Record<string, string>;
  radarShowNumericLabels: boolean;
  contextChips: string[];
  showRadar: boolean;
  readingSummary: ChatReadingSummary | null;
  showReadingSummary: boolean;
  chosenScore: number | null;
  baseScore: number | null;
  candidateSummary?: SavedAnalysisCandidateRow[];
  /** Análise do bebê: mesmo painel do chat, no lugar dos blocos do nome de adulto. */
  babyMap?: MapaBebe | null;
  babySelected?: NomeBebeSelecionado | null;
  babyWindowCandidates?: NomeComparadoNaJanela[];
  /** Nome artístico: mesmo painel do chat, com referência civil quando o caminho foi próximo. */
  artisticMap?: MapaArtistico | null;
  artisticBirth?: NascimentoArtistico | null;
  artisticSelected?: LeituraNomeArtistico | null;
}

export interface SavedAnalysisItem {
  id: string;
  pdfAnalysisId?: string | null;
  isSynthetic?: boolean;
  productType: string;
  productName: string;
  status: string;
  createdAt: string;
  dateFormatted: string;
  nomeExibido: string;
  birthName: string | null;
  birthDateFormatted: string | null;
  score: number | null;
  isV3: boolean;
  isFree: boolean;
  isFavorite: boolean;
  canFavorite: boolean;
  canDelete: boolean;
  isAnalystGenerated: boolean;
  /** DEV-317: de onde veio o nome do card (tag visível em Minhas análises). */
  origemNome?: 'nascimento' | 'sistema' | 'teste' | 'bebe' | 'artistico';
  recalculatedFromVersion: string | null;
  parentAnalysisId: string | null;
  errorMessage: string | null;
  cardData: HarmonySuggestionCardData | null;
  panelData: SavedAnalysisPanelData;
}
