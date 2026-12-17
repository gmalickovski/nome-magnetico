export interface ChatPathOption {
  id: string;
  label: string;
}

const CAMINHO_ALIAS_MAP: Record<string, string> = {
  social: 'dia_a_dia',
  nome_social: 'dia_a_dia',
  harmonizar: 'dia_a_dia',
  dia_a_dia: 'dia_a_dia',
  artistico: 'artistico',
  nome_artistico: 'artistico',
  bebe: 'bebe',
  nome_bebe: 'bebe',
};

/**
 * Resolve o parâmetro `?caminho=` da URL para uma das opções válidas de `MOTIVO_HARMONIZACAO_OPTIONS`.
 */
export function resolveInitialChatPath<T extends ChatPathOption>(
  param: string | null | undefined,
  options: ReadonlyArray<T>,
): T | null {
  const raw = param?.trim().toLowerCase();
  if (!raw) return null;
  const normalizedId = CAMINHO_ALIAS_MAP[raw] ?? raw;
  return options.find((opt) => opt.id === normalizedId) ?? null;
}

export const CHAT_PATHS = ['dia_a_dia', 'artistico', 'bebe'] as const;
export type ChatPath = typeof CHAT_PATHS[number];
export const CHAT_PATH_LINKS: Record<ChatPath, string> = {
  dia_a_dia: '/app/analise/nome-social?caminho=dia_a_dia',
  artistico: '/app/analise/nome-artistico',
  bebe: '/app/analise/nome-bebe',
};
export const CHAT_PATH_TITLES: Record<ChatPath, string> = {
  dia_a_dia: 'Análise de Nome Social',
  artistico: 'Análise de Nome Artístico',
  bebe: 'Análise de Nome do Bebê',
};

const PATH_OPTIONS = CHAT_PATHS.map(id => ({ id, label: CHAT_PATH_TITLES[id] }));
export const normalizeChatPath = (raw: string | null | undefined): ChatPath | null =>
  resolveInitialChatPath(raw, PATH_OPTIONS)?.id ?? null;
