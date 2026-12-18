/**
 * Persistência local do chat v2 (DEV-235) — retoma após reload; zera só em reinício ou "Gerar análise".
 */

import type {
  ChatMessage,
  ChatReadingSummary,
  CandidateSuggestion,
  RadarAxesData,
  ReadingSummaryItem,
  ResultPanelData,
} from './chat-types.js';
import { INITIAL_COLLECT_STATE, type ChatCollectState } from './decide-live-bridge.js';

/** Bump quando copy/fluxo do palpite mudar (invalida sessões antigas com leitura duplicada). */
export const CHAT_SESSION_STORAGE_VERSION = 8 as const;

import { CHAT_PATHS, normalizeChatPath, type ChatPath } from './initial-chat-path.js';

const STORAGE_VERSION = CHAT_SESSION_STORAGE_VERSION;
export const CHAT_SESSION_CHANGED_EVENT = 'nm-chat-session-change';
function notifyChatSessionChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHAT_SESSION_CHANGED_EVENT));
}

export interface ChatInputDrafts {
  choices: Record<string, { ids: string[]; text?: string }>;
  babyParents?: { mae: string | null; pai: string | null };
  babyData?: { data: string; sobrenomes: string[]; nomesPais: string[]; nomeRegistrado: string | null };
}

export interface PersistedChatSession {
  version: typeof STORAGE_VERSION;
  savedAt: number;
  messages: ChatMessage[];
  answers: Record<string, string>;
  inputDrafts?: ChatInputDrafts;
  confirmedName: string;
  confirmedDate: string;
  draftNome: string;
  draftDate: string;
  draftGender: string;
  stepIndex: number;
  currentStepId: string;
  remaining: number;
  birthConfirmed: boolean;
  collectState: ChatCollectState;
  sobrenomesDetectados: string[];
  radarAxes: RadarAxesData | null;
  /** Só a quantidade; a data prevista já fica em collectState.bebeData. */
  babyWindowDays?: number;
  summaryItems: ReadingSummaryItem[];
  basePanel: ResultPanelData | null;
  birthReadingSummary?: ChatReadingSummary | null;
  harmonizedSummaries?: Record<string, ChatReadingSummary>;
  activeSuggestionId: string | null;
  suggestions: CandidateSuggestion[];
  manualChatKey?: string;
  manualSessionId?: string;
  manualUsed?: number;
  analysisId?: string;
  chatPhase?: 'onboarding' | 'free_paywall' | 'subscriber';
  freePdfDownloaded?: boolean;
  freeAnalysisId?: string;
}

export function chatSessionStorageKey(userId: string, path: ChatPath | null = null): string {
  return `nm-chat-v2:${userId}${path ? `:${path}` : ''}`;
}

function savedPath(session: PersistedChatSession): ChatPath | null {
  const collect = session.collectState;
  return normalizeChatPath(session.answers?.onboarding_caminho)
    ?? normalizeChatPath(collect?.motivoHarmonizacao)
    ?? null;
}

function readSession(key: string): PersistedChatSession | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  const parsed = JSON.parse(raw) as PersistedChatSession;
  if (!Array.isArray(parsed.messages) || parsed.version !== STORAGE_VERSION) {
    localStorage.removeItem(key);
    return null;
  }
  return {
    ...parsed,
    collectState: { ...INITIAL_COLLECT_STATE, ...(parsed.collectState ?? {}) },
    birthReadingSummary: parsed.birthReadingSummary ?? null,
    harmonizedSummaries: parsed.harmonizedSummaries ?? {},
  };
}

export function loadChatSession(userId: string, path: ChatPath | null = null): PersistedChatSession | null {
  if (!userId || typeof localStorage === 'undefined') return null;
  try {
    if (path) {
      const scoped = readSession(chatSessionStorageKey(userId, path));
      if (scoped) return scoped;
    }
    const legacyKey = chatSessionStorageKey(userId);
    const legacy = readSession(legacyKey);
    if (!legacy || savedPath(legacy) !== path) return null;
    if (path) {
      // Só remove o legado depois de gravar a cópia no caminho identificado.
      try {
        localStorage.setItem(chatSessionStorageKey(userId, path), JSON.stringify(legacy));
        localStorage.removeItem(legacyKey);
      } catch { /* Mesmo sem quota, o legado ainda pode ser retomado. */ }
    }
    return legacy;
  } catch {
    return null;
  }
}

