/** DEV-362 · Banco de textos da numerologia: tipos compartilhados do servidor. */

export const CATEGORIAS_TEXTO = [
  'numero', 'destino', 'expressao', 'motivacao', 'impressao', 'missao', 'arquetipo', 'arcano', 'bloqueio',
  'licao_carmica', 'tendencia_oculta', 'debito_carmico', 'fases_crescimento', 'cores', 'triangulo',
] as const;
export type CategoriaTexto = (typeof CATEGORIAS_TEXTO)[number];

export const PUBLICOS_TEXTO = ['geral', 'bebe', 'artistico'] as const;
export type PublicoTexto = (typeof PUBLICOS_TEXTO)[number];

/** Parte editorial de uma linha de `public.textos_numerologia`. */
export interface TextoNumerologia {
  categoria: CategoriaTexto;
  chave: string;
  publico: PublicoTexto;
  titulo: string;
  resumo: string;
  texto: string;
  blocos: Record<string, unknown>;
}

/** Painéis montados no navegador. `geral`: estrela e painel dos triângulos. */
export const PUBLICOS_PAINEL = ['geral', 'bebe', 'artistico'] as const;
export type PublicoPainel = (typeof PUBLICOS_PAINEL)[number];

/** Linha enviada ao navegador. `parcial`: sem acesso ativo, só título e resumo. */
export type LinhaPainel = TextoNumerologia & { parcial?: boolean };

export function idTexto(t: Pick<TextoNumerologia, 'categoria' | 'chave' | 'publico'>): string {
  return `${t.categoria}/${t.chave}/${t.publico}`;
}
