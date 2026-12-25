import { ChatArtisticPanel } from './ChatArtisticPanel.js';
import { FluxoErrorBoundary } from '../FluxoErrorBoundary.js';
import { httpError, reportFrontError, type CaminhoChat } from '../../../lib/report-front-error.js';
import { rolarAoFimDoPainel, rolarNoPainel, travarRolagemDaMoldura } from './rolar-no-painel.js';
import { montarMapaArtistico, montarLeituraNomeArtistico } from '../../../../shared/interactive-engine/ramos/artistico-mapa.js';
import { NOME_SOCIAL_MAX_MANUAIS, normalizarChaveNome, validarNomeManual } from '../../../../shared/nome-social/manual-name-limits';
import { resolveRadarContext } from '../../../../shared/interactive-engine/radar-context';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import type {
  ChatMessage,
  ChatReadingSummary,
  ResultPanelData,
  RadarAxesData,
  ReadingSummaryItem,
  CandidateSuggestion,
  DecideLiveResponse,
} from './chat-types.js';
import { fetchChatReadingSummary } from './chat-reading-summary-client.js';
import { isDemoChatUser } from './demo-chat-utils.js';
import { ChatProgress } from './ChatProgress.js';
import { ChatRestartButton } from './ChatRestartButton.js';
import { publishDesktopHeader, clearDesktopHeader } from '../../../lib/desktop-header-store.js';
import MobileDockActionBridge from '../MobileDockActionBridge.js';
import { buildChatPdfAnalyzePayload } from './chat-pdf-persist.js';
import {
  chatSuggestionsToExportNames,
  chatSuggestionsExportFingerprint,
  mergeChatSuggestionsCumulative,
} from './chat-export-suggestions.js';
import {
  buildChatPdfEnsureKey,
  clearChatPdfEnsureInflight,
  runChatPdfEnsureOnce,
} from './chat-pdf-ensure-client.js';
import { useDockRestartForSummary } from './useDockRestartForSummary.js';
import {
  buildChatDockLayout,
  resolveChatDockScreen,
  type DockPrimaryActionId,
  type DockSecondaryActionId,
} from './mobile-dock-screen.js';
import {
  MobileReadingBottomSheet,
  type ReadingSheetCardHeader,
  type ReadingSheetSnap,
  type SummaryPanelCloseMethod,
} from './MobileReadingBottomSheet.js';
import { ChatReadingHeaderTrigger } from './ChatReadingHeaderTrigger.js';
import { useMobileKeyboardOpen } from './useMobileKeyboardOpen.js';
import { NmBubble } from './NmBubble.js';
import { UserBubble } from './UserBubble.js';
import { GuessButtons } from './GuessButtons.js';
import { ChatInlineDateReply } from './ChatInlineDateReply.js';
import { ChatProfileConfirmBlock } from './ChatProfileConfirmBlock.js';
import {
  validateBirthDate,
  validateBirthName,
  validateGender,
} from './chat-onboarding-validation.js';
import { SuggestionPicker } from './SuggestionPicker.js';
import { ChatSidebarSection } from './ChatSidebarSection.js';
import { montarLeituraNomeBebe, montarMapaBebe } from '../../../../shared/interactive-engine/ramos/bebe-mapa.js';
import { useTextosPainel } from '../../../lib/useTextosPainel';
import { ChatSidebarPanelChrome } from './ChatSidebarPanelChrome.js';
import { chatProgressSteps, isInteractionPending, isOnboardingStepId } from './chat-interaction-pending.js';
import { ChatStepInteraction, ChatChoicePills } from './ChatStepInteraction.js';
import { CHAT_PATH_LINKS, CHAT_PATH_TITLES, normalizeChatPath, resolveInitialChatPath } from './initial-chat-path.js';
import {
  INITIAL_COLLECT_STATE,
  applyAnswerToCollectState,
  applyBebeDados,
  applyBebePais,
  routeBabyLocally,
  applyQuestionnaireStep,
  buildDecideLiveBody,
  buildRegenerateRequestBody,
  isRegeneratePoolExhausted,
  mapDecideLiveResponse,
  mapRegenerateApiToCandidates,
  mergeCollectFromApi,
  shouldShowRadar,
  type ChatCollectState,
} from './decide-live-bridge.js';
import { podePedirGerarMais } from '../../../../shared/nome-social/gerar-mais-limits.js';
import {
  NOTICE_CRIANDO_NOMES_ARTISTICOS,
  artisticNamesNotice,
  artisticoNascimentoDoPainel,
  buildArtisticNamesBody,
  isRamoArtisticoCollect,
  mapArtisticNamesToCandidates,
  type RawArtisticNamesResponse,
} from './artistic-suggestions-client.js';
import { ChatAdaptivePills } from './ChatAdaptivePills.js';
import { BabyDataForm } from './BabyDataForm.js';
import { BabyParentsForm } from './BabyParentsForm.js';
import { ChatBabyMapIntro } from './ChatBabyMapPanel.js';
import { ChatBabyWindowComparison } from './ChatBabyWindowComparison.js';
import {
  NOTICE_CALCULANDO_NOMES_BEBE,
  babyNamesNotice,
  buildBabyNamesBody,
  buildManualBabyNameBody,
  mapManualBabyName,
  isRamoBebeCollect,
  mapBabyNamesToCandidates,
  normalizarSugestoesBebeSalvas,
  type RawBabyNamesResponse,
} from './baby-suggestions-client.js';
import {
  avisoBebePorSituacao,
  resumoDadosBebe,
  resumoDadosPais,
  sobrenomesSugeridosBebe,
  type DadosBebe,
  type DadosPais,
} from '../../../../shared/interactive-engine/ramos/bebe.js';
import {
  POST_BIRTH_FLOW_STEPS,
  getPreviousFlowStep,
  planBackNavigation,
  rewindCollectStateToStep,
  type PostBirthFlowStep,
} from './chat-dock-step-back.js';
import {
  MOTIVO_HARMONIZACAO_OPTIONS,
  PREFERENCIAS_ARTISTICAS_LEGADO_PROMPT,
  QUESTIONNAIRE_STEP_ORDER,
  detectShownBlockTransitions,
  resolveBlockTransition,
  precisaAvisoArtisticoContratos,
  type BlockTransitionId,
} from '../../../../shared/interactive-engine/questionnaire-adaptive.js';
import {
  computeChatRevealDelayMs,
  sleepMs,
} from './chat-reveal-delay.js';
import {
  computeContextualRadarAxes,
  computeMotorRadarAxes,
  getRadarAxisLabels,
  motorRadarToRecord,
} from '../../../../shared/interactive-engine/motor-radar.js';
import { buildQuestionnaireContextChips } from '../../../../shared/interactive-engine/questionnaire-context-chips.js';
import {
  buildPersistedChatSession,
  CHAT_SESSION_STORAGE_VERSION,
  clearChatSession,
  chatSessionStorageKey,
  hasUnfinishedChatSession,
  restoreBabyWindow,
  loadChatSession,
  saveChatSession,
  type ChatSessionSnapshotFields,
  type ChatInputDrafts,
  type PersistedChatSession,
} from './chat-session-storage.js';
import {
  buildPaywallCheckoutHref,
  fetchNomeSocialPriceLabel,
  pickMotorHighlights,
  trackFreePdfClicked,
  trackPaywallCtaClicked,
  trackPaywallDismissed,
  trackPaywallShown,
  type PaywallSurface,
} from './chat-paywall-utils.js';
import {
  CHAT_RESUME_POLL_DELAYS_MS,
  fetchChatResumeState,
  fetchNomeSocialAccessActive,
  isChatResumeReturn,
  isCheckoutSuccessReturn,
  markChatResumePdfGenerated,
  pollChatResumePaid,
  pollProductAccessActive,
  PAYMENT_ACCESS_POLL_DELAYS_MS,
  resolveChatPhaseFromSession,
  stripCheckoutSuccessQuery,
  type ChatResumeChoicePayload,
} from './chat-free-access.js';
import { ChatFreeBirthAnalysisBody } from './ChatFreeBirthAnalysisBody.js';
import { ChatFreePaywallBubble } from './ChatFreePaywallBubble.js';
import { ChatPaywallStickyDesktop } from './ChatPaywallStickyDesktop.js';
import { ChatPaywallSidebarCta } from './ChatPaywallSidebarCta.js';
import { capturePostHogEvent, capturePurchaseReturn, setFunnelCaminho } from '../../../lib/analytics.js';
import { fetchWithAuth } from '../../../lib/auth-fetch.js';
import { Button } from '../../ui/Button.js';
import { Modal } from '../../ui/Modal.js';
import {
  ChatPdfStickyDesktop,
  useChatPdfCta,
  waitAnalysisCompleteForPdf,
} from './ChatPdfCta.js';
import {
  ChatPdfPreparingOverlay,
  type ChatPdfOverlayPhase,
} from './ChatPdfPreparingOverlay.js';

export interface NomeSocialChatProps {
  birthName?: string;
  birthDate?: string;
  profileGender?: string;
  userId?: string;
  /** Painel SSR do nome de nascimento (score_v3 oficial). */
  initialBirthPanel?: ResultPanelData | null;
  /** false = fluxo gratuito (CTA leva ao checkout existente). */
  isSubscriber?: boolean;
  accessVerificationUnavailable?: boolean;
  hasExplicitResume?: boolean;
  emailConfirmed?: boolean;
  /** DEV-326: pergunta inicial de caminho (meu nome, nome artístico, bebê). Vem do servidor. */
  caminhoInicialAtivo?: boolean;
  /** DEV-339: caminho inicial vindo da URL (`?caminho=dia_a_dia|artistico|bebe`). */
  initialCaminho?: string;
}

const GENDER_OPTIONS = [
  { id: 'Feminino', label: 'Feminino' },
  { id: 'Masculino', label: 'Masculino' },
  { id: 'Neutro', label: 'Prefiro não informar / Outro' },
];

/**
 * DEV-326: primeira mensagem do chat. O caminho vem ANTES de qualquer confirmação de nome; cada
 * caminho pede depois o que precisa (a certidão do usuário ou o nome da mãe e do pai).
 * Só para assinantes e com o fluxo ligado; o fluxo gratuito continua começando pela certidão.
 */
function buildCaminhoInicialMessages(): ChatMessage[] {
  return [
    {
      id: 'msg-caminho-inicial',
      sender: 'assistant',
      type: 'pills',
      stepId: 'onboarding_caminho',
      eyebrow: 'COMEÇANDO',
      wide: true,
      content: 'O que você quer fazer hoje?',
      options: MOTIVO_HARMONIZACAO_OPTIONS.map((o) => ({ id: o.id, label: o.label })),
    },
  ];
}

function buildInitialOnboardingMessages(birthName: string, birthDate: string): ChatMessage[] {
  if (birthName.trim() && birthDate.trim()) {
    return [
      {
        id: 'msg-profile-confirm',
        sender: 'assistant',
        type: 'profile_confirm',
        stepId: 'onboarding_confirm',
        eyebrow: 'CERTIDÃO DE NASCIMENTO',
        wide: true,
        content: 'Antes de começarmos, vamos confirmar seus dados de certidão.',
      },
    ];
  }

  return [
    {
      id: 'msg-ask-nome',
      sender: 'assistant',
      type: 'text_input',
      stepId: 'onboarding_nome',
      eyebrow: 'CERTIDÃO DE NASCIMENTO',
      wide: true,
      content: 'Como está seu nome completo exatamente na certidão de nascimento?',
    },
  ];
}

/**
 * Quantas sugestões o sistema já mostrou, para o teto de "Gerar outras opções". Nome testado pela
 * pessoa e nome trazido pelos pais (ou o registrado) são leituras, não sugestões.
 */
const caminhoDe = (c: ChatCollectState): CaminhoChat =>
  isRamoBebeCollect(c) ? 'bebe' : isRamoArtisticoCollect(c) ? 'artistico' : 'dia_a_dia';

const contarSugestoesDoSistema = (lista: ReadonlyArray<{ origem?: string; grupoBebe?: string }>) =>
  lista.filter((s) => s.origem !== 'manual' && s.grupoBebe !== 'seu').length;

