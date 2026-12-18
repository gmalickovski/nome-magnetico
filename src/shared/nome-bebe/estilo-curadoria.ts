export type AderenciaEstiloBebe = 'total' | 'parcial' | 'fora';

export function ressalvaEstiloBebe(valor: unknown): string | undefined {
  if (valor === 'fora') return 'Fora do estilo escolhido, mas combina com o mapa do bebê.';
  if (valor === 'parcial') return 'Combina com parte dos estilos escolhidos.';
  return undefined;
}
