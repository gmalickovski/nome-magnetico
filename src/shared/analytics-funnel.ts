/** Caminhos do chat usados na medição (DEV-345). Lista fechada: nada digitado pela pessoa vira propriedade. */
export const CHAT_CAMINHOS = ['dia_a_dia', 'artistico', 'bebe'] as const;
export type ChatCaminho = (typeof CHAT_CAMINHOS)[number];

export function parseChatCaminho(value: unknown): ChatCaminho | undefined {
  return CHAT_CAMINHOS.find((c) => c === value);
}

/** Eventos do funil que recebem a propriedade `caminho`. */
const EVENTO_DE_FUNIL = /^(chat_|suggestions?_|gerar_mais|baby_|artistic_|manual_name|nm_|begin_checkout$|checkout_|purchase_complete$)/;

export function eventoLevaCaminho(event: string): boolean {
  return EVENTO_DE_FUNIL.test(event);
}
