import type { ChatMessage } from './chat-types.js';

export function isOnboardingStepId(stepId?: string): boolean {
  return Boolean(stepId?.startsWith('onboarding_'));
}

/**
 * Controla se a mensagem do assistente ainda deve exibir inputs inline (pills/campo).
 * Onboarding: só antes de birthConfirmed. Pós-certidão: passo atual sem resposta.
 */
export function isInteractionPending(
  msg: ChatMessage,
  currentStepId: string,
  answers: Record<string, string>,
  birthConfirmed: boolean
): boolean {
  if (!msg.stepId) return false;

  if (isOnboardingStepId(msg.stepId)) {
    if (birthConfirmed) return false;
    return !answers[msg.stepId];
  }

  if (!birthConfirmed) return false;

  return msg.stepId === currentStepId && !answers[msg.stepId];
}

/** Count submitted answers, not all possible paths minus this path's remaining answers. */
export function chatProgressSteps(state: {
  answers: Record<string, string>;
  remaining: number;
  onboarding: boolean;
  path: 'dia_a_dia' | 'artistico' | 'bebe' | null;
  profilePrefilled: boolean;
  genderKnown: boolean;
  resultReady: boolean;
}): { currentStep: number; totalSteps: number } {
  const completed = Object.keys(state.answers).filter((id) =>
    Boolean(state.answers[id]) && id !== 'onboarding_done'
      && !(id === 'onboarding_confirm' && state.answers.onboarding_data)
  ).length;
  if (state.resultReady) return { currentStep: completed + 1, totalSteps: completed + 1 };
  let questionsLeft = state.remaining;
  if (state.onboarding) {
    // Adaptive interviews only know their exact remaining count once the path is running.
    const estimate = state.path === 'bebe' ? 6 : state.path === 'artistico' ? 10 : 11;
    const profileLeft = state.path === 'bebe' ? 0 : state.profilePrefilled && !state.answers.onboarding_nome
      ? Number(!state.answers.onboarding_confirm)
      : Number(!state.answers.onboarding_nome) + Number(!state.answers.onboarding_data);
    questionsLeft = estimate + profileLeft + Number(state.path !== 'bebe' && !state.genderKnown);
  }
  return { currentStep: completed, totalSteps: completed + Math.max(0, questionsLeft) + 1 };
}

const EXCLUSIVE_CHOICES = new Set(['sob_nenhum', 'tanto_faz', 'nenhum_outro']);

export function toggleChatChoice(
  current: string[], id: string, maxSelect?: number,
): string[] {
  if (current.includes(id)) return current.filter((selection) => selection !== id);
  if (EXCLUSIVE_CHOICES.has(id)) return [id];
  const compatible = current.filter((selection) => !EXCLUSIVE_CHOICES.has(selection));
  if (maxSelect !== undefined && compatible.length >= maxSelect) return current;
  return [...compatible, id];
}

export function canToggleChatChoice(current: string[], id: string, maxSelect?: number): boolean {
  return toggleChatChoice(current, id, maxSelect) !== current;
}