/** Remonta a janela sem gravar outra cópia da data de nascimento prevista. */
export function restoreBabyWindow(
  session: Pick<PersistedChatSession, 'collectState' | 'babyWindowDays'>,
): { dias: number; centro: string } | null {
  const { bebeSituacao, bebeDataTipo, bebeData } = session.collectState;
  const dias = session.babyWindowDays;
  if (bebeSituacao !== 'nao_nasceu' || bebeDataTipo !== 'prevista' || !bebeData) return null;
  if (typeof dias !== 'number' || !Number.isSafeInteger(dias) || dias < 1) return null;
  return { dias, centro: bebeData };
}

export type ChatSessionSnapshotFields = Omit<PersistedChatSession, 'version' | 'savedAt'>;

export function buildPersistedChatSession(
  fields: ChatSessionSnapshotFields
): PersistedChatSession {
  return {
    version: STORAGE_VERSION,
    savedAt: Date.now(),
    ...fields,
  };
}

export function saveChatSession(userId: string, session: PersistedChatSession, path: ChatPath | null = null): void {
  if (!userId || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(chatSessionStorageKey(userId, path), JSON.stringify(session));
    notifyChatSessionChanged();
  } catch {
    // quota / private mode — falha silenciosa
  }
}

export function clearChatSession(userId: string, path: ChatPath | null = null): void {
  if (!userId || typeof localStorage === 'undefined') return;
  try {
    const legacyKey = chatSessionStorageKey(userId);
    const legacy = readSession(legacyKey);
    if (path) localStorage.removeItem(chatSessionStorageKey(userId, path));
    if (legacy && savedPath(legacy) === path) localStorage.removeItem(legacyKey);
    notifyChatSessionChanged();
  } catch {
    // ignore
  }
}

/**
 * Indica se há uma entrevista de Nome Social iniciada e ainda não concluída
 * no localStorage para trocar dinamicamente "+ Nova Análise" por "Retomar Análise".
 */
export function hasUnfinishedChatSession(userId: string, path?: ChatPath): boolean {
  if (!path && CHAT_PATHS.some((candidate) => hasUnfinishedChatSession(userId, candidate))) return true;
  const session = loadChatSession(userId, path);
  if (!session) return false;
  if (session.analysisId || session.currentStepId === 'conclusao') {
    return false;
  }
  return Boolean(
    session.birthConfirmed ||
      Object.keys(session.answers ?? {}).length > 0 ||
      (session.messages?.length ?? 0) > 1 ||
      (session.stepIndex ?? 0) > 0,
  );
}

/**
 * Sincroniza todos os links `[data-nm-header-cta="analise"]` da página atual
 * com o estado de entrevista em andamento no localStorage.
 */
export function syncAnaliseCtaLabels(
  root: ParentNode | null = typeof document !== 'undefined' ? document : null,
): boolean {
  if (!root || typeof localStorage === 'undefined') return false;
  const links = root.querySelectorAll<HTMLAnchorElement>('[data-nm-header-cta="analise"]');
  let anyUnfinished = false;
  links.forEach((link) => {
    const uid = link.dataset.userId ?? '';
    const unfinished = hasUnfinishedChatSession(uid);
    if (unfinished) anyUnfinished = true;
    const defaultLabel = link.dataset.defaultLabel || '+ Nova Análise';
    const resumeLabel = link.dataset.resumeLabel || 'Retomar Análise';
    const nextLabel = unfinished ? resumeLabel : defaultLabel;
    if (link.textContent?.trim() !== nextLabel) {
      link.textContent = nextLabel;
    }
  });
  return anyUnfinished;
}
