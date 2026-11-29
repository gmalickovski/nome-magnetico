/**
 * Cores que combinam com o nome (DEV-359), pelo número de Expressão.
 *
 * Regra de produto: um método só, sem texto interno na tela do cliente. A lógica do cálculo fica na
 * página /como-funciona-o-score; fontes e motivo da escolha em `docs/architecture/dev-359-fontes-do-curso.md`.
 * É leitura simbólica: o texto não promete calma, saúde nem qualquer efeito.
 */

export interface CorNome {
  nome: string;
  /** Amostra visual aproximada; `null` para o grupo "cores claras". */
  hex: string | null;
}

const c = (nome: string, hex: string | null): CorNome => ({ nome, hex });

const AMARELO = c('Amarelo', '#F2D34E');
const LARANJA = c('Laranja', '#EE9440');
const CASTANHO = c('Castanho', '#7A5238');
const DOURADO = c('Dourado', '#C9A23A');
const VERDE = c('Verde', '#5FA874');
const CREME = c('Creme', '#F4EAD2');
const BRANCO = c('Branco', '#FFFFFF');
const CINZA = c('Cinza', '#9AA0A6');
const PRATEADO = c('Prateado', '#BFC5CC');
const PRETO = c('Preto', '#222222');
const VIOLETA = c('Violeta', '#8B5FBF');
const PURPURA = c('Púrpura', '#6E3A8C');
const VINHO = c('Vinho', '#7B2436');
const VERMELHO = c('Vermelho', '#C8323C');
const CORAL = c('Coral', '#EE7C6B');
const ROSA = c('Rosa', '#F0A7BC');
const AZUL = c('Azul', '#4A7FC1');
const AZUL_CLARO = c('Azul-claro', '#A9CDEB');
const OURO = c('Ouro', '#C9A23A');
const CORES_CLARAS = c('Cores claras', null);

/** Tabela por número de Expressão (mantém 11 e 22). */
export const CORES_POR_EXPRESSAO: Record<number, CorNome[]> = {
  1: [AMARELO, LARANJA, CASTANHO, DOURADO, VERDE, CREME, BRANCO],
  2: [VERDE, CREME, BRANCO, CINZA],
  3: [VIOLETA, VINHO, PURPURA, VERMELHO],
  4: [AZUL, CINZA, PURPURA, OURO],
  5: [CORES_CLARAS, CINZA, PRATEADO],
  6: [ROSA, AZUL, VERDE],
  7: [VERDE, AMARELO, BRANCO, CINZA, AZUL_CLARO],
  8: [PURPURA, CINZA, AZUL, PRETO, CASTANHO],
  9: [VERMELHO, ROSA, CORAL, VINHO],
  11: [BRANCO, VIOLETA, CORES_CLARAS],
  22: [VIOLETA, BRANCO, CORES_CLARAS],
};

export function coresDoNome(expressao: number): CorNome[] {
  return CORES_POR_EXPRESSAO[expressao] ?? CORES_POR_EXPRESSAO[((expressao - 1) % 9) + 1] ?? [];
}
