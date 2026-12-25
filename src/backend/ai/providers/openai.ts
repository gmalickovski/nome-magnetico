import { chatParameters, OPENAI_CANDIDATE } from '../../../shared/openai-chat';
import OpenAI from 'openai';
import { opcoesFetchDoAmbiente } from '../../env/proxy-fetch';
import type { AITask } from '../config/models';
import { getModel } from '../config/models';
import { getTaskConfig } from '../config/temperatures';
import type { AIResponse } from './groq';

let openaiClient: OpenAI | null = null;

function getOpenAIClient(): OpenAI {
  if (!openaiClient) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error('OPENAI_API_KEY não configurado');
    openaiClient = new OpenAI({ apiKey, ...opcoesFetchDoAmbiente() });
  }
  return openaiClient;
}

export async function callOpenAI(
  systemPrompt: string,
  userPrompt: string,
  task: AITask,
  model = getModel('openai', task)
): Promise<AIResponse> {
  const client = getOpenAIClient();
  const config = getTaskConfig(task);

  const completion = await client.chat.completions.create({
    model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    ...chatParameters(model, config.maxTokens, config.temperature),
  }, model === OPENAI_CANDIDATE ? { timeout: 60_000, maxRetries: 0 } : {});

  const choice = completion.choices[0];
  if (!choice?.message?.content) {
    throw new Error('OpenAI retornou resposta vazia');
  }

  return {
    model: completion.model || model,
    content: choice.message.content,
    tokensInput: completion.usage?.prompt_tokens ?? 0,
    tokensOutput: completion.usage?.completion_tokens ?? 0,
  };
}

export async function* streamOpenAI(
  systemPrompt: string,
  userPrompt: string,
  task: AITask,
  model = getModel('openai', task),
  onUsage?: (usage: Omit<AIResponse, 'content'>) => void
): AsyncGenerator<string, void, unknown> {
  const client = getOpenAIClient();
  const config = getTaskConfig(task);

  const stream = await client.chat.completions.create({
    model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    ...chatParameters(model, config.maxTokens, config.temperature),
    stream: true,
    ...(model === OPENAI_CANDIDATE ? { stream_options: { include_usage: true } } : {}),
  }, model === OPENAI_CANDIDATE ? { timeout: 60_000, maxRetries: 0 } : {});

  for await (const chunk of stream) {
    if (chunk.usage) onUsage?.({
      model: chunk.model || model,
      tokensInput: chunk.usage.prompt_tokens,
      tokensOutput: chunk.usage.completion_tokens,
    });
    const delta = chunk.choices[0]?.delta?.content;
    if (delta) yield delta;
  }
}
