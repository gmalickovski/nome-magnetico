// DEV-517: somente por seleção explícita. O SDK 4 ainda não tipa o esforço "none".
export const OPENAI_CANDIDATE = 'gpt-6-luna';

export function chatParameters(model: string, maxTokens: number, temperature: number): Record<string, unknown> {
  return model === OPENAI_CANDIDATE
    ? { max_completion_tokens: maxTokens, reasoning_effort: 'none' }
    : { max_tokens: maxTokens, temperature };
}