function NomeSocialChatInner({
  birthName: initialBirthName = '',
  birthDate: initialBirthDate = '',
  profileGender: initialProfileGender = '',
  userId = '',
  initialBirthPanel = null,
  isSubscriber = true,
  accessVerificationUnavailable = false,
  hasExplicitResume = false,
  emailConfirmed = true,
  caminhoInicialAtivo = false,
  initialCaminho,
}: NomeSocialChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const initialCaminhoAppliedRef = useRef(false);
  const scopedPath = caminhoInicialAtivo && isSubscriber && !hasExplicitResume
    ? normalizeChatPath(initialCaminho) : null;
  const [restoredPathDraft, setRestoredPathDraft] = useState(false);
  const [confirmedName, setConfirmedName] = useState(initialBirthName);
  const [confirmedDate, setConfirmedDate] = useState(initialBirthDate);
  const [draftNome, setDraftNome] = useState(initialBirthName);
  const [draftDate, setDraftDate] = useState(initialBirthDate);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [inputDrafts, setInputDrafts] = useState<ChatInputDrafts>({ choices: {} });

  const [stepIndex, setStepIndex] = useState(0);
  const [currentStepId, setCurrentStepId] = useState('nome_nascimento');
  const [remaining, setRemaining] = useState(7);
  const totalSteps = QUESTIONNAIRE_STEP_ORDER.length + 1;

  const [birthConfirmed, setBirthConfirmed] = useState(false);
  const [collectState, setCollectState] = useState<ChatCollectState>(INITIAL_COLLECT_STATE);
  const [sobrenomesDetectados, setSobrenomesDetectados] = useState<string[]>([]);
  const [radarAxes, setRadarAxes] = useState<RadarAxesData | null>(null);
  const [radarOverlayAxes, setRadarOverlayAxes] = useState<RadarAxesData | null>(null);
  const [summaryItems, setSummaryItems] = useState<ReadingSummaryItem[]>([]);
  const [birthReadingSummary, setBirthReadingSummary] = useState<ChatReadingSummary | null>(
    null
  );
  const [harmonizedSummaries, setHarmonizedSummaries] = useState<
    Record<string, ChatReadingSummary>
  >({});
  const [readingSummaryLoading, setReadingSummaryLoading] = useState(false);
  const [basePanel, setBasePanel] = useState<ResultPanelData | null>(initialBirthPanel);
  const [activeSuggestionId, setActiveSuggestionId] = useState<string | null>(null);
  const [manualChatKey, setManualChatKey] = useState('');
  const [manualSessionId, setManualSessionId] = useState<string | undefined>();
  const [manualUsed, setManualUsed] = useState(0);
  const [manualDraft, setManualDraft] = useState('');
  const [manualNotice, setManualNotice] = useState<string | null>(null);
  // DEV-317: rola até as sugestões quando a análise termina e até o card do nome testado.
  const [scrollSistemaToken, setScrollSistemaToken] = useState(0);
  const [scrollCandidato, setScrollCandidato] = useState<{ id: string; n: number } | null>(null);
  const [manualLoading, setManualLoading] = useState(false);
  const manualLock = useRef(false);
  const manualAbort = useRef<AbortController | null>(null);
  const [suggestions, setSuggestions] = useState<CandidateSuggestion[]>([]);
  const [babyJanela, setBabyJanela] = useState<{ dias: number; centro: string } | null>(null);
  const [regenerateNotice, setRegenerateNotice] = useState<string | null>(null);
  const [pdfCircleExiting, setPdfCircleExiting] = useState(false);
  const [analysisId, setAnalysisId] = useState<string | undefined>(undefined);
  const lastAnalyzeSuggestionsFingerprintRef = useRef<string | null>(null);
  const lastAnalyzeSelectedNameRef = useRef<string | null>(null);
  const [paidAccessActive, setPaidAccessActive] = useState(isSubscriber);
  const [paymentConfirming, setPaymentConfirming] = useState(false);
  const [paymentPendingNotice, setPaymentPendingNotice] = useState<string | null>(null);
  const [resumeAttempt, setResumeAttempt] = useState(0);
  const [resumeUnresolved, setResumeUnresolved] = useState(accessVerificationUnavailable || hasExplicitResume);
  const reportedCheckoutReturnRef = useRef(false);
  const [resumeChoice, setResumeChoice] = useState<ChatResumeChoicePayload | null>(null);
  const autoPdfTriggeredRef = useRef<Set<string>>(new Set());
  const [chatPhase, setChatPhase] = useState<'onboarding' | 'free_paywall' | 'subscriber'>(
    isSubscriber ? 'subscriber' : 'onboarding'
  );
  const [freePdfDownloaded, setFreePdfDownloaded] = useState(false);
  const [freeAnalysisId, setFreeAnalysisId] = useState<string | undefined>(undefined);
  const [paywallPriceLabel, setPaywallPriceLabel] = useState('');
  const [paywallStickyVisible, setPaywallStickyVisible] = useState(false);
  const [freePdfLoading, setFreePdfLoading] = useState(false);
  const [freePdfOverlayPhase, setFreePdfOverlayPhase] = useState<ChatPdfOverlayPhase>('idle');
  const freePdfRunLockRef = useRef(false);
  const freePdfAbortRef = useRef<AbortController | null>(null);

  const [loading, setLoading] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [readingSnap, setReadingSnap] = useState<ReadingSheetSnap>('closed');
  const [sheetHeaderFromCard, setSheetHeaderFromCard] = useState<ReadingSheetCardHeader | null>(null);
  const [scrollHarmonizedOnEnter, setScrollHarmonizedOnEnter] = useState(false);
  const readingReturnFocusRef = useRef<HTMLElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const chatScrollTopRestoreRef = useRef(0);
  const readingOpenedAtRef = useRef<number | null>(null);
  const readingMaxScrollRef = useRef(0);
  const readingOpenTriggerRef = useRef<'manual' | 'auto_card_tap'>('manual');
  const openSheetAfterCardTapRef = useRef<string | null>(null);
  const mobileKeyboardOpen = useMobileKeyboardOpen();
  const drawerOpen = readingSnap !== 'closed';
  const mobileSelectionBadge = Boolean(activeSuggestionId);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [draftGender, setDraftGender] = useState(initialProfileGender);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [pendingPalpiteFeedback, setPendingPalpiteFeedback] = useState<'parcial' | 'nao' | null>(
    null
  );

  const chatBottomRef = useRef<HTMLDivElement>(null);
  const paywallBubbleRef = useRef<HTMLDivElement>(null);
  const paywallShownRef = useRef(false);
  const paywallDismissTrackedRef = useRef(false);
  const paywallPanelShownRef = useRef(false);
  const subscriberResumeRef = useRef(false);
  const sessionBootstrapped = useRef(false);
  const sessionClearedRef = useRef(false);
  const chatStartedAtRef = useRef<number | null>(null);
  const stepViewedAtRef = useRef<number>(Date.now());
  const blockTransitionsShown = useRef<Set<BlockTransitionId>>(new Set());

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => {
      if (mq.matches) {
        setReadingSnap('closed');
      } else {
        setSidebarExpanded(false);
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const [persistReady, setPersistReady] = useState(false);
  const demoMode = isDemoChatUser(userId);

  const hasRegisteredBirthName =
    Boolean(initialBirthName.trim()) && Boolean(initialBirthDate.trim());

  // DEV-371: rola só o painel de mensagens. `scrollIntoView` rolava também a moldura do chat
  // (com overflow hidden), que subia para baixo do header e chegava a deixar a tela preta.
  const scrollToBottom = () => {
    rolarAoFimDoPainel(chatScrollRef.current);
  };

  // DEV-371: a moldura do chat nunca rola; se algo a mover (foco, teclado virtual), volta a zero.
  const molduraRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const moldura = molduraRef.current;
    const casca = moldura?.parentElement?.classList.contains('nm-chat-shell') ? moldura.parentElement : null;
    return travarRolagemDaMoldura([moldura, casca]);
  }, []);

  // DEV-305 e DEV-371: no primeiro lote de sugestões, o título "Sugestões do sistema" fica logo
  // abaixo do header; em "gerar mais", o foco vai para o primeiro card novo. Enquanto a pessoa vê as
  // sugestões, mensagens do sistema não puxam a tela para o fim.
  const sugestoesVistasRef = useRef<Set<string>>(new Set());
  const seguraNasSugestoesRef = useRef(false);
  useEffect(() => {
    const novas = suggestions.filter((s) => s.origem !== 'manual' && !sugestoesVistasRef.current.has(s.id));
    if (novas.length === 0) return;
    const primeiroLote = ![...sugestoesVistasRef.current].length;
    for (const s of suggestions) sugestoesVistasRef.current.add(s.id);
    seguraNasSugestoesRef.current = true;
    const idsNovos = new Set(novas.map((s) => `candidate-${s.id}`));
    const timer = window.setTimeout(() => {
      const alvo = primeiroLote
        ? document.querySelector<HTMLElement>('[data-nm-sugestoes-sistema]')
        : Array.from(document.querySelectorAll<HTMLElement>('[id^="candidate-"]')).find((el) => idsNovos.has(el.id));
      rolarNoPainel(alvo, { bloco: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [suggestions]);

  useEffect(() => {
    if (seguraNasSugestoesRef.current) {
      // Só volta a seguir o fim da conversa quando a pessoa escreve de novo.
      if (messages[messages.length - 1]?.sender !== 'user') return;
      seguraNasSugestoesRef.current = false;
    }
    scrollToBottom();
  }, [messages, loading]);

  useEffect(() => {
    if (isSubscriber) setPaidAccessActive(true);
  }, [isSubscriber]);

  useEffect(() => {
    if (!birthConfirmed || !currentStepId) return;
    stepViewedAtRef.current = Date.now();
    capturePostHogEvent('chat_step_viewed', { step: currentStepId });
  }, [currentStepId, birthConfirmed]);

  useEffect(() => () => manualAbort.current?.abort(), []);
  useEffect(() => {
    const syncManuals = (event: StorageEvent) => {
      if (event.key !== chatSessionStorageKey(userId, scopedPath)) return;
      const saved = loadChatSession(userId, scopedPath);
      if (!saved || saved.manualChatKey !== manualChatKey) return;
      setSuggestions(prev => {
        const incoming = saved.suggestions.filter(s => s.origem === 'manual' && !prev.some(p => normalizarChaveNome(p.nome) === normalizarChaveNome(s.nome)));
        return incoming.length ? mergeChatSuggestionsCumulative(prev, incoming) : prev;
      });
      setManualUsed(prev => Math.max(prev, saved.manualUsed ?? 0));
      if (saved.manualSessionId) setManualSessionId(saved.manualSessionId);
    };
    window.addEventListener('storage', syncManuals);
    return () => window.removeEventListener('storage', syncManuals);
  }, [userId, manualChatKey, scopedPath]);

  const applyFreshSession = () => {
    manualAbort.current?.abort();
    setManualChatKey(crypto.randomUUID());
    setManualSessionId(undefined);
    setManualUsed(0);
    setManualDraft('');
    setManualNotice(null);
    setRestoredPathDraft(false);
    setDraftNome(initialBirthName);
    setDraftDate(initialBirthDate);
    setDraftGender(initialProfileGender);
    setConfirmedName(initialBirthName);
    setConfirmedDate(initialBirthDate);
    setAnswers({});
    setInputDrafts({ choices: {} });
    setStepIndex(0);
    setCurrentStepId('nome_nascimento');
    setRemaining(7);
    setBirthConfirmed(false);
    setCollectState(INITIAL_COLLECT_STATE);
    setSobrenomesDetectados([]);
    setRadarAxes(null);
    setRadarOverlayAxes(null);
    setSummaryItems([]);
    setBirthReadingSummary(null);
    setHarmonizedSummaries({});
    setReadingSummaryLoading(false);
    setPendingPalpiteFeedback(null);
    setBasePanel(hasRegisteredBirthName ? initialBirthPanel : null);
    setActiveSuggestionId(null);
    setSuggestions([]);
    setBabyJanela(null);
    setAnalysisId(undefined);
    setFreeAnalysisId(undefined);
    setFreePdfDownloaded(false);
    setFreePdfOverlayPhase('idle');
    setChatPhase(isSubscriber ? 'subscriber' : 'onboarding');
    setPaywallStickyVisible(false);
    setOnboardingError(null);
    setMessages(
      caminhoInicialAtivo && isSubscriber
        ? buildCaminhoInicialMessages()
        : buildInitialOnboardingMessages(initialBirthName, initialBirthDate),
    );
    blockTransitionsShown.current = new Set();
    chatStartedAtRef.current = null;
    setPaidAccessActive(isSubscriber);
    setPaymentConfirming(false);
  };

  const restoreSession = (saved: PersistedChatSession) => {
    const collectionComplete =
      saved.currentStepId === 'fim_coleta' || saved.currentStepId === 'conclusao';
    const messages = collectionComplete
      ? saved.messages
      : saved.messages.filter((m) => m.type !== 'suggestions');

    const c = saved.collectState;
    setMessages(c.motivoHarmonizacao === 'artistico'
      ? messages.map((m) => m.sender === 'assistant' && m.type === 'questionnaire' && m.stepId === 'preferencias_assinatura'
        ? { ...m, content: PREFERENCIAS_ARTISTICAS_LEGADO_PROMPT }
        : m)
      : messages);
    setAnswers(saved.answers);
    setInputDrafts(saved.inputDrafts ?? {
      choices: {},
      babyParents: c.bebeMae || c.bebePai ? { mae: c.bebeMae ?? null, pai: c.bebePai ?? null } : undefined,
      babyData: c.bebeData ? { data: c.bebeData, sobrenomes: c.bebeSobrenomes ?? [], nomesPais: c.bebeNomesPais ?? [], nomeRegistrado: c.bebeNomeRegistrado ?? null } : undefined,
    });
    setConfirmedName(saved.confirmedName);
    setConfirmedDate(saved.confirmedDate);
    setDraftNome(saved.draftNome);
    setDraftDate(saved.draftDate);
    setDraftGender(saved.draftGender);
    setStepIndex(saved.stepIndex);
    setCurrentStepId(saved.currentStepId);
    setRemaining(saved.remaining);
    setBirthConfirmed(saved.birthConfirmed);
    setCollectState(saved.collectState);
    setSobrenomesDetectados(saved.sobrenomesDetectados);
    setRadarAxes(saved.radarAxes);
    setBabyJanela(restoreBabyWindow(saved));
    setSummaryItems(saved.summaryItems);
    setBirthReadingSummary(saved.birthReadingSummary ?? null);
    setHarmonizedSummaries(saved.harmonizedSummaries ?? {});
    // DEV-317: a nota do nascimento vem do servidor (motor atual), nunca de uma cópia antiga do navegador.
    const mesmoNome =
      initialBirthPanel &&
      saved.basePanel &&
      initialBirthPanel.nome?.trim().toLowerCase() === saved.basePanel.nome?.trim().toLowerCase();
    setBasePanel(mesmoNome ? initialBirthPanel : saved.basePanel);
    const sugestoesSalvas = isRamoBebeCollect(c)
      ? normalizarSugestoesBebeSalvas(saved.suggestions, c.bebeSituacao)
      : saved.suggestions;
    setActiveSuggestionId(collectionComplete ? saved.activeSuggestionId : null);
    setSuggestions(collectionComplete ? sugestoesSalvas : []);
    setManualChatKey(saved.manualChatKey ?? crypto.randomUUID());
    setManualSessionId(saved.manualSessionId);
    // Conta só avaliações do campo adicional. Ideias da coleta também têm origem manual no Bebê.
    const manuaisSalvos = saved.suggestions.filter(s => s.origem === 'manual').length;
    setManualUsed(saved.manualUsed ?? manuaisSalvos);
    setAnalysisId(saved.analysisId);
    if (collectionComplete && saved.suggestions.length > 0) {
      lastAnalyzeSuggestionsFingerprintRef.current = chatSuggestionsExportFingerprint(
        chatSuggestionsToExportNames(saved.suggestions),
      );
      const sel = saved.suggestions.find((s) => s.id === saved.activeSuggestionId);
      lastAnalyzeSelectedNameRef.current = sel?.nome.trim().toLowerCase() ?? null;
    } else {
      lastAnalyzeSuggestionsFingerprintRef.current = null;
      lastAnalyzeSelectedNameRef.current = null;
    }
    setChatPhase(
      resolveChatPhaseFromSession(isSubscriber, saved.chatPhase, saved.birthConfirmed)
    );
    setFreePdfDownloaded(Boolean(saved.freePdfDownloaded));
    setFreeAnalysisId(saved.freeAnalysisId);
    blockTransitionsShown.current = detectShownBlockTransitions(messages);
  };

  useEffect(() => {
    if (sessionBootstrapped.current) return;
    sessionBootstrapped.current = true;

    const saved = userId ? loadChatSession(userId, scopedPath) : null;
    if (saved && saved.messages.length > 0) {
      // DEV-359: conversa já iniciada não reaplica o ?caminho= da URL. O efeito da DEV-339 roda no
      // mesmo ciclo, ainda com o estado vazio, e colava "Harmonizar o meu nome" no fim da conversa
      // restaurada (além de zerar as respostas). Comum no celular, que recarrega a aba sozinho.
      if (saved.birthConfirmed || Object.keys(saved.answers ?? {}).length > 0) {
        initialCaminhoAppliedRef.current = true;
      }
      setRestoredPathDraft(Boolean(scopedPath && hasUnfinishedChatSession(userId, scopedPath)));
      restoreSession(saved);
    } else {
      applyFreshSession();
    }
    // A gravação deve esperar o render que contém o snapshot restaurado.
    setPersistReady(true);
  }, [userId, scopedPath]);

  const buildCurrentSessionSnapshot = (): ChatSessionSnapshotFields => ({
    messages,
    answers,
    inputDrafts,
    confirmedName,
    confirmedDate,
    draftNome,
    draftDate,
    draftGender,
    stepIndex,
    currentStepId,
    remaining,
    birthConfirmed,
    collectState,
    sobrenomesDetectados,
    radarAxes,
    babyWindowDays: babyJanela?.dias,
    summaryItems,
    basePanel,
    birthReadingSummary,
    harmonizedSummaries,
    activeSuggestionId,
    suggestions,
    analysisId,
    manualChatKey, manualSessionId, manualUsed,
    chatPhase,
    freePdfDownloaded,
    freeAnalysisId,
  });

  const hasChatProgress =
    !sessionClearedRef.current &&
    (birthConfirmed || Object.keys(answers).length > 0 || messages.length > 1 || stepIndex > 0);

  const flushChatSessionToStorage = (overrides?: Partial<ChatSessionSnapshotFields>) => {
    if (!userId || !persistReady) return;
    if (!hasChatProgress) {
      clearChatSession(userId, scopedPath);
      return;
    }
    saveChatSession(
      userId,
      buildPersistedChatSession({
        ...buildCurrentSessionSnapshot(),
        ...overrides,
      }),
      scopedPath
    );
  };

  useEffect(() => {
    if (!userId || !persistReady) return;
    if (!hasChatProgress) {
      clearChatSession(userId, scopedPath);
      return;
    }
    saveChatSession(userId, buildPersistedChatSession(buildCurrentSessionSnapshot()), scopedPath);

    const handleBeforeLeave = () => {
      if (sessionClearedRef.current) return;
      saveChatSession(userId, buildPersistedChatSession(buildCurrentSessionSnapshot()), scopedPath);
    };
    window.addEventListener('pagehide', handleBeforeLeave);
    window.addEventListener('beforeunload', handleBeforeLeave);
    return () => {
      window.removeEventListener('pagehide', handleBeforeLeave);
      window.removeEventListener('beforeunload', handleBeforeLeave);
    };

  }, [
    hasChatProgress,
    persistReady,
    scopedPath,
    userId,
    messages,
    answers,
    inputDrafts,
    confirmedName,
    confirmedDate,
    draftNome,
    draftDate,
    draftGender,
    stepIndex,
    currentStepId,
    remaining,
    birthConfirmed,
    collectState,
    sobrenomesDetectados,
    radarAxes,
    babyJanela,
    summaryItems,
    basePanel,
    birthReadingSummary,
    harmonizedSummaries,
    activeSuggestionId,
    suggestions,
    analysisId,
    manualChatKey, manualSessionId, manualUsed,
    chatPhase,
    freePdfDownloaded,
    freeAnalysisId,
  ]);

  useEffect(() => {
    if (!paidAccessActive && chatPhase === 'free_paywall') {
      void fetchNomeSocialPriceLabel().then(setPaywallPriceLabel);
    }
  }, [paidAccessActive, chatPhase]);

  useEffect(() => {
    if (paidAccessActive || chatPhase !== 'free_paywall' || !paywallBubbleRef.current) return;
    const el = paywallBubbleRef.current;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = Boolean(entry?.isIntersecting);
        setPaywallStickyVisible(!visible);
        if (!visible && !paywallDismissTrackedRef.current) {
          paywallDismissTrackedRef.current = true;
          trackPaywallDismissed();
        }
      },
      { root: null, threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [paidAccessActive, chatPhase, messages]);

  useEffect(() => {
    if (demoMode) return;
    if (!birthConfirmed || !confirmedName.trim() || birthReadingSummary) return;
    let cancelled = false;
    void fetchChatReadingSummary(confirmedName, confirmedDate).then((summary) => {
      if (!cancelled && summary) setBirthReadingSummary(summary);
    });
    return () => {
      cancelled = true;
    };
  }, [demoMode, birthConfirmed, confirmedName, confirmedDate, birthReadingSummary]);

  useEffect(() => {
    if (!birthConfirmed || !activeSuggestionId) {
      setReadingSummaryLoading(false);
      return;
    }
    if (harmonizedSummaries[activeSuggestionId]) {
      setReadingSummaryLoading(false);
      return;
    }
    const sug = suggestions.find((s) => s.id === activeSuggestionId);
    if (!sug?.nome) return;

    let cancelled = false;
    setReadingSummaryLoading(true);
    void fetchChatReadingSummary(sug.nome, confirmedDate)
      .then((summary) => {
        if (cancelled || !summary) return;
        setHarmonizedSummaries((prev) => ({ ...prev, [activeSuggestionId]: summary }));
      })
      .finally(() => {
        if (!cancelled) setReadingSummaryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [birthConfirmed, activeSuggestionId, confirmedDate, suggestions]);

  const resetChat = () => {
    sessionClearedRef.current = true;
    clearChatSession(userId, scopedPath);
    applyFreshSession();
  };

  const handleRequestReset = () => {
    setResetConfirmOpen(true);
  };

  const handleConfirmReset = () => {
    capturePostHogEvent('restart_confirmed', { step: currentStepId });
    setResetConfirmOpen(false);
    resetChat();
    initialCaminhoAppliedRef.current = false;
  };

  const appendUserBubble = (content: string, stepId: string) => {
    // A confirmação de reinício invalida o snapshot anterior, não as novas respostas.
    sessionClearedRef.current = false;
    setMessages((prev) => [
      ...prev,
      {
        id: `user-${Date.now()}`,
        sender: 'user',
        type: 'text',
        content,
        stepId,
      },
    ]);
  };

  const saveBaseProfile = async (nome: string, dataNascimento: string, gender: string) => {
    const res = await fetch('/api/user/save-base-profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        birth_name: nome.trim(),
        birth_date: dataNascimento,
        gender,
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw httpError(data.error || 'Erro ao salvar perfil', res.status);
    }
  };

  const runFreeTierAnalysis = async (nome: string, dataNascimento: string) => {
    setConfirmedName(nome);
    setConfirmedDate(dataNascimento);
    setLoading(true);
    setOnboardingError(null);

    try {
      const res = await fetch('/api/decide-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          buildDecideLiveBody(nome, dataNascimento, {
            ...INITIAL_COLLECT_STATE,
            sobrenomesDecididos: false,
          })
        ),
      });
      if (!res.ok) throw httpError('Falha ao calcular leitura', res.status);
      const raw = await res.json();
      if (raw.error) throw new Error(raw.error);

      const responseData = mapDecideLiveResponse(raw, {
        nomeCompleto: nome,
        collect: INITIAL_COLLECT_STATE,
        sobrenomesDetectados: raw.sobrenomesDetectados ?? [],
      });

      if (responseData.panel) setBasePanel(responseData.panel);
      if (responseData.readingSummary) setBirthReadingSummary(responseData.readingSummary);
      const highlights = pickMotorHighlights(responseData.summary);
      setSummaryItems(highlights);
      if (responseData.radarAxes) setRadarAxes(responseData.radarAxes);

      setBirthConfirmed(true);
      setChatPhase('free_paywall');
      setCurrentStepId('free_paywall');
      setStepIndex(1);
      setRemaining(0);
      setCollectState(INITIAL_COLLECT_STATE);

      setMessages((prev) => [
        ...prev,
        {
          id: `free-analysis-${Date.now()}`,
          sender: 'assistant',
          type: 'free_birth_analysis',
          wide: true,
          eyebrow: 'LEITURA DO NOME ATUAL',
          content: 'Esta é a vibração do nome que você usa hoje, calculada com o mesmo motor do Nome Social.',
        },
        {
          id: `free-paywall-${Date.now()}`,
          sender: 'assistant',
          type: 'free_paywall',
          wide: true,
          content: '',
        },
      ]);

      if (!paywallShownRef.current) {
        paywallShownRef.current = true;
        trackPaywallShown('bubble');
      }
    } catch (err) {
      console.error(err);
      reportFrontError(err, { fluxo: 'nomes_dia_a_dia', etapa: 'analise_gratis', caminho: 'dia_a_dia' });
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'assistant',
          type: 'text',
          content: 'Houve uma instabilidade temporária. Por favor, tente novamente.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const runDecideLive = async (nome: string, dataNascimento: string) => {
    setConfirmedName(nome);
    setConfirmedDate(dataNascimento);
    setLoading(true);
    setOnboardingError(null);
    const submittedAt = Date.now();

    try {
      const res = await fetch('/api/decide-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          buildDecideLiveBody(nome, dataNascimento, {
            ...collectState,
            sobrenomesDecididos: false,
          })
        ),
      });

      if (!res.ok) throw httpError('Falha ao processar resposta inicial', res.status);
      const raw = await res.json();
      if (raw.error) throw new Error(raw.error);
      chatStartedAtRef.current = Date.now();
      const responseData = mapDecideLiveResponse(raw, {
        nomeCompleto: nome,
        collect: collectState,
        sobrenomesDetectados: raw.sobrenomesDetectados ?? [],
      });
      if (Array.isArray(raw.sobrenomesDetectados)) {
        setSobrenomesDetectados(raw.sobrenomesDetectados);
      }
      setBirthConfirmed(true);
      const mergedCollect = mergeCollectFromApi(collectState, raw);
      setCollectState(mergedCollect);
      if (shouldShowRadar(mergedCollect) && responseData.radarAxes) {
        setRadarAxes(responseData.radarAxes);
      }

      await sleepMs(computeChatRevealDelayMs(submittedAt));
      applyDecisionResponse(
        responseData,
        undefined,
        null,
        false,
        isRamoArtisticoCollect(collectState),
      );
      if (
        (responseData.next_step === 'fim_coleta' || responseData.next_step === 'conclusao') &&
        isRamoArtisticoCollect(collectState)
      ) {
        void carregarNomesArtisticos(collectState, []);
      }
    } catch (err) {
      console.error(err);
      reportFrontError(err, { fluxo: 'questionario', etapa: 'leitura_ao_vivo', caminho: caminhoDe(collectState) });
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'assistant',
          type: 'text',
          content: 'Houve uma instabilidade temporária. Por favor, tente novamente.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const finalizeOnboarding = async (nome: string, dataNascimento: string, gender: string) => {
    const profileError = validateBirthName(nome) ?? validateBirthDate(dataNascimento) ?? validateGender(gender);
    if (profileError) {
      setOnboardingError(profileError);
      return;
    }

    setAnswers((prev) => ({
      ...prev,
      onboarding_confirm: 'ok',
      onboarding_done: `${nome} · ${dataNascimento}`,
    }));
    setOnboardingError(null);

    try {
      const mustSave =
        !initialBirthName ||
        !initialBirthDate ||
        gender !== initialProfileGender ||
        nome.trim() !== initialBirthName.trim() ||
        dataNascimento !== initialBirthDate;
      if (mustSave && !demoMode) {
        setLoading(true);
        await saveBaseProfile(nome, dataNascimento, gender);
      }
      if (paidAccessActive) {
        await runDecideLive(nome, dataNascimento);
      } else {
        await runFreeTierAnalysis(nome, dataNascimento);
      }
    } catch (err) {
      reportFrontError(err, { fluxo: 'painel_analise', etapa: 'salvar_dados_iniciais', caminho: caminhoDe(collectState) });
      setOnboardingError(err instanceof Error ? err.message : 'Erro ao salvar dados.');
      setLoading(false);
    }
  };

  const goPaywallCheckout = (surface: PaywallSurface) => {
    // Não oferece uma nova cobrança enquanto a compra retornada aguarda verificação.
    if (paidAccessActive || resumeUnresolved || isChatResumeReturn(new URLSearchParams(window.location.search))) return;
    trackPaywallCtaClicked(surface);
    const chosenSug = suggestions.find((s) => s.id === activeSuggestionId);
    window.location.href = buildPaywallCheckoutHref({
      chosenSignature: chosenSug?.nome ?? null,
      analysisId: analysisId ?? freeAnalysisId ?? null,
    });
  };

  const ensureFreeAnalysisRecord = useCallback(
    async (signal: AbortSignal): Promise<string | undefined> => {
      const existing = freeAnalysisId ?? analysisId;
      if (existing) return existing;
      if (!confirmedName.trim() || !confirmedDate.trim()) return undefined;

      const key = buildChatPdfEnsureKey(
        confirmedName,
        confirmedDate,
        '__analise_gratuita__'
      );

      return runChatPdfEnsureOnce(
        key,
        async (innerSignal) => {
          if (innerSignal.aborted) return undefined;
          const res = await fetchWithAuth('/api/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: innerSignal,
            body: JSON.stringify({
              product_type: 'analise_gratuita',
              nome_completo: confirmedName.trim(),
              data_nascimento: confirmedDate.trim(),
              nome_ja_escolhido: true,
              is_free: true,
            }),
          });
          const data = (await res.json()) as {
            analysisId?: string;
            id?: string;
            error?: string;
          };
          if (!res.ok) {
            throw new Error(
              typeof data.error === 'string' ? data.error : 'Erro ao gerar análise gratuita'
            );
          }
          const id = String(data.analysisId ?? data.id ?? '').trim();
          if (!id) throw new Error('Análise gratuita sem identificador');
          setFreeAnalysisId(id);
          setAnalysisId(id);
          return id;
        },
        signal
      );
    },
    [freeAnalysisId, analysisId, confirmedName, confirmedDate]
  );

  const runFreePdf = useCallback(async () => {
    if (freePdfRunLockRef.current) return;
    freePdfRunLockRef.current = true;
    freePdfAbortRef.current?.abort();
    const controller = new AbortController();
    freePdfAbortRef.current = controller;
    const { signal } = controller;

    setFreePdfLoading(true);
    setFreePdfOverlayPhase('preparing');
    try {
      const id = await ensureFreeAnalysisRecord(signal);
      if (signal.aborted) return;
      if (!id) {
        setFreePdfOverlayPhase('error');
        return;
      }
      setFreePdfOverlayPhase('generating');
      const buildPdfUrl = () =>
        `/api/generate-pdf?id=${encodeURIComponent(id)}&formato=gratuito&t=${Date.now()}`;
      let res = await fetchWithAuth(buildPdfUrl(), { signal });
      if (signal.aborted) return;
      if (res.status === 202) {
        const ready = await waitAnalysisCompleteForPdf(id, signal);
        if (signal.aborted) return;
        if (!ready) throw new Error('pdf_not_ready');
        res = await fetchWithAuth(buildPdfUrl(), { signal });
        if (signal.aborted) return;
      }
      if (res.status === 202) throw new Error('pdf_not_ready');
      if (!res.ok) throw new Error('pdf_error');
      const blob = await res.blob();
      const cd = res.headers.get('content-disposition') ?? '';
      const match = cd.match(/filename="?([^";]+)"?/i);
      const filename = match?.[1] ?? 'analise-nome-atual.pdf';
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(objectUrl);

      setFreePdfOverlayPhase('idle');
      if (!freePdfDownloaded) {
        setFreePdfDownloaded(true);
        setMessages((prev) => [
          ...prev,
          {
            id: `free-post-pdf-${Date.now()}`,
            sender: 'assistant',
            type: 'free_post_pdf',
            wide: true,
            content: 'Quando quiser seguir, as suas respostas ficam guardadas aqui.',
          },
        ]);
      }
    } catch (err) {
      if (signal.aborted) {
        setFreePdfOverlayPhase('idle');
        return;
      }
      console.error(err);
      reportFrontError(err, { fluxo: 'pdf', etapa: 'baixar_pdf_gratis', caminho: 'dia_a_dia' });
      setFreePdfOverlayPhase('error');
    } finally {
      freePdfRunLockRef.current = false;
      setFreePdfLoading(false);
    }
  }, [ensureFreeAnalysisRecord, freePdfDownloaded]);

  const handleFreePdfDownload = (surface: PaywallSurface) => {
    if (freePdfRunLockRef.current || freePdfLoading) return;
    trackFreePdfClicked(surface);
    void runFreePdf();
  };

  useEffect(() => {
    if (
      !paidAccessActive ||
      !birthConfirmed ||
      chatPhase !== 'free_paywall' ||
      subscriberResumeRef.current ||
      demoMode
    ) {
      return;
    }
    subscriberResumeRef.current = true;
    setChatPhase('subscriber');
    void runDecideLive(confirmedName, confirmedDate);
  }, [paidAccessActive, birthConfirmed, chatPhase, confirmedName, confirmedDate, demoMode]);

  useEffect(() => {
    if (typeof window === 'undefined' || demoMode) return;
    const params = new URLSearchParams(window.location.search);
    const isResume = isChatResumeReturn(params);
    if (!isResume && !accessVerificationUnavailable) return;

    if (isResume && !reportedCheckoutReturnRef.current && !window.history.state?.nmCheckoutResumeTracked) {
      reportedCheckoutReturnRef.current = true;
      capturePurchaseReturn(params.get('produto'));
      // Preserva os marcadores durante a verificação sem recontar o retorno na recarga.
      window.history.replaceState({ ...window.history.state, nmCheckoutResumeTracked: true }, '');
    }

    let cancelled = false;
    setResumeUnresolved(true);
    setPaymentPendingNotice(null);
    setPaymentConfirming(true);
    void (async () => {
      const resumed = await pollChatResumePaid(
        fetchChatResumeState,
        isResume ? CHAT_RESUME_POLL_DELAYS_MS : [],
        { isVisible: () => !document.hidden, isActive: () => !cancelled },
      );
      if (cancelled) return;
      setPaymentConfirming(false);
      if (resumed.paid) {
        if (!resumed.choiceUnavailable) {
          if (isResume) stripCheckoutSuccessQuery();
          setResumeUnresolved(false);
        } else {
          setPaymentPendingNotice('Seu acesso está confirmado, mas não conseguimos carregar a retomada. Tente novamente.');
        }
        setPaidAccessActive(true);
        if (resumed.choice) setResumeChoice(resumed.choice);
      } else if (resumed.verificationUnavailable || isResume) {
        setPaymentPendingNotice(resumed.verificationUnavailable
          ? 'Não conseguimos verificar o acesso agora. Tente novamente sem pagar de novo.'
          : 'Ainda não confirmamos seu pagamento. Você pode verificar novamente sem pagar de novo.');
      } else {
        // Link direto, sem indicação de checkout: a ausência confirmada restaura o fluxo grátis.
        setResumeUnresolved(false);
      }
    })();

    return () => { cancelled = true; };
  }, [accessVerificationUnavailable, demoMode, resumeAttempt]);

  useEffect(() => {
    if (typeof window === 'undefined' || demoMode) return;
    const params = new URLSearchParams(window.location.search);
    if (isChatResumeReturn(params) || accessVerificationUnavailable) return;
    const isCheckoutReturn = isCheckoutSuccessReturn(params);

    if (!isCheckoutReturn) return;

    if (!reportedCheckoutReturnRef.current) {
      reportedCheckoutReturnRef.current = true;
      capturePurchaseReturn(params.get('produto'));
    }
    stripCheckoutSuccessQuery();
    let cancelled = false;
    setPaymentPendingNotice(null);
    setPaymentConfirming(true);

    void (async () => {
      if (paidAccessActive) {
        const resumed = await fetchChatResumeState();
        if (cancelled) return;
        setPaymentConfirming(false);
        if (resumed.paid && resumed.choice) {
          setResumeChoice(resumed.choice);
        }
        return;
      }

      if (!birthConfirmed || chatPhase !== 'free_paywall') {
        setPaymentConfirming(false);
        return;
      }

      const ok = await pollProductAccessActive(
        fetchNomeSocialAccessActive,
        PAYMENT_ACCESS_POLL_DELAYS_MS,
        { isVisible: () => !document.hidden }
      );
      if (cancelled) return;
      setPaymentConfirming(false);
      if (ok) {
        setPaidAccessActive(true);
      } else {
        setPaymentPendingNotice(
          'Assim que o pagamento for confirmado, sua análise aparece aqui.'
        );
      }
    })();

    return () => {
      cancelled = true;
      setPaymentConfirming(false);
    };
  }, [paidAccessActive, birthConfirmed, chatPhase, accessVerificationUnavailable, demoMode]);

  // Um link transacional direto pode chegar com acesso já confirmado pelo SSR,
  // sem query de checkout. Falha de escolha não retira esse acesso.
  useEffect(() => {
    if (typeof window === 'undefined' || demoMode || accessVerificationUnavailable || !paidAccessActive) return;
    if (isCheckoutSuccessReturn(new URLSearchParams(window.location.search))) return;
    let cancelled = false;
    if (resumeAttempt > 0) setPaymentConfirming(true);
    void fetchChatResumeState().then((resumed) => {
      if (cancelled) return;
      setPaymentConfirming(false);
      if (resumed.choiceUnavailable || resumed.verificationUnavailable) {
        setResumeUnresolved(true);
        setPaymentPendingNotice('Seu acesso está confirmado, mas não conseguimos carregar a retomada. Tente novamente.');
        return;
      }
      setResumeUnresolved(false);
      setPaymentPendingNotice(null);
      if (resumed.paid && resumed.choice && !resumed.choice.pdf_generated) {
        setResumeChoice(resumed.choice);
      }
    });
    return () => { cancelled = true; };
  }, [accessVerificationUnavailable, demoMode, paidAccessActive, resumeAttempt]);

  const freePaywallActiveForFx = !paidAccessActive && chatPhase === 'free_paywall';
  useEffect(() => {
    if (!freePaywallActiveForFx || typeof window === 'undefined') return;
    if (!window.matchMedia('(min-width: 768px)').matches) return;
    if (paywallPanelShownRef.current) return;
    paywallPanelShownRef.current = true;
    trackPaywallShown('panel');
  }, [freePaywallActiveForFx]);

  const handleOnboardingNome = (text: string) => {
    const err = validateBirthName(text);
    if (err) {
      setOnboardingError(err);
      return;
    }
    setOnboardingError(null);
    const nome = text.trim();
    setConfirmedName(nome);
    setDraftNome(nome);
    setAnswers((prev) => ({ ...prev, onboarding_nome: nome }));
    appendUserBubble(nome, 'onboarding_nome');
    setMessages((prev) => [
      ...prev,
      {
        id: `ask-data-${Date.now()}`,
        sender: 'assistant',
        type: 'date_input',
        stepId: 'onboarding_data',
        eyebrow: 'DATA DE NASCIMENTO',
        wide: true,
        content: 'Qual a sua data de nascimento, no formato da certidão?',
      },
    ]);
  };

  const handleOnboardingData = (dataNascimento: string) => {
    const err = validateBirthDate(dataNascimento);
    if (err) {
      setOnboardingError(err);
      return;
    }
    setOnboardingError(null);
    setConfirmedDate(dataNascimento);
    setDraftDate(dataNascimento);
    setAnswers((prev) => ({ ...prev, onboarding_data: dataNascimento }));
    appendUserBubble(dataNascimento, 'onboarding_data');

    const nomeAtual = (confirmedName || draftNome).trim();
    const genderKnown = Boolean(draftGender || initialProfileGender);
    if (genderKnown) {
      void finalizeOnboarding(nomeAtual, dataNascimento, draftGender || initialProfileGender);
      return;
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `ask-gender-${Date.now()}`,
        sender: 'assistant',
        type: 'pills',
        stepId: 'onboarding_gender',
        eyebrow: 'SEXO / GÊNERO',
        wide: true,
        content: 'Por último, qual sexo / gênero você prefere usar nesta leitura?',
        options: GENDER_OPTIONS,
      },
    ]);
  };

  const handleOnboardingGender = (label: string, genderId: string) => {
    const err = validateGender(genderId);
    if (err) {
      setOnboardingError(err);
      return;
    }
    setOnboardingError(null);
    setDraftGender(genderId);
    setAnswers((prev) => ({ ...prev, onboarding_gender: genderId }));
    appendUserBubble(label, 'onboarding_gender');
    void finalizeOnboarding((confirmedName || draftNome).trim(), draftDate, genderId);
  };

  const askOnboardingGender = () => {
    setMessages((prev) => [
      ...prev,
      {
        id: `ask-gender-${Date.now()}`,
        sender: 'assistant',
        type: 'pills',
        stepId: 'onboarding_gender',
        eyebrow: 'SEXO / GÊNERO',
        wide: true,
        content: 'Por último, qual sexo / gênero você prefere usar nesta leitura?',
        options: GENDER_OPTIONS,
      },
    ]);
  };

  const handleConfirmExistingProfile = () => {
    const err = validateBirthName(draftNome) ?? validateBirthDate(draftDate);
    if (err) {
      setOnboardingError(err);
      return;
    }
    setAnswers((prev) => ({ ...prev, onboarding_confirm: 'ok' }));
    appendUserBubble(`${draftNome} · ${draftDate}`, 'onboarding_confirm');
    const gender = draftGender || initialProfileGender;
    if (!gender) {
      askOnboardingGender();
      return;
    }
    void finalizeOnboarding(draftNome.trim(), draftDate, gender);
  };

  const handleEditExistingProfile = () => {
    setOnboardingError(null);
    setAnswers((prev): Record<string, string> => {
      const caminho = prev.onboarding_caminho;
      return caminho ? { onboarding_caminho: caminho } : {};
    });
    setConfirmedName('');
    setConfirmedDate('');
    setDraftNome(initialBirthName);
    setDraftDate(initialBirthDate);
    setDraftGender(initialProfileGender);
    setBirthConfirmed(false);
    setMessages((prev) => [
      ...prev,
      {
        id: `ask-nome-edit-${Date.now()}`,
        sender: 'assistant',
        type: 'text_input',
        stepId: 'onboarding_nome',
        eyebrow: 'CERTIDÃO DE NASCIMENTO',
        wide: true,
        content: 'Digite seu nome completo de certidão. Ao confirmar os novos dados, eles serão salvos no cadastro da sua conta e usados nesta análise.',
      },
    ]);
  };

  const applyDecisionResponse = (
    data: DecideLiveResponse,
    completedStepId?: string,
    nomeCurto?: string | null,
    avisoArtisticoContratos = false,
    ramoProprio = false,
    ramoBebe = false,
    avisoBebe: string | null = null
  ) => {
    if (data.summary) setSummaryItems(data.summary);
    if (data.readingSummary) setBirthReadingSummary(data.readingSummary);
    if (data.panel) setBasePanel(data.panel);
    if (data.remaining !== undefined) setRemaining(data.remaining);
    if (data.analysisId) setAnalysisId(data.analysisId);
    if (data.providerUsed) {
      console.info('[chat] motor interativo:', data.providerUsed);
    }

    const collectionComplete =
      data.next_step === 'fim_coleta' || data.next_step === 'conclusao';

    if (collectionComplete && ramoProprio) {
      // DEV-321 e DEV-326: as sugestões do ramo artístico e do bebê vêm de endpoints próprios
      // (/api/artistic-names e /api/baby-names), carregadas pelo chamador.
      setSuggestions([]);
      setRegenerateNotice(ramoBebe ? NOTICE_CALCULANDO_NOMES_BEBE : NOTICE_CRIANDO_NOMES_ARTISTICOS);
    } else if (collectionComplete) {
      if (data.semOpcoesElegiveis) {
        setSuggestions([]);
        setRegenerateNotice(
          `Com o que você pediu, nenhuma assinatura ficou sem bloqueios e com nota de ${data.scoreMinimoSugestao ?? 70} ou mais, acima da do seu nome de nascimento. Volte às perguntas para rever sua escolha de acentos, sobrenomes ou abertura a mudanças.`,
        );
      } else if (data.previewTop3 && data.previewTop3.length > 0) {
        setSuggestions(data.previewTop3);
        capturePostHogEvent('suggestions_shown', { quantidade: data.previewTop3.length, rodada: 'primeira' });
        setScrollSistemaToken((n) => n + 1);
      }
    }

    setCurrentStepId(data.next_step);
    setStepIndex(Math.max(1, totalSteps - data.remaining));

    const newMsgs: ChatMessage[] = [];

    if (completedStepId) {
      const nomeBase = nomeCurto ?? collectState.nomeUsoBase ?? confirmedName;
      const transition = resolveBlockTransition(
        completedStepId,
        data.next_step,
        nomeBase,
        blockTransitionsShown.current,
        { avisoArtisticoContratos, ramoArtistico: ramoProprio && !ramoBebe, ramoBebe, avisoBebe }
      );
      if (transition) {
        blockTransitionsShown.current.add(transition.id);
        newMsgs.push({
          id: `block-${transition.id}-${Date.now()}`,
          sender: 'assistant',
          type: 'text',
          content: transition.text,
        });
      }
    }

    if (data.next_question) {
      const q = data.next_question;
      const msgType =
        q.tipo === 'questionnaire'
          ? 'questionnaire'
          : q.tipo === 'palpite'
            ? 'guess'
            : q.tipo === 'escolha'
              ? 'pills'
              : 'text_input';

      newMsgs.push({
        id: `q-${Date.now()}`,
        sender: 'assistant',
        type: msgType,
        stepId: data.next_step,
        eyebrow: q.eyebrow,
        content: q.prompt,
        options: q.options,
        hypotheticalText: JSON.stringify({
          mode: q.mode,
          maxSelect: q.maxSelect,
          minSelect: q.minSelect,
          allowOther: q.allowOther,
          otherMaxLength: q.otherMaxLength,
          caption: q.caption,
        }),
      });
    }

    if (collectionComplete) {
      const started = chatStartedAtRef.current;
      if (started) {
        capturePostHogEvent('chat_completed', {
          duration_s: Math.round((Date.now() - started) / 1000),
          steps: totalSteps,
        });
      }
      newMsgs.push({
        id: `suggestions-${Date.now()}`,
        sender: 'assistant',
        type: 'suggestions',
        wide: true,
        content: '',
      });
    }

    setMessages((prev) => {
      let merged = prev;
      for (const m of newMsgs) {
        if (m.sender === 'assistant' && m.stepId) {
          merged = merged.filter(
            (p) => !(p.sender === 'assistant' && p.stepId === m.stepId)
          );
        }
        merged = [...merged, m];
      }
      return merged;
    });
  };

  const scoreBucket = (score: number) => {
    if (score >= 90) return '90-100';
    if (score >= 70) return '70-89';
    if (score >= 40) return '40-69';
    if (score >= 20) return '20-39';
    return '0-19';
  };

  const handleSuggestionSelect = (id: string | null) => {
    if (!id && activeSuggestionId) {
      const prev = suggestions.find((s) => s.id === activeSuggestionId);
      const rank = suggestions.findIndex((s) => s.id === activeSuggestionId) + 1;
      capturePostHogEvent('suggestion_deselected', {
        rank,
        score_bucket: prev ? scoreBucket(prev.score) : undefined,
      });
    }
    if (id && basePanel) {
      const sug = suggestions.find((s) => s.id === id);
      if (sug && id !== activeSuggestionId && sug.panel) {
        const rank = suggestions.findIndex((s) => s.id === id) + 1;
        capturePostHogEvent('suggestion_selected', {
          rank,
          score_bucket: scoreBucket(sug.score),
        });
      }
    }
    if (id && id !== activeSuggestionId) {
      setAnalysisId(undefined);
      clearChatPdfEnsureInflight();
      lastAnalyzeSuggestionsFingerprintRef.current = null;
      lastAnalyzeSelectedNameRef.current = null;
    }
    if (id) {
      const isMobileSheet =
        typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches;
      if (isMobileSheet) {
        chatScrollTopRestoreRef.current = chatScrollRef.current?.scrollTop ?? 0;
        openSheetAfterCardTapRef.current = id;
      }
    } else {
      setSheetHeaderFromCard(null);
      setScrollHarmonizedOnEnter(false);
      openSheetAfterCardTapRef.current = null;
    }
    if (id && suggestions.find(s => s.id === id)?.origem === 'manual') capturePostHogEvent('manual_name_selected', {});
    setActiveSuggestionId(id);
  };

  /** DEV-326: próxima pergunta do caminho do bebê, pelo roteador local. */
  const routeBaby = async (nextCollect: ChatCollectState, completedStepId: string | undefined, submittedAt: number) => {
    const raw = routeBabyLocally(nextCollect);
    const responseData = mapDecideLiveResponse(raw, {
      nomeCompleto: '',
      collect: nextCollect,
      sobrenomesDetectados: [],
    });
    setCollectState(mergeCollectFromApi(nextCollect, raw));
    await sleepMs(computeChatRevealDelayMs(submittedAt));
    applyDecisionResponse(
      responseData,
      completedStepId,
      null,
      false,
      true,
      true,
      avisoBebePorSituacao(nextCollect.bebeSituacao),
    );
    if (responseData.next_step === 'fim_coleta' || responseData.next_step === 'conclusao') {
      void carregarNomesBebe(nextCollect, []);
    }
  };

  /**
   * DEV-326: resposta da primeira pergunta. Vem antes de qualquer confirmação de nome.
   * - harmonizar o meu nome e nome artístico: pedem a certidão do usuário (como antes);
   * - bebê: pede o nome de nascimento da mãe e do pai, sem usar a certidão do usuário.
   */
  const handleCaminhoInicial = (id: string, label: string) => {
    if (loading) return;
    const destination = normalizeChatPath(id);
    if (!scopedPath && !demoMode && caminhoInicialAtivo && isSubscriber && !hasExplicitResume && destination) {
      window.location.assign(CHAT_PATH_LINKS[destination]);
      return;
    }
    setAnswers((prev) => ({ ...prev, onboarding_caminho: id }));
    appendUserBubble(label, 'onboarding_caminho');
    setFunnelCaminho(id);
    capturePostHogEvent('chat_caminho_escolhido', { caminho: id });
    const escolhido = applyQuestionnaireStep(
      { ...INITIAL_COLLECT_STATE, fluxoMotivoAtivo: true },
      'motivo_harmonizacao',
      { optionIds: [id], labels: [label] },
    );
    setCollectState(escolhido);
    setBabyJanela(null);
    if (id === 'bebe') {
      setBirthConfirmed(true);
      chatStartedAtRef.current = Date.now();
      setLoading(true);
      void routeBaby(escolhido, 'onboarding_caminho', Date.now())
        .catch((err) => {
          console.error(err);
          reportFrontError(err, { fluxo: 'questionario', etapa: 'onboarding_bebe', caminho: 'bebe' });
          setMessages((prev) => [
            ...prev,
            { id: `err-${Date.now()}`, sender: 'assistant', type: 'text', content: 'Houve uma instabilidade temporária. Por favor, tente novamente.' },
          ]);
        })
        .finally(() => setLoading(false));
      return;
    }
    setMessages((prev) => [...prev, ...buildInitialOnboardingMessages(initialBirthName, initialBirthDate)]);
  };

  // DEV-339: se a URL trouxe ?caminho= e a conversa ainda está na escolha inicial, seleciona automaticamente.
  useEffect(() => {
    if (!persistReady || initialCaminhoAppliedRef.current) return;
    if (!caminhoInicialAtivo || !isSubscriber || !initialCaminho) return;
    if (birthConfirmed || answers.onboarding_caminho || loading) return;

    const option = resolveInitialChatPath(initialCaminho, MOTIVO_HARMONIZACAO_OPTIONS);
    if (!option) return;

    initialCaminhoAppliedRef.current = true;
    handleCaminhoInicial(option.id, option.label);
  }, [persistReady, caminhoInicialAtivo, isSubscriber, initialCaminho, birthConfirmed, answers.onboarding_caminho, loading, messages]);

  /** DEV-326: nomes de nascimento da mãe e do pai (pelo menos um). */
  const handleBabyParents = (pais: DadosPais) => {
    if (loading) return;
    const nextCollect = applyBebePais(collectState, pais);
    const resumo = resumoDadosPais(pais);
    setInputDrafts((prev) => ({ ...prev, babyParents: pais }));
    setAnswers((prev) => ({ ...prev, bebe_pais: resumo }));
    void pushDecideLive(nextCollect, resumo, 'bebe_pais', { mae: Boolean(pais.mae), pai: Boolean(pais.pai) });
  };

  const pushDecideLive = async (
    nextCollect: ChatCollectState,
    userLabel: string,
    stepId: string,
    posthogAnswer?: Record<string, unknown>
  ) => {
    appendUserBubble(userLabel, stepId);
    const stepStartedAt = stepViewedAtRef.current;
    const stepDurationMs = Date.now() - stepStartedAt;
    capturePostHogEvent('nm_chat_step_completed', { step: stepId, ms: stepDurationMs });
    if (posthogAnswer) {
      capturePostHogEvent('chat_answer', { step: stepId, ...posthogAnswer });
    }
    setCollectState(nextCollect);
    setLoading(true);
    const submittedAt = Date.now();

    try {
      // DEV-326: o caminho do bebê roda no navegador; nenhum dado do bebê vai ao /api/decide-live.
      if (isRamoBebeCollect(nextCollect)) {
        await routeBaby(nextCollect, stepId, submittedAt);
        return;
      }
      const res = await fetch('/api/decide-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildDecideLiveBody(confirmedName, confirmedDate, nextCollect)),
      });

      if (!res.ok) throw httpError('Erro ao processar etapa', res.status);
      const raw = await res.json();
      if (raw.error) throw new Error(raw.error);
      const responseData = mapDecideLiveResponse(raw, {
        nomeCompleto: confirmedName,
        collect: nextCollect,
        sobrenomesDetectados,
      });
      if (Array.isArray(raw.sobrenomesDetectados)) {
        setSobrenomesDetectados(raw.sobrenomesDetectados);
      }
      const mergedCollect = mergeCollectFromApi(nextCollect, raw);
      setCollectState(mergedCollect);
      if (shouldShowRadar(mergedCollect) && responseData.radarAxes) {
        setRadarAxes(responseData.radarAxes);
      }

      await sleepMs(computeChatRevealDelayMs(submittedAt));
      applyDecisionResponse(
        responseData,
        stepId,
        nextCollect.nomeUsoBase ?? confirmedName,
        precisaAvisoArtisticoContratos(nextCollect.motivoHarmonizacao, nextCollect.outrosUsos),
        isRamoArtisticoCollect(nextCollect) || isRamoBebeCollect(nextCollect),
        isRamoBebeCollect(nextCollect),
        avisoBebePorSituacao(nextCollect.bebeSituacao),
      );
      if (responseData.next_step === 'fim_coleta' || responseData.next_step === 'conclusao') {
        if (isRamoBebeCollect(nextCollect)) void carregarNomesBebe(nextCollect, []);
        else if (isRamoArtisticoCollect(nextCollect)) void carregarNomesArtisticos(nextCollect, []);
      }
    } catch (err) {
      console.error(err);
      reportFrontError(err, { fluxo: 'questionario', etapa: 'etapa_questionario', caminho: caminhoDe(nextCollect) });
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'assistant',
          type: 'text',
          content: 'Desculpe, ocorreu uma instabilidade. Poderia enviar novamente?',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleQuestionnaireSingle = (stepId: string, optionId: string, label: string, otherText?: string) => {
    if (loading) return;
    const nextCollect = applyQuestionnaireStep(
      collectState,
      stepId as Parameters<typeof applyQuestionnaireStep>[1],
      { optionIds: [optionId], labels: [label], otherText },
      sobrenomesDetectados
    );
    setInputDrafts((prev) => ({ ...prev, choices: { ...prev.choices, [stepId]: { ids: [optionId], text: otherText } } }));
    setAnswers((prev) => ({ ...prev, [stepId]: label }));
    void pushDecideLive(nextCollect, label, stepId, {
      options: [optionId],
      primary: optionId,
      count: 1,
      has_other: Boolean(otherText?.trim()),
    });
  };

  const handleQuestionnaireMulti = (
    stepId: string,
    ordered: Array<{ id: string; label: string }>,
    otherText?: string
  ) => {
    if (loading) return;
    const ids = ordered.map((o) => o.id);
    const nextCollect = applyQuestionnaireStep(
      collectState,
      stepId as Parameters<typeof applyQuestionnaireStep>[1],
      { optionIds: ids, labels: ordered.map((o) => o.label), otherText },
      sobrenomesDetectados
    );
    const userLabel = ordered.map((o) => o.label).join(', ');
    setInputDrafts((prev) => ({ ...prev, choices: { ...prev.choices, [stepId]: { ids, text: otherText } } }));
    setAnswers((prev) => ({ ...prev, [stepId]: userLabel }));
    void pushDecideLive(nextCollect, userLabel, stepId, {
      options: ordered.map((o) => o.id),
      primary: ordered[0]?.id,
      count: ordered.length,
      has_other: Boolean(otherText?.trim()),
    });
  };

  /** DEV-324: pergunta anterior para onde o "Voltar" leva (null quando não há como voltar). */
  const previousStepFor = (stepId: string): PostBirthFlowStep | null => {
    if (!birthConfirmed || freePaywallActive || chatPhase === 'free_paywall') return null;
    // Só volta para um cartão de resposta que realmente existiu na conversa.
    const existe = (step: PostBirthFlowStep) => messages.some(
      (m) => m.sender === 'assistant' && m.stepId === step && (m.type === 'questionnaire' || m.type === 'guess'),
    );
    if ((stepId === 'fim_coleta' || stepId === 'conclusao') &&
        suggestions.length === 0 && regenerateNotice &&
        collectState.preferenciasAssinatura?.includes('sem_acento') &&
        !isRamoArtisticoCollect(collectState) && !isRamoBebeCollect(collectState)) {
      // DEV-373: o roteiro de Nome Atual pode terminar aqui sem um cartão de palpite.
      if (existe('preferencias_evitar_social')) return 'preferencias_evitar_social';
      if (existe('preferencias_assinatura')) return 'preferencias_assinatura';
    }
    const preferenciasArtisticasLegadas = collectState.motivoHarmonizacao === 'artistico' && existe('preferencias_assinatura');
    const prev = getPreviousFlowStep(stepId, collectState, preferenciasArtisticasLegadas);
    return prev && prev !== 'suggestions' && existe(prev) ? prev : null;
  };

  /**
   * DEV-324: volta uma pergunta, sem recomeçar. Corta o chat até a pergunta de destino, apaga
   * as respostas dela e das seguintes e reapresenta as opções, sem chamar a API de novo.
   * O "Recomeçar" da dock continua zerando tudo.
   */
  const handleGoBack = () => {
    if (loading || isRegenerating || manualLock.current) return;
    const target = previousStepFor(currentStepId);
    if (!target) return;
    const plan = planBackNavigation(messages, target);
    if (!plan) return;
    const { kept, removedAnswers, undoneStepIds: desfazidos } = plan;
    const cameFromSuggestions = currentStepId === 'fim_coleta' || currentStepId === 'conclusao';

    setMessages(kept);
    setCollectState(rewindCollectStateToStep(collectState, target));
    setAnswers((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !desfazidos.has(k))));
    setCurrentStepId(target);
    setRemaining(remaining + removedAnswers);
    setStepIndex(Math.max(1, totalSteps - (remaining + removedAnswers)));
    blockTransitionsShown.current = detectShownBlockTransitions(kept);
    setPendingPalpiteFeedback(null);
    if (cameFromSuggestions) {
      setSuggestions([]);
      setBabyJanela(null);
      setActiveSuggestionId(null);
      setAnalysisId(undefined);
      clearChatPdfEnsureInflight();
      lastAnalyzeSuggestionsFingerprintRef.current = null;
      lastAnalyzeSelectedNameRef.current = null;
      setRegenerateNotice(null);
    }
    capturePostHogEvent('chat_step_back', { from: currentStepId, to: target });
  };

  /** DEV-326: resposta do formulário do bebê (data, sobrenomes, nomes dos pais). */
  const handleBabyData = (dados: DadosBebe) => {
    if (loading) return;
    const nextCollect = applyBebeDados(collectState, dados);
    const resumo = resumoDadosBebe(dados);
    setInputDrafts((prev) => ({ ...prev, babyData: dados }));
    setAnswers((prev) => ({ ...prev, bebe_dados: resumo }));
    void pushDecideLive(nextCollect, resumo, 'bebe_dados', { has_names: dados.nomesPais.length > 0 });
  };

  const handleUserAnswer = async (text: string, optionId?: string) => {
    if (!text.trim() || loading) return;

    let nextCollect = applyAnswerToCollectState(
      collectState,
      currentStepId,
      text,
      optionId,
      sobrenomesDetectados
    );
    if (currentStepId === 'palpite' && pendingPalpiteFeedback) {
      nextCollect = {
        ...nextCollect,
        palpiteStatus: pendingPalpiteFeedback,
        objetivoTexto: text.trim(),
      };
      setPendingPalpiteFeedback(null);
    }
    setAnswers((prev) => ({ ...prev, [currentStepId]: optionId || text }));
    await pushDecideLive(nextCollect, text, currentStepId);
  };

  const handleGuessExact = () => {
    capturePostHogEvent('chat_guess_answered', { result: 'acertou' });
    handleUserAnswer('Na mosca');
  };

  const handleGuessPartial = (messageId: string) => {
    capturePostHogEvent('chat_guess_answered', { result: 'parcial' });
    setPendingPalpiteFeedback('parcial');
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              type: 'text_input',
              content: 'O que faltou?',
            }
          : m
      )
    );
  };

  const handleGuessOther = (messageId: string) => {
    capturePostHogEvent('chat_guess_answered', { result: 'nao' });
    setPendingPalpiteFeedback('nao');
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              type: 'text_input',
              content: 'O que faltou?',
            }
          : m
      )
    );
  };

  const handleLiveScore = async (text: string) => {
    if (!text || text.length < 3) return;
    try {
      const res = await fetch('/api/score-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          profile: {
            nomeCompleto: confirmedName,
            dataNascimento: confirmedDate,
            areaFoco: collectState.areaFoco,
            subfocoMomento: collectState.subfocoMomento,
            ondeVaiUsar: collectState.ondeAssina,
            sobrenomesObrigatorios: collectState.sobrenomesObrigatorios,
            sobrenomesExcluidos: collectState.sobrenomesExcluidos,
            estiloPreferido: collectState.estiloPreferido,
            palpiteStatus: collectState.palpiteStatus,
          },
        }),
      });
      if (res.ok && shouldShowRadar(collectState)) {
        const live = await res.json();
        const axisList = live.radarAxes as Array<{ key: string; value: number }> | undefined;
        if (axisList) {
          const record = Object.fromEntries(axisList.map((a) => [a.key, a.value])) as unknown as RadarAxesData;
          setRadarAxes({
            expressao: record.expressao ?? 0.35,
            motivacao: record.motivacao ?? 0.35,
            destino: record.destino ?? 0.35,
            harmonia_triangulo: record.harmonia_triangulo ?? 0.35,
            sequencias: record.sequencias ?? 0.35,
          });
        }
      }
    } catch {
      // silencioso
    }
  };

  const handleEvaluateManual = async (event: React.FormEvent) => {
    event.preventDefault();
    if (manualLock.current || isRegenerating || manualUsed >= NOME_SOCIAL_MAX_MANUAIS) return;
    const isBaby = isRamoBebeCollect(collectState);
    const typedName = isBaby ? manualDraft.trim().replace(/\s+/g, ' ') : manualDraft;
    const invalid = validarNomeManual(typedName);
    if (invalid) { setManualNotice(invalid); return; }
    const existing = suggestions.find(s => normalizarChaveNome(s.nome) === normalizarChaveNome(typedName));
    if (existing) {
      setManualNotice('Este nome já está na comparação. Veja o resultado existente, sem consumir avaliação.');
      // Duplicata não substitui o nome já selecionado.
      rolarNoPainel(document.getElementById(`candidate-${existing.id}`), { bloco: 'nearest' });
      capturePostHogEvent('manual_name_duplicate', {});
      return;
    }
    manualLock.current = true; setManualLoading(true); setManualNotice(null);
    const abort = new AbortController(); manualAbort.current = abort;
    capturePostHogEvent('manual_name_started', {});
    try {
      if (isBaby) {
        const res = await fetchWithAuth('/api/baby-names', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abort.signal,
          body: JSON.stringify(buildManualBabyNameBody(collectState, typedName)),
        });
        const data = await res.json() as RawBabyNamesResponse;
        if (!res.ok) throw httpError(data.error || 'Não foi possível avaliar o nome.', res.status);
        const candidate = mapManualBabyName(data);
        if (!candidate) throw new Error('Não foi possível mostrar a leitura desse nome. Tente novamente.');
        const next = mergeChatSuggestionsCumulative(suggestions, [candidate]);
        const used = manualUsed + 1;
        setSuggestions(next);
        setManualUsed(used);
        flushChatSessionToStorage({ suggestions: next, manualUsed: used });
        setScrollCandidato({ id: candidate.id, n: Date.now() });
        setManualDraft('');
        capturePostHogEvent('manual_name_succeeded', { used });
        return;
      }

      const iniciarSessao = async (): Promise<string> => {
        const context = resolveRadarContext(collectState);
        const start = await fetchWithAuth('/api/evaluate-name', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: abort.signal,
          body: JSON.stringify({ action: 'start', chatKey: manualChatKey, nomeNascimento: confirmedName, dataNascimento: confirmedDate, areaFoco: context.areaFoco, ondeAssinaRaw: context.ondeAssinaRaw, sugestoesExistentes: suggestions.map(s => s.nome) }),
        });
        const startData = await start.json();
        if (!start.ok) throw httpError(startData.error || 'Não foi possível iniciar a avaliação.', start.status);
        return startData.sessionId as string;
      };
      const avaliar = (id: string) => fetchWithAuth('/api/evaluate-name', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: abort.signal,
        body: JSON.stringify({ action: 'evaluate', sessionId: id, nome: manualDraft, sugestoesExistentes: suggestions.map(s => s.nome) }),
      });
      let sessionId = manualSessionId || await iniciarSessao();
      let response = await avaliar(sessionId);
      let data = await response.json();
      // DEV-421: sessão de antes do deploy (id antigo) ou vencida. Abre outra uma vez, sem pedir
      // para a pessoa reiniciar a análise.
      if (response.status === 410 && data.expired) {
        sessionId = await iniciarSessao();
        response = await avaliar(sessionId);
        data = await response.json();
      }
      // O token muda a cada nome avaliado: guarda sempre o último.
      if (typeof data.sessionId === 'string' && data.sessionId) sessionId = data.sessionId;
      setManualSessionId(sessionId);
      flushChatSessionToStorage({ manualSessionId: sessionId, manualChatKey, ...(response.ok && typeof data.used === 'number' ? { manualUsed: data.used } : {}) });
      if (!response.ok) {
        if (data.limiteManuais) setManualUsed(NOME_SOCIAL_MAX_MANUAIS);
        capturePostHogEvent(data.limiteManuais ? 'manual_name_limit' : 'manual_name_failed', { status: response.status });
        throw httpError(data.error || 'Não foi possível avaliar. Tente novamente.', response.status);
      }
      setManualUsed(data.used);
      if (data.candidate) {
        setSuggestions(prev => mergeChatSuggestionsCumulative(prev, data.candidates ?? [data.candidate]));
        setAnalysisId(undefined); clearChatPdfEnsureInflight();
        lastAnalyzeSuggestionsFingerprintRef.current = null;
      }
      setManualNotice(data.duplicata ? 'Este nome já foi testado.' : null);
      if (data.candidate?.id) setScrollCandidato({ id: String(data.candidate.id), n: Date.now() });
      capturePostHogEvent(data.duplicata ? 'manual_name_duplicate' : 'manual_name_succeeded', { used: data.used });
      setManualDraft('');
    } catch (error) {
      if (!abort.signal.aborted) {
        reportFrontError(error, { fluxo: 'questionario', etapa: 'avaliar_nome_digitado', caminho: caminhoDe(collectState) });
        setManualNotice(error instanceof Error ? error.message : 'Não foi possível avaliar. Tente novamente.');
      }
    } finally {
      manualLock.current = false; setManualLoading(false);
    }
  };

  /** DEV-321: nomes do ramo artístico (3 próximos e 3 novos) pelo endpoint próprio. */
  const carregarNomesArtisticos = async (collect: ChatCollectState, excluir: string[]) => {
    const maisUma = excluir.length > 0;
    setIsRegenerating(true);
    if (!maisUma) setRegenerateNotice(NOTICE_CRIANDO_NOMES_ARTISTICOS);
    try {
      const res = await fetchWithAuth('/api/artistic-names', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildArtisticNamesBody(confirmedName, confirmedDate, collect, excluir)),
      });
      const data = (await res.json()) as RawArtisticNamesResponse;
      if (!res.ok) throw httpError(typeof data.error === 'string' ? data.error : 'Erro ao criar os nomes artísticos', res.status);
      const candidatos = mapArtisticNamesToCandidates(data);
      if (candidatos.length > 0) {
        capturePostHogEvent('suggestions_shown', { quantidade: candidatos.length, rodada: maisUma ? 'mais' : 'primeira' });
        for (const secao of ['proximos', 'novos'] as const) {
          const lista = (data as unknown as Record<string, unknown>)[secao];
          if (Array.isArray(lista) && lista.length > 0) capturePostHogEvent('artistic_section_viewed', { secao, quantidade: lista.length });
        }
        setSuggestions((prev) => mergeChatSuggestionsCumulative(prev, candidatos));
        setActiveSuggestionId(null);
        if (!maisUma) setScrollSistemaToken((n) => n + 1);
        setRegenerateNotice(artisticNamesNotice(data, collect.tipoNomeArtistico ?? null));
      } else {
        setRegenerateNotice(
          maisUma
            ? 'Não encontramos outros nomes diferentes dos que você já viu. Ajuste suas preferências para ver outras combinações.'
            : artisticNamesNotice(data, collect.tipoNomeArtistico ?? null) ??
                'Não foi possível criar nomes artísticos agora. Tente de novo.',
        );
      }
    } catch (err) {
      console.error(err);
      reportFrontError(err, { fluxo: 'nomes_artistico', etapa: 'gerar_nomes', caminho: 'artistico' });
      setRegenerateNotice(
        err instanceof Error ? err.message : 'Não foi possível criar os nomes artísticos. Tente de novo.',
      );
    } finally {
      setIsRegenerating(false);
    }
  };

  /** DEV-326: nomes do caminho do bebê (dos pais e sugestões) pelo endpoint próprio. */
  const carregarNomesBebe = async (collect: ChatCollectState, excluir: string[], sugestoesJaVistas = excluir) => {
    const maisUma = excluir.length > 0;
    setIsRegenerating(true);
    if (!maisUma) setRegenerateNotice(NOTICE_CALCULANDO_NOMES_BEBE);
    try {
      const res = await fetch('/api/baby-names', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildBabyNamesBody(collect, excluir, sugestoesJaVistas)),
      });
      const data = (await res.json()) as RawBabyNamesResponse;
      if (!res.ok) throw httpError(typeof data.error === 'string' ? data.error : 'Erro ao calcular os nomes do bebê', res.status);
      setBabyJanela(data.janela ?? null);
      const candidatos = mapBabyNamesToCandidates(data);
      if (candidatos.length > 0) {
        const totalNovos = contarSugestoesDoSistema(candidatos);
        if (totalNovos > 0) capturePostHogEvent('suggestions_shown', { quantidade: totalNovos, rodada: maisUma ? 'mais' : 'primeira' });
        if (data.janela) capturePostHogEvent('baby_window_viewed', { dias_total: data.janela.dias });
        setSuggestions((prev) => mergeChatSuggestionsCumulative(prev, candidatos));
        if (!maisUma || totalNovos > 0) setActiveSuggestionId(null);
        if (!maisUma) setScrollSistemaToken((n) => n + 1);
      }
      setRegenerateNotice(
        babyNamesNotice(data, collect.bebeSituacao, maisUma)
          ?? (candidatos.length === 0 ? 'Não foi possível calcular os nomes agora. Tente de novo.' : null),
      );
    } catch (err) {
      console.error(err);
      reportFrontError(err, { fluxo: 'nomes_bebe', etapa: 'gerar_nomes', caminho: 'bebe' });
      setRegenerateNotice(err instanceof Error ? err.message : 'Não foi possível calcular os nomes do bebê. Tente de novo.');
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleRegenerate = async () => {
    if (manualLock.current || isRegenerating) return;
    capturePostHogEvent('gerar_mais_clicked', { ja_mostradas: suggestions.length });
    if (isRamoBebeCollect(collectState)) {
      // DEV-326: "Gerar outras opções" do caminho do bebê usa o motor próprio e não depende da certidão.
      setRegenerateNotice(null);
      await carregarNomesBebe(
        collectState,
        suggestions.map((x) => x.nome),
        suggestions.filter((x) => x.origem !== 'manual' && x.grupoBebe !== 'seu').map((x) => x.nome),
      );
      return;
    }
    if (!confirmedName.trim() || !confirmedDate.trim()) return;
    if (isRamoArtisticoCollect(collectState)) {
      // DEV-321: "Gerar outras opções" do ramo artístico usa o motor próprio, sem misturar com o Nome Social.
      setRegenerateNotice(null);
      await carregarNomesArtisticos(
        collectState,
        suggestions.filter((s) => s.origem !== 'manual').map((s) => s.nome),
      );
      return;
    }
    setIsRegenerating(true);
    setRegenerateNotice(null);
    try {
      const nomesExcluidos = suggestions.filter(s => s.origem !== 'manual').map((s) => s.nome);
      const res = await fetchWithAuth('/api/regenerate-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          { ...buildRegenerateRequestBody({
            analysisId,
            nomeNascimento: confirmedName,
            dataNascimento: confirmedDate,
            collect: collectState,
            nomesExcluidos,
          }), nomesManuaisExcluidos: suggestions.filter(s => s.origem === 'manual').map(s => s.nome) }
        ),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429 && data.limiteGerarMais) {
          setRegenerateNotice(
            typeof data.error === 'string'
              ? data.error
              : 'Você já usou o limite de sugestões extras desta rodada.',
          );
          return;
        }
        throw httpError(typeof data.error === 'string' ? data.error : 'Erro ao regenerar opções', res.status);
      }

      if (data.semOpcoesElegiveis) {
        setRegenerateNotice(
          `Não encontramos novas assinaturas sem bloqueios e com nota de ${data.scoreMinimoSugestao ?? 70} ou mais dentro das suas preferências atuais. Volte às perguntas para rever acentos, sobrenomes ou abertura a mudanças.`,
        );
        return;
      }

      if (isRegeneratePoolExhausted(data, nomesExcluidos)) {
        setRegenerateNotice(
          'Não encontramos outras assinaturas diferentes dentro dos filtros do seu questionário. Você pode revisar sobrenomes ou abertura para mudança, ou escolher uma das opções acima.'
        );
        return;
      }

      const novos = mapRegenerateApiToCandidates(data, 3);
      if (novos.length > 0) {
        capturePostHogEvent('suggestions_shown', { quantidade: novos.length, rodada: 'mais' });
        setSuggestions((prev) => mergeChatSuggestionsCumulative(prev, novos));
        setActiveSuggestionId(null);
      } else {
        setRegenerateNotice(
          'Não há novas combinações disponíveis agora. Tente ajustar sobrenomes ou o quanto você topa mudar o nome.'
        );
      }
    } catch (err) {
      console.error(err);
      reportFrontError(err, { fluxo: 'nomes_dia_a_dia', etapa: 'regerar', caminho: 'dia_a_dia' });
      setRegenerateNotice(
        err instanceof Error ? err.message : 'Não foi possível gerar novas opções. Tente de novo.'
      );
    } finally {
      setIsRegenerating(false);
    }
  };

  const activeSuggestion = suggestions.find((s) => s.id === activeSuggestionId);

  const contextChips = React.useMemo(
    () => buildQuestionnaireContextChips(collectState),
    [collectState]
  );

  const radarLabels = React.useMemo(
    () => getRadarAxisLabels(collectState.areaFoco),
    [collectState.areaFoco]
  );

  React.useEffect(() => {
    if (!confirmedName.trim() || !confirmedDate.trim()) return;
    try {
      const record = motorRadarToRecord(
        computeContextualRadarAxes(confirmedName, confirmedDate, resolveRadarContext(collectState))
      );
      setRadarAxes(record);
    } catch {
      // silencioso
    }
  }, [confirmedName, confirmedDate, collectState]);

  React.useEffect(() => {
    if (!activeSuggestion?.nome || !confirmedDate.trim()) {
      setRadarOverlayAxes(null);
      return;
    }
    try {
      const record = motorRadarToRecord(
        computeContextualRadarAxes(activeSuggestion.nome, confirmedDate, resolveRadarContext(collectState))
      );
      setRadarOverlayAxes(record);
    } catch {
      setRadarOverlayAxes(null);
    }
  }, [activeSuggestionId, activeSuggestion?.nome, confirmedDate, collectState]);
  const starPanelData = activeSuggestion ? activeSuggestion.panel : basePanel;
  const profileCollectionComplete =
    currentStepId === 'fim_coleta' || currentStepId === 'conclusao';
  // DEV-326: no caminho do bebê o painel do nome de nascimento do usuário não se aplica; só aparece
  // o painel do nome do bebê selecionado.
  // Também fica escondido enquanto o caminho não foi escolhido: a escolha vem antes de qualquer nome.
  const aguardandoCaminho =
    caminhoInicialAtivo && isSubscriber && !birthConfirmed && !answers.onboarding_caminho;
  // DEV-359: no bebê o painel nunca compara com o nome de nascimento de quem usa o chat; o nome
  // escolhido aparece no próprio painel do bebê.
  // O painel geral cede lugar aos cartões de cada caminho.
  const ramoArtistico = isRamoArtisticoCollect(collectState);
  const ocultaPainelDoUsuario = aguardandoCaminho || isRamoBebeCollect(collectState) || ramoArtistico;
  // DEV-362: textos do banco para os painéis calculados no navegador. O pedido leva só o público.
  const versaoTextos = useTextosPainel(ramoArtistico ? 'artistico' : isRamoBebeCollect(collectState) ? 'bebe' : null);
  const mapaArtistico = React.useMemo(
    () => (ramoArtistico ? montarMapaArtistico(collectState) : null),
    [ramoArtistico, collectState],
  );
  const leituraArtistica = React.useMemo(
    () =>
      ramoArtistico && activeSuggestion
        ? montarLeituraNomeArtistico(activeSuggestion.nome, confirmedDate, collectState, birthConfirmed ? confirmedName : null)
        : null,
    [ramoArtistico, activeSuggestion, confirmedDate, collectState, versaoTextos, birthConfirmed, confirmedName],
  );
  const nascimentoArtistico = ramoArtistico && birthConfirmed ? artisticoNascimentoDoPainel(basePanel) : null;
  const compararNascimentoArtistico = collectState.tipoNomeArtistico !== 'diferente' &&
    (activeSuggestion?.secao === 'proximo' || (activeSuggestion?.secao !== 'novo' && collectState.tipoNomeArtistico === 'proximo')) &&
    nascimentoArtistico?.nome.normalize('NFC').toLocaleLowerCase('pt-BR') === confirmedName.trim().normalize('NFC').toLocaleLowerCase('pt-BR');
  const artisticPanel =
    mapaArtistico && (nascimentoArtistico || mapaArtistico.etapas > 0 || leituraArtistica) ? (
      <FluxoErrorBoundary fluxo="nomes_artistico" caminho="artistico" ilha="ChatArtisticPanel" compacto>
        <ChatArtisticPanel mapa={mapaArtistico} nascimento={nascimentoArtistico} selecionado={leituraArtistica} compararNascimento={compararNascimentoArtistico} />
      </FluxoErrorBoundary>
    ) : null;
  // DEV-359: no caminho do bebê o painel mostra o mapa do bebê conforme a entrevista avança.
  const mapaBebe = React.useMemo(
    () => isRamoBebeCollect(collectState)
      ? { ...montarMapaBebe(collectState), nomeParaTriangulo: activeSuggestion?.nome }
      : null,
    [collectState, activeSuggestion?.nome, versaoTextos],
  );
  const babyMapPanel = mapaBebe && (mapaBebe.etapas > 0 || mapaBebe.nomeParaTriangulo) ? mapaBebe : null;
  const extraReadingPanel = mapaBebe?.etapas === 0 ? <ChatBabyMapIntro />
    : mapaBebe?.modoJanela && mapaBebe.data
      ? <ChatBabyWindowComparison key={mapaBebe.data} mapa={mapaBebe} candidatos={suggestions} />
      : artisticPanel;
  const babySelected = React.useMemo(() => {
    if (!isRamoBebeCollect(collectState)) return null;
    const registradoSemEscolha = collectState.bebeSituacao === 'nasceu_registrado' && !activeSuggestion;
    // DEV-359: bebê registrado já mostra a leitura do nome do registro antes de escolher uma forma.
    if (registradoSemEscolha) {
      const doRegistro = suggestions.find((s) => s.grupoBebe === 'seu' && s.origem !== 'manual');
      const leituraRegistro = doRegistro ? montarLeituraNomeBebe(doRegistro.nome, collectState) : null;
      return leituraRegistro ? { leitura: leituraRegistro, nota: doRegistro!.score, rotulo: 'Nome registrado' } : null;
    }
    if (!activeSuggestion) return null;
    // DEV-359: no bebê registrado, a harmonização é comparada com o nome do registro.
    const base =
      collectState.bebeSituacao === 'nasceu_registrado'
        && (activeSuggestion.grupoBebe === 'harmonizado' || activeSuggestion.origem === 'manual')
        ? suggestions.find((s) => s.grupoBebe === 'seu' && s.origem !== 'manual')
        : undefined;
    const leitura = montarLeituraNomeBebe(activeSuggestion.nome, collectState, base?.nome.split(' ')[0]);
    if (!leitura) return null;
    const leituraBase = base ? montarLeituraNomeBebe(base.nome, collectState) : null;
    return {
      leitura,
      nota: activeSuggestion.score,
      calendario: activeSuggestion.calendario,
      registrado: base && leituraBase ? { leitura: leituraBase, nota: base.score } : undefined,
      rotulo:
        activeSuggestion.origem === 'manual'
          ? 'Nome testado por você'
          : collectState.bebeSituacao === 'nasceu_registrado'
          ? activeSuggestion.grupoBebe === 'harmonizado'
            ? 'Forma harmonizada'
            : 'Nome registrado'
          : collectState.bebeSituacao === 'nao_nasceu'
            ? 'Nome escolhido para o bebê'
            : 'Nome escolhido',
    };
  }, [collectState, activeSuggestion, suggestions, versaoTextos]);
  const showScoreCard = Boolean(basePanel) && !ocultaPainelDoUsuario;
  const showStarDetail = birthConfirmed && Boolean(basePanel) && !ocultaPainelDoUsuario;
  const showRadarPanel = shouldShowRadar(collectState) && !ocultaPainelDoUsuario;
  const showReadingSummaryPanel = birthConfirmed && Boolean(basePanel) && !ocultaPainelDoUsuario;
  const activeReadingSummary = activeSuggestionId
    ? harmonizedSummaries[activeSuggestionId] ?? null
    : birthReadingSummary;
  const activeReadingLoading = Boolean(activeSuggestionId) && readingSummaryLoading;

  const summaryCount =
    (showScoreCard ? 1 : 0) +
    (showStarDetail ? 1 : 0) +
    (showRadarPanel ? 1 : 0) +
    (showReadingSummaryPanel && (activeReadingSummary || activeReadingLoading) ? 1 : 0) +
    (babyMapPanel ? 1 : 0) +
    (extraReadingPanel ? 1 : 0);

  const hasSuggestionsMessage = messages.some((m) => m.type === 'suggestions');
  const freePaywallActive = !resumeUnresolved && !paidAccessActive && chatPhase === 'free_paywall';

  const suggestionSelected = Boolean(activeSuggestionId);
  const suggestionRank =
    activeSuggestionId != null
      ? Math.max(1, suggestions.findIndex((s) => s.id === activeSuggestionId) + 1)
      : 0;

  const { omitRestartFromDockLayout, restartExitActive } = useDockRestartForSummary(drawerOpen);

  const showReadingAction = birthConfirmed && (ocultaPainelDoUsuario
    ? Boolean(babyMapPanel || extraReadingPanel)
    : Boolean(basePanel));

  const chatDockInput = {
    birthConfirmed,
    canShowSummary: showReadingAction,
    profileCollectionComplete,
    hasSuggestionsMessage,
    canRestart: true,
    canRegenerate:
      profileCollectionComplete &&
      suggestions.length > 0 &&
      podePedirGerarMais(contarSugestoesDoSistema(suggestions)),
    suggestionSelected,
    freePaywallActive,
    summaryPanelOpen: omitRestartFromDockLayout,
  };

  const chatDockScreen = resolveChatDockScreen(chatDockInput);

  const chatDockLayout = chatDockScreen ? buildChatDockLayout(chatDockScreen, chatDockInput) : null;

  useEffect(() => {
    return () => {
      freePdfAbortRef.current?.abort();
      clearChatPdfEnsureInflight();
    };
  }, []);

  const previousAnalysisLookupRef = useRef(false);
  const continueClick = useRef<{ timeStamp: number; clientX: number; clientY: number } | null>(null);
  const continueNewAnalysisRef = useRef<string | null>(null);
  const [previousAnalysis, setPreviousAnalysis] = useState<{
    payload: string; id: string; proceed: () => void;
  } | null>(null);
  const buildPaidAnalysisPayload = useCallback(() => {
    const isBaby = isRamoBebeCollect(collectState);
    const birthName = isBaby ? (activeSuggestion?.nome?.trim() ?? '') : confirmedName.trim();
    const birthDate = isBaby ? (collectState.bebeData?.trim() ?? '') : confirmedDate.trim();
    if (!activeSuggestion?.nome?.trim() || !birthName || !birthDate) return null;
    return buildChatPdfAnalyzePayload({
      birthName, birthDate, selectedSocialName: activeSuggestion.nome,
      collect: collectState, suggestions, babyJanela,
    });
  }, [activeSuggestion?.nome, confirmedName, confirmedDate, collectState, suggestions, babyJanela]);
  const currentPaidPayload = buildPaidAnalysisPayload();
  const currentPaidPayloadKey = currentPaidPayload ? JSON.stringify(currentPaidPayload) : null;
  useEffect(() => {
    continueNewAnalysisRef.current = null;
    setPreviousAnalysis(null);
  }, [currentPaidPayloadKey, userId, paidAccessActive]);
  const currentPayloadRef = useRef(currentPaidPayloadKey);
  currentPayloadRef.current = currentPaidPayloadKey;

  const ensurePaidAnalysisIdForPdf = useCallback(
    async (signal: AbortSignal): Promise<string | undefined> => {
      const suggestionsFingerprint = chatSuggestionsExportFingerprint(
        chatSuggestionsToExportNames(suggestions),
      );
      const isBaby = isRamoBebeCollect(collectState);
      const effectiveBirthName = isBaby
        ? (activeSuggestion?.nome?.trim() ?? '')
        : confirmedName.trim();
      const effectiveBirthDate = isBaby
        ? (collectState.bebeData?.trim() ?? '')
        : confirmedDate.trim();

      if (
        !paidAccessActive ||
        !activeSuggestion?.nome?.trim() ||
        !effectiveBirthName ||
        !effectiveBirthDate
      ) {
        return undefined;
      }

      const selectedKey = activeSuggestion.nome.trim().toLowerCase();
      if (
        analysisId &&
        lastAnalyzeSuggestionsFingerprintRef.current === suggestionsFingerprint &&
        lastAnalyzeSelectedNameRef.current === selectedKey
      ) {
        return analysisId;
      }

      const key = buildChatPdfEnsureKey(
        effectiveBirthName,
        effectiveBirthDate,
        activeSuggestion.nome,
        suggestionsFingerprint,
      );

      return runChatPdfEnsureOnce(
        key,
        async (innerSignal) => {
          if (innerSignal.aborted) return undefined;
          const payload = buildPaidAnalysisPayload();
          const confirmed = payload && continueNewAnalysisRef.current === JSON.stringify(payload);
          const res = await fetchWithAuth('/api/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: innerSignal,
            body: JSON.stringify(confirmed ? { ...payload, prior_chat_intent: 'continue' } : payload),
          });
          const data = (await res.json()) as { analysisId?: string; error?: string };
          if (!res.ok) {
            throw new Error(typeof data.error === 'string' ? data.error : 'Erro ao salvar análise');
          }
          const id = data.analysisId?.trim();
          if (!id) return undefined;
          lastAnalyzeSuggestionsFingerprintRef.current = suggestionsFingerprint;
          lastAnalyzeSelectedNameRef.current = selectedKey;
          setAnalysisId(id);
          return id;
        },
        signal
      );
    },
    [
      analysisId,
      paidAccessActive,
      activeSuggestion?.nome,
      confirmedName,
      confirmedDate,
      collectState,
      suggestions,
      buildPaidAnalysisPayload,
    ]
  );

  useEffect(() => {
    if (!analysisId || !paidAccessActive) return;
    const fp = chatSuggestionsExportFingerprint(chatSuggestionsToExportNames(suggestions));
    const selKey = activeSuggestion?.nome?.trim().toLowerCase() ?? null;
    if (
      (lastAnalyzeSuggestionsFingerprintRef.current != null &&
        lastAnalyzeSuggestionsFingerprintRef.current !== fp) ||
      (lastAnalyzeSelectedNameRef.current != null &&
        selKey != null &&
        lastAnalyzeSelectedNameRef.current !== selKey)
    ) {
      setAnalysisId(undefined);
      clearChatPdfEnsureInflight();
    }
  }, [suggestions, analysisId, paidAccessActive, activeSuggestion?.nome]);

  const {
    model: pdfCtaModel,
    onDockClick: onPdfDockClick,
    onStickyClick: onPdfStickyClick,
    triggerAutoPdf,
    resendEmail: onPdfResendEmail,
    resending: pdfResending,
    toastUi: pdfToastUi,
    pdfOverlayUi,
  } = useChatPdfCta({
    suggestionSelected,
    selectedNome: activeSuggestion?.nome ?? null,
    selectedScore: activeSuggestion?.score ?? 0,
    suggestionRank: suggestionRank || 1,
    analysisId,
    ensureAnalysisId: paidAccessActive ? ensurePaidAnalysisIdForPdf : undefined,
    onSaveSuccess: () => {
      resetChat();
    },
    onPdfSuccess: () => {
      resetChat();
    },
    isFree: !paidAccessActive,
    emailConfirmed,
    screen: chatDockScreen ?? 'chat_questionnaire',
  });

  const withPreviousAnalysisNotice = useCallback(async (proceed: () => void) => {
    if (!paidAccessActive || !emailConfirmed || analysisId || !currentPaidPayloadKey
      || continueNewAnalysisRef.current === currentPaidPayloadKey) {
      proceed();
      return;
    }
    if (previousAnalysisLookupRef.current) return;
    previousAnalysisLookupRef.current = true;
    let priorId: string | null = null;
    try {
      const res = await fetchWithAuth('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...JSON.parse(currentPaidPayloadKey), prior_chat_intent: 'check' }),
        signal: AbortSignal.timeout(2500),
      });
      const result = res.ok ? await res.json() : null;
      if (typeof result?.analysisId === 'string' && /^[a-f0-9-]{36}$/i.test(result.analysisId)) {
        priorId = result.analysisId;
      }
    } catch {
      // A consulta é auxiliar; indisponibilidade não impede a análise.
    } finally {
      previousAnalysisLookupRef.current = false;
    }
    if (currentPayloadRef.current !== currentPaidPayloadKey) return;
    if (!priorId) {
      // A decisão final do modal é criar uma análise, mesmo se a consulta falhar.
      continueNewAnalysisRef.current = currentPaidPayloadKey;
      proceed();
    } else setPreviousAnalysis({ payload: currentPaidPayloadKey, id: priorId, proceed });
  }, [paidAccessActive, emailConfirmed, analysisId, currentPaidPayloadKey]);
  const onStickyWithNotice = useCallback(() =>
    void withPreviousAnalysisNotice(onPdfStickyClick), [withPreviousAnalysisNotice, onPdfStickyClick]);
  const onDockWithNotice = useCallback(() =>
    void withPreviousAnalysisNotice(onPdfDockClick), [withPreviousAnalysisNotice, onPdfDockClick]);

  useEffect(() => {
    if (!paidAccessActive || !resumeChoice) return;
    if (resumeChoice.analysis_id && !analysisId) {
      setAnalysisId(resumeChoice.analysis_id);
    }
    const chosenName = resumeChoice.chosen_signature?.trim();
    if (!chosenName || suggestions.length === 0) return;

    const matched = suggestions.find(
      (s) => s.nome.trim().toLowerCase() === chosenName.toLowerCase()
    );
    if (!matched) return;

    if (activeSuggestionId !== matched.id) {
      setActiveSuggestionId(matched.id);
      return;
    }

    if (resumeChoice.pdf_generated || autoPdfTriggeredRef.current.has(resumeChoice.id)) {
      return;
    }

    autoPdfTriggeredRef.current.add(resumeChoice.id);
    void (async () => {
      const marked = await markChatResumePdfGenerated(resumeChoice.id);
      if (!marked) {
        setResumeChoice((prev) => (prev ? { ...prev, pdf_generated: true } : null));
        return;
      }
      setResumeChoice((prev) => (prev ? { ...prev, pdf_generated: true } : null));
      await triggerAutoPdf();
    })();
  }, [
    paidAccessActive,
    resumeChoice,
    analysisId,
    suggestions,
    activeSuggestionId,
    triggerAutoPdf,
  ]);

  const prevPdfVisibleRef = useRef(false);
  useEffect(() => {
    const nowVisible = pdfCtaModel.visible;
    if (prevPdfVisibleRef.current && !nowVisible) {
      setPdfCircleExiting(true);
      const t = window.setTimeout(() => setPdfCircleExiting(false), 180);
      return () => window.clearTimeout(t);
    }
    prevPdfVisibleRef.current = nowVisible;
    return undefined;
  }, [pdfCtaModel.visible]);

  const openSummaryPanel = (opts?: {
    trigger?: 'manual' | 'auto_card_tap';
    namePosition?: number;
    cardHeader?: ReadingSheetCardHeader | null;
    scrollHarmonized?: boolean;
  }) => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest('[data-nm-reading-trigger]')) {
      readingReturnFocusRef.current = active;
    }
    const trigger = opts?.trigger ?? 'manual';
    readingOpenTriggerRef.current = trigger;
    readingOpenedAtRef.current = Date.now();
    readingMaxScrollRef.current = 0;
    if (opts?.cardHeader) {
      setSheetHeaderFromCard(opts.cardHeader);
    } else if (trigger === 'manual') {
      if (activeSuggestion && basePanel) {
        setSheetHeaderFromCard({
          suggestedName: activeSuggestion.nome,
          chosenScore: activeSuggestion.score,
          baseScore: basePanel.score,
        });
      } else {
        setSheetHeaderFromCard(null);
      }
    }
    setScrollHarmonizedOnEnter(Boolean(opts?.scrollHarmonized));
    if (!drawerOpen) {
      capturePostHogEvent('summary_drawer_opened', {
        screen: chatDockScreen ?? 'chat_questionnaire',
        step: currentStepId,
      });
      capturePostHogEvent('reading_panel_open', {
        trigger,
        time_open_ms: 0,
        max_scroll_pct: 0,
      });
    }
    setReadingSnap((prev) => (prev === 'closed' ? 'full' : prev));
  };

  const closeSummaryPanel = (method: SummaryPanelCloseMethod) => {
    const mapped = method === 'escape' ? 'x' : method;
    const timeOpenMs = readingOpenedAtRef.current
      ? Date.now() - readingOpenedAtRef.current
      : 0;
    capturePostHogEvent('summary_drawer_closed', {
      screen: chatDockScreen ?? 'chat_questionnaire',
      method: mapped,
    });
    capturePostHogEvent('reading_panel_close', {
      trigger: mapped,
      time_open_ms: timeOpenMs,
      max_scroll_pct: readingMaxScrollRef.current,
    });
    setReadingSnap('closed');
    setScrollHarmonizedOnEnter(false);
    readingOpenedAtRef.current = null;
    const el = chatScrollRef.current;
    if (el) el.scrollTop = chatScrollTopRestoreRef.current;
    const target = readingReturnFocusRef.current;
    readingReturnFocusRef.current = null;
    if (target) requestAnimationFrame(() => target.focus());
  };

  useEffect(() => {
    const pendingId = openSheetAfterCardTapRef.current;
    if (!pendingId || activeSuggestionId !== pendingId) return;
    openSheetAfterCardTapRef.current = null;
    const sug = suggestions.find((s) => s.id === pendingId);
    if (!sug?.panel || !basePanel) return;
    if (typeof window !== 'undefined' && !window.matchMedia('(max-width: 1023px)').matches) return;
    const pressed = document.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (pressed) readingReturnFocusRef.current = pressed;
    const rank = Math.max(1, suggestions.findIndex((s) => s.id === pendingId) + 1);
    openSummaryPanel({
      trigger: 'auto_card_tap',
      namePosition: rank,
      cardHeader: {
        suggestedName: sug.nome,
        chosenScore: sug.score,
        baseScore: basePanel.score,
      },
      scrollHarmonized: true,
    });
  }, [activeSuggestionId, suggestions, basePanel]);

  const handleDockSecondary = (action: DockSecondaryActionId, position: number) => {
    capturePostHogEvent('dock_action_clicked', {
      screen: chatDockScreen ?? 'chat_questionnaire',
      action,
      position,
    });

    if (action === 'summary' || action === 'reading') {
      if (drawerOpen) {
        closeSummaryPanel('trigger');
      } else {
        openSummaryPanel();
      }
      return;
    }
    if (action === 'restart') {
      handleRequestReset();
      return;
    }
    if (action === 'free_pdf') {
      void handleFreePdfDownload('dock');
      return;
    }
    if (action === 'other_options') {
      void handleRegenerate();
    }
  };

  const handleDockPrimary = (action: DockPrimaryActionId) => {
    capturePostHogEvent('dock_primary_clicked', {
      screen: chatDockScreen ?? 'chat_suggestions',
      action,
      is_free: !paidAccessActive,
    });
    if (action === 'unlock_nome_social') {
      goPaywallCheckout('dock');
    }
  };

  const sidebarSection = (
    <div className="flex flex-col gap-4">
      <ChatSidebarSection
        birthPanel={basePanel}
        harmonizedPanel={activeSuggestion?.panel ?? null}
        showScoreCard={showScoreCard}
        showStarDetail={showStarDetail}
        starPanelData={starPanelData}
        isSuggestion={Boolean(activeSuggestionId)}
        onResetToBase={() => setActiveSuggestionId(null)}
        radarAxes={radarAxes}
        radarOverlayAxes={radarOverlayAxes}
        radarLabels={radarLabels}
        radarShowNumericLabels={Boolean(activeSuggestionId) && profileCollectionComplete}
        contextChips={contextChips}
        showRadar={showRadarPanel && paidAccessActive}
        readingSummary={activeReadingSummary}
        readingSummaryLoading={activeReadingLoading}
        showReadingSummary={showReadingSummaryPanel}
        babyMap={babyMapPanel}
        babySelected={babySelected}
        extraPanel={extraReadingPanel}
      />
      {freePaywallActive && (
        <ChatPaywallSidebarCta
          priceLabel={paywallPriceLabel}
          onClick={() => goPaywallCheckout('panel')}
        />
      )}
    </div>
  );

  const progress = chatProgressSteps({
    answers,
    remaining,
    onboarding: !birthConfirmed,
    path: normalizeChatPath(collectState.motivoHarmonizacao) ?? scopedPath,
    profilePrefilled: hasRegisteredBirthName,
    genderKnown: Boolean(draftGender || initialProfileGender),
    resultReady: !loading && ((chatPhase === 'free_paywall' && Boolean(basePanel))
      || (profileCollectionComplete && suggestions.length > 0)),
  });

  useEffect(() => {
    publishDesktopHeader({
      progress,
      actions: (
        <>
          {freePaywallActive ? (
            <ChatPaywallStickyDesktop
              visible={paywallStickyVisible}
              onClick={() => goPaywallCheckout('sticky')}
            />
          ) : (
            <ChatPdfStickyDesktop
              model={pdfCtaModel}
              onClick={onStickyWithNotice}
              onResendEmail={onPdfResendEmail}
              resending={pdfResending}
            />
          )}
          <ChatRestartButton
            onClick={handleRequestReset}
            className="inline-flex"
          />
        </>
      ),
    });

    return () => {
      clearDesktopHeader();
    };
  }, [
    progress.currentStep,
    progress.totalSteps,
    freePaywallActive,
    paywallStickyVisible,
    pdfCtaModel,
    pdfResending,
    onStickyWithNotice,
    onPdfResendEmail,
    handleRequestReset,
  ]);

  return (
    <div ref={molduraRef} className="w-full h-full min-h-0 flex flex-col overflow-hidden">
      <div className="lg:hidden">
        <ChatProgress
          currentStep={progress.currentStep}
          totalSteps={progress.totalSteps}
          remaining={remaining}
          className="shrink-0 z-20 bg-dark-deeper/95 backdrop-blur-md border-b border-white/5"
          trailing={
            <>
              {mobileKeyboardOpen && showReadingAction ? (
                <ChatReadingHeaderTrigger
                  badge={mobileSelectionBadge}
                  onOpen={openSummaryPanel}
                />
              ) : null}
              {freePaywallActive ? (
                <ChatPaywallStickyDesktop
                  visible={paywallStickyVisible}
                  onClick={() => goPaywallCheckout('sticky')}
                />
              ) : (
                <ChatPdfStickyDesktop
                  model={pdfCtaModel}
                  onClick={onStickyWithNotice}
                  onResendEmail={onPdfResendEmail}
                  resending={pdfResending}
                />
              )}
              <ChatRestartButton
                onClick={handleRequestReset}
                className="hidden md:inline-flex"
              />
            </>
          }
        />
      </div>
      <div className="hidden lg:block h-14 shrink-0" aria-hidden="true" />

      <div
        className={`flex-1 min-h-0 w-full mx-auto grid min-h-0 ${
          sidebarExpanded
            ? 'grid-cols-1 px-2.5 sm:px-4 md:px-5 lg:px-6 md:pr-1 lg:pr-1.5'
            : [
                'grid-cols-1',
                'md:grid-cols-[minmax(0,1fr)_minmax(200px,42%)]',
                'lg:grid-cols-[minmax(0,1fr)_minmax(260px,36%)]',
                'xl:grid-cols-[minmax(0,1fr)_minmax(300px,32%)]',
                '2xl:grid-cols-[minmax(0,1fr)_minmax(340px,30%)]',
                'gap-2 sm:gap-3 md:gap-4 lg:gap-5 xl:gap-6 2xl:gap-8',
                'px-2.5 sm:px-4 md:pl-5 lg:pl-6 xl:pl-8 2xl:pl-10 md:pr-1 lg:pr-1.5',
              ].join(' ')
        }`}
      >
        <main
          className={`relative flex flex-col min-h-0 min-w-0 py-3 md:py-3 lg:py-4 ${
            sidebarExpanded ? 'hidden' : ''
          }`}
        >
          <div
            ref={chatScrollRef}
            className="flex-1 min-h-0 chat-scroll-pane space-y-3 pb-4 pt-1 pl-0.5 max-lg:pb-[var(--nm-mobile-dock-clearance)] lg:pb-6"
          >
            {restoredPathDraft && scopedPath && (
              <p role="status" className="text-xs text-chat-muted px-3 py-2">
                Conversa em andamento retomada · {CHAT_PATH_TITLES[scopedPath]}
              </p>
            )}
            {messages.map((msg) => {
              if (msg.type === 'profile_confirm' && (birthConfirmed || answers.onboarding_confirm === 'ok')) return null;
              if (msg.id.startsWith('sug-choice-')) return null;
              if (msg.sender === 'user') {
                return <UserBubble key={msg.id} content={msg.content} />;
              }

              const pending =
                freePaywallActive || chatPhase === 'free_paywall'
                  ? false
                  : isInteractionPending(msg, currentStepId, answers, birthConfirmed);

              if (msg.type === 'free_birth_analysis' && basePanel) {
                return (
                  <NmBubble key={msg.id} wide={msg.wide} eyebrow={msg.eyebrow}>
                    <p className="text-chat-ink leading-relaxed">{msg.content}</p>
                    <ChatFreeBirthAnalysisBody panel={basePanel} />
                  </NmBubble>
                );
              }

              if (msg.type === 'free_paywall') {
                return (
                  <div key={msg.id} ref={paywallBubbleRef}>
                    <NmBubble wide eyebrow="PRÓXIMO PASSO">
                      <ChatFreePaywallBubble
                        priceLabel={paywallPriceLabel}
                        showPurchase={!resumeUnresolved && !paidAccessActive}
                        pdfLoading={freePdfLoading}
                        onPaidClick={() => goPaywallCheckout('bubble')}
                        onFreePdfClick={() => void handleFreePdfDownload('bubble')}
                      />
                    </NmBubble>
                  </div>
                );
              }

              if (msg.type === 'free_post_pdf') {
                return (
                  <NmBubble key={msg.id} wide>
                    <p className="text-chat-ink leading-relaxed">{msg.content}</p>
                  </NmBubble>
                );
              }

              if (msg.type === 'suggestions') {
                if (!paidAccessActive) return null;
                if (!profileCollectionComplete) return null;
                return (
                  <div key={msg.id} className="w-full my-2 animate-fade-in">
                    <SuggestionPicker
                      sexoBebePrevisto={isRamoBebeCollect(collectState)
                        && collectState.bebeSituacao === 'nao_nasceu' && collectState.bebeDataTipo === 'prevista'
                        && (collectState.bebeSexo === 'menina' || collectState.bebeSexo === 'menino')
                        ? collectState.bebeSexo : undefined}
                      scrollSistemaToken={scrollSistemaToken}
                      scrollCandidato={scrollCandidato}
                      suggestions={suggestions}
                      selectedId={activeSuggestionId}
                      onSelect={handleSuggestionSelect}
                      onRegenerate={handleRegenerate}
                      onBack={previousStepFor('fim_coleta') ? handleGoBack : undefined}
                      backLabel={isRamoBebeCollect(collectState) ? 'Voltar à pergunta anterior' :
                        ['preferencias_evitar_social', 'preferencias_assinatura'].some((step) => step === previousStepFor('fim_coleta'))
                          ? 'Rever preferência de acento' : undefined}
                      isRegenerating={isRegenerating}
                      regenerateNotice={regenerateNotice}
                      canRegenerate={!manualLoading && podePedirGerarMais(contarSugestoesDoSistema(suggestions))}
                      manualSlot={(
                        <div className="space-y-3">
                        <form
                          onSubmit={handleEvaluateManual}
                          className="flex flex-col flex-1 min-w-0 gap-2"
                        >
                          <label htmlFor="manual-name" className="sr-only">
                            Teste um nome da sua escolha
                          </label>
                          <div className="flex flex-col sm:flex-row min-w-0 items-stretch sm:items-center gap-3">
                          <input
                            id="manual-name"
                            type="text"
                            value={manualDraft}
                            onChange={e => setManualDraft(e.target.value)}
                            maxLength={isRamoBebeCollect(collectState) ? 80 : 150}
                            autoComplete="off"
                            disabled={manualLoading || isRegenerating}
                            aria-label="Avaliar um nome que você escolheu (opcional)"
                            aria-describedby="manual-name-help manual-name-status"
                            placeholder="Digite um nome para testar"
                            className="w-full sm:flex-1 min-w-0 rounded-full font-inter transition-all duration-150 min-h-[44px] lg:min-h-0 lg:h-10 px-4 text-[15px] bg-[#1C1C1C] border border-[#D4AF37]/40 text-[#e5e2e1] placeholder:text-[#e5e2e1]/60 focus:placeholder:text-transparent hover:border-[#D4AF37] focus:outline-none focus:border-[#D4AF37] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4AF37] disabled:cursor-not-allowed disabled:opacity-50"
                          />
                          <button
                            type="submit"
                            disabled={manualLoading || isRegenerating || manualUsed >= NOME_SOCIAL_MAX_MANUAIS}
                            className="inline-flex items-center justify-center rounded-full font-inter transition-all duration-150 focus-visible:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4AF37] disabled:cursor-not-allowed disabled:opacity-50 min-h-[44px] lg:min-h-0 lg:h-10 px-4 text-[15px] font-semibold w-full sm:w-auto shrink-0 bg-[#D4AF37] text-[#111111] border border-[#D4AF37] hover:bg-[#f2ca50]"
                          >
                            {manualLoading ? 'Avaliando...' : 'Avaliar este nome'}
                          </button>
                          </div>
                        </form>
                        <div className="space-y-1">
                          <p id="manual-name-help" className="text-xs leading-relaxed text-[#e5e2e1]/70">
                            {manualUsed} de {NOME_SOCIAL_MAX_MANUAIS} testes usados
                          </p>
                          {manualNotice && (
                            <p id="manual-name-status" role="status" className="text-xs leading-relaxed text-amber-300/90">
                              {manualNotice}
                            </p>
                          )}
                        </div>
                        </div>
                      )}
                    />
                  </div>
                );
              }

              return (
                <NmBubble key={msg.id} wide={msg.wide} eyebrow={msg.eyebrow}>
                  <p className="text-chat-ink leading-relaxed">{msg.content}</p>

                  {pending && msg.type === 'guess' && (
                    <GuessButtons
                      onExact={handleGuessExact}
                      onPartial={() => handleGuessPartial(msg.id)}
                      onOther={() => handleGuessOther(msg.id)}
                      onBack={previousStepFor('palpite') ? handleGoBack : undefined}
                      disabled={loading}
                    />
                  )}

                  {pending && msg.type === 'profile_confirm' && (
                    <ChatProfileConfirmBlock
                      nome={draftNome}
                      dataNascimento={draftDate}
                      onConfirm={handleConfirmExistingProfile}
                      onEdit={handleEditExistingProfile}
                      disabled={loading}
                    />
                  )}

                  {pending && msg.type === 'questionnaire' && msg.options && msg.stepId && (
                    <>
                      {msg.stepId === 'bebe_pais' ? (
                        <BabyParentsForm
                          initialValues={inputDrafts.babyParents}
                          disabled={loading}
                          onBack={previousStepFor(msg.stepId) ? handleGoBack : undefined}
                          onSubmit={handleBabyParents}
                        />
                      ) : msg.stepId === 'bebe_dados' ? (
                        <BabyDataForm
                          initialValues={inputDrafts.babyData}
                          situacao={collectState.bebeSituacao ?? null}
                          dataTipo={collectState.bebeDataTipo ?? null}
                          sobrenomesSugeridos={sobrenomesSugeridosBebe({
                            mae: collectState.bebeMae ?? null,
                            pai: collectState.bebePai ?? null,
                          })}
                          disabled={loading}
                          onBack={previousStepFor(msg.stepId) ? handleGoBack : undefined}
                          onSubmit={handleBabyData}
                        />
                      ) : (
                      <ChatAdaptivePills
                        mode={
                          (JSON.parse(msg.hypotheticalText || '{}') as { mode?: 'single' | 'multi' })
                            .mode ?? 'single'
                        }
                        options={msg.stepId === 'preferencias_assinatura' && collectState.tipoNomeArtistico === 'diferente'
                          ? msg.options.filter(({ id }) => id !== 'manter_primeiro_nome')
                          : msg.options}
                        initialChoice={inputDrafts.choices[msg.stepId]}
                        maxSelect={
                          (JSON.parse(msg.hypotheticalText || '{}') as { maxSelect?: number })
                            .maxSelect
                        }
                        minSelect={
                          (JSON.parse(msg.hypotheticalText || '{}') as { minSelect?: number }).minSelect ??
                          1
                        }
                        allowOther={
                          (JSON.parse(msg.hypotheticalText || '{}') as { allowOther?: boolean })
                            .allowOther
                        }
                        otherMaxLength={
                          (JSON.parse(msg.hypotheticalText || '{}') as { otherMaxLength?: number })
                            .otherMaxLength ?? 60
                        }
                        caption={
                          (JSON.parse(msg.hypotheticalText || '{}') as { caption?: string }).caption
                        }
                        disabled={loading}
                        onBack={previousStepFor(msg.stepId) ? handleGoBack : undefined}
                        otherPlaceholder={msg.stepId === 'area_artistica' ? 'Qual é a sua área?' : undefined}
                        onSubmitSingle={(id, label, other) =>
                          handleQuestionnaireSingle(msg.stepId!, id, label, other)
                        }
                        onSubmitMulti={(ordered, other) =>
                          handleQuestionnaireMulti(msg.stepId!, ordered, other)
                        }
                        onToggleTrack={(option, selected) =>
                          capturePostHogEvent('chat_option_toggled', {
                            step: msg.stepId,
                            option,
                            selected,
                          })
                        }
                        onLimitReached={() =>
                          capturePostHogEvent('chat_limit_reached', { step: msg.stepId })
                        }
                      />
                      )}
                    </>
                  )}

                  {pending && msg.type === 'pills' && msg.options && msg.options.length > 0 && (
                    <ChatChoicePills
                      options={msg.options}
                      onSelect={(opt) =>
                        msg.stepId === 'onboarding_gender'
                          ? handleOnboardingGender(opt.label, opt.id)
                          : msg.stepId === 'onboarding_caminho'
                            ? handleCaminhoInicial(opt.id, opt.label)
                            : handleUserAnswer(opt.label, opt.id)
                      }
                      disabled={loading}
                    />
                  )}

                  {pending && msg.type === 'date_input' && msg.stepId === 'onboarding_data' && (
                    <ChatInlineDateReply onSubmit={handleOnboardingData} disabled={loading} />
                  )}

                  {pending && msg.type === 'text_input' && (
                    <ChatStepInteraction
                      showText
                      showPills={Boolean(msg.options?.length)}
                      options={msg.options}
                      onLiveScore={birthConfirmed ? handleLiveScore : undefined}
                      disabled={loading}
                      placeholder={
                        msg.stepId === 'onboarding_nome'
                          ? 'Ex.: Maria da Silva Souza'
                          : msg.stepId === 'sobrenomes'
                            ? 'Ex.: quero manter Malickovski e Correa...'
                            : 'Digite sua resposta...'
                      }
                      onSendText={(text) => {
                        if (msg.stepId === 'onboarding_nome') {
                          handleOnboardingNome(text);
                          return;
                        }
                        handleUserAnswer(text);
                      }}
                      onSelectPill={(opt) =>
                        msg.stepId === 'onboarding_gender'
                          ? handleOnboardingGender(opt.label, opt.id)
                          : handleUserAnswer(opt.label, opt.id)
                      }
                    />
                  )}
                </NmBubble>
              );
            })}

            {onboardingError && (
              <div className="text-brand-error text-xs p-2 rounded-lg bg-brand-error/10 border border-brand-error/20">
                {onboardingError}
              </div>
            )}

            {paymentConfirming && (
              <NmBubble>
                <div className="flex items-center gap-2 text-xs text-chat-muted py-1">
                  <span className="w-2 h-2 rounded-full bg-gold animate-ping" />
                  <span>Confirmando seu pagamento...</span>
                </div>
              </NmBubble>
            )}

            {!paymentConfirming && paymentPendingNotice && (!paidAccessActive || resumeUnresolved) && (
              <NmBubble>
                <p className="text-xs text-chat-muted py-1" role="status">{paymentPendingNotice}</p>
                {resumeUnresolved && (
                  <button
                    type="button"
                    className="text-xs text-gold underline"
                    onClick={() => setResumeAttempt((attempt) => attempt + 1)}
                  >
                    Verificar novamente
                  </button>
                )}
              </NmBubble>
            )}

            {loading && (
              <NmBubble>
                <div className="flex items-center gap-2 text-xs text-chat-muted py-1">
                  <span className="w-2 h-2 rounded-full bg-gold animate-ping" />
                  <span>Sintonizando vibrações numéricas...</span>
                </div>
              </NmBubble>
            )}

            <div ref={chatBottomRef} />
          </div>

        </main>

        <aside
          className={`hidden md:flex flex-col min-h-0 min-w-0 py-2 md:py-3 lg:py-4 w-full ${
            sidebarExpanded ? '' : 'md:max-w-[min(44vw,380px)] lg:max-w-none'
          }`}
        >
          <ChatSidebarPanelChrome
            expanded={sidebarExpanded}
            hasSelection={Boolean(activeSuggestionId)}
            onToggleExpand={() => setSidebarExpanded((v) => !v)}
          >
            {sidebarSection}
          </ChatSidebarPanelChrome>
        </aside>
      </div>

      <MobileDockActionBridge
        layout={chatDockLayout}
        summaryPanelOpen={drawerOpen}
        restartExitActive={restartExitActive}
        summaryBadge={mobileSelectionBadge}
        showReadingAction={showReadingAction}
        pdfModel={null}
        onSecondary={handleDockSecondary}
        onPrimary={handleDockPrimary}
      />

      {previousAnalysis && previousAnalysis.payload === currentPaidPayloadKey && (
        <aside aria-label="Análise anterior" className="fixed inset-x-4 top-24 z-[80] mx-auto max-h-[65dvh] max-w-md overflow-auto rounded-2xl border border-white/20 bg-[#1C1C1C] p-4 text-white shadow-lg">
          <p role="status">Você já concluiu uma análise com estes dados.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <a autoFocus className="inline-flex min-h-11 items-center text-[#D4AF37] underline" href={`/app/resultado/${previousAnalysis.id}`}
              target="_blank" rel="noopener noreferrer">
              Abrir análise anterior<span className="sr-only"> (nova aba)</span>
            </a>
            <button type="button" className="min-h-11 rounded-xl border border-white/40 px-3" onClick={({ timeStamp, clientX, clientY, detail }) => {
              if (continueNewAnalysisRef.current === previousAnalysis.payload) return;
              continueClick.current = detail ? { timeStamp, clientX, clientY } : null;
              continueNewAnalysisRef.current = previousAnalysis.payload;
              setPreviousAnalysis(null);
              previousAnalysis.proceed();
            }}>Continuar nova análise</button>
            <button type="button" className="min-h-11 underline" onClick={() => setPreviousAnalysis(null)}>Fechar aviso</button>
          </div>
        </aside>
      )}
      {pdfToastUi}
      <div className="contents" onClickCapture={(event) => {
        // O segundo toque em Continuar pode atingir o modal recém-aberto no mesmo ponto.
        const first = continueClick.current;
        continueClick.current = null;
        if (first && event.detail && event.timeStamp - first.timeStamp < 400
          && Math.hypot(event.clientX - first.clientX, event.clientY - first.clientY) < 8) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}>
        {pdfOverlayUi}
      </div>
      <ChatPdfPreparingOverlay
        phase={freePdfOverlayPhase}
        onRetry={() => {
          setFreePdfOverlayPhase('idle');
          void runFreePdf();
        }}
        onDismissError={() => setFreePdfOverlayPhase('idle')}
      />

      <MobileReadingBottomSheet
        snap={readingSnap}
        onSnapChange={setReadingSnap}
        onClose={closeSummaryPanel}
        birthPanel={basePanel}
        harmonizedPanel={activeSuggestion?.panel ?? null}
        showScoreCard={showScoreCard}
        showStarDetail={showStarDetail}
        starPanelData={starPanelData}
        isSuggestion={Boolean(activeSuggestionId)}
        onResetToBase={() => setActiveSuggestionId(null)}
        radarAxes={radarAxes}
        radarOverlayAxes={radarOverlayAxes}
        radarLabels={radarLabels}
        radarShowNumericLabels={Boolean(activeSuggestionId) && profileCollectionComplete}
        contextChips={contextChips}
        showRadar={showRadarPanel}
        readingSummary={activeReadingSummary}
        readingSummaryLoading={activeReadingLoading}
        showReadingSummary={showReadingSummaryPanel}
        babyMap={babyMapPanel}
        babySelected={babySelected}
        extraPanel={extraReadingPanel}
        headerFromCard={sheetHeaderFromCard}
        scrollToHarmonizedOnEnter={scrollHarmonizedOnEnter}
        onContentScrollMax={(pct) => {
          if (pct > readingMaxScrollRef.current) readingMaxScrollRef.current = pct;
        }}
        panelPrimary={
          paidAccessActive && pdfCtaModel.visible
            ? {
                variant: 'pdf',
                onClick: () => {
                  capturePostHogEvent('primary_cta_click', {
                    cta: 'pdf',
                    location: 'panel',
                    surface: 'app',
                  });
                  onDockWithNotice();
                },
                pdfModel: pdfCtaModel,
                pdfExiting: pdfCircleExiting,
              }
            : freePaywallActive
              ? {
                  variant: 'unlock',
                  onClick: () => {
                    capturePostHogEvent('primary_cta_click', {
                      cta: 'unlock',
                      location: 'panel',
                      surface: 'app',
                    });
                    goPaywallCheckout('panel');
                  },
                }
              : null
        }
      />

      <Modal
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        title="Reiniciar conversa?"
      >
        <div className="space-y-4">
          <p className="text-gray-400 text-sm leading-relaxed">
            Todo o progresso desta conversa será apagado. Você poderá começar de novo em seguida,
            mas as respostas e etapas já concluídas não serão recuperadas.
          </p>
          <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
            <Button
              variant="ghost"
              size="md"
              className="flex-1"
              onClick={() => setResetConfirmOpen(false)}
            >
              Cancelar
            </Button>
            <Button variant="danger" size="md" className="flex-1" onClick={handleConfirmReset}>
              Reiniciar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

const CAMINHOS_CHAT: ReadonlyArray<CaminhoChat> = ['dia_a_dia', 'artistico', 'bebe'];

/**
 * DEV-380: error boundary da ilha; erro de render mostra tela amigável e avisa o Sentry.
 * O chat inteiro é o questionário, então usa o mesmo `fluxo` do servidor (`questionario`).
 */
export function NomeSocialChat(props: NomeSocialChatProps) {
  const caminho = CAMINHOS_CHAT.find((c) => c === props.initialCaminho) ?? null;
  return (
    <FluxoErrorBoundary fluxo="questionario" caminho={caminho} ilha="NomeSocialChat">
      <NomeSocialChatInner {...props} />
    </FluxoErrorBoundary>
  );
}

export default NomeSocialChat;
