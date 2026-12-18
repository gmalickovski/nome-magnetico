/** Rótulos de duas leituras independentes. Não entram na nota nem redesenham a escala do motor. */
export function rotuloAfinidadeArtistica(peso: number): string {
  if (peso >= 1) return 'Maior afinidade';
  if (peso >= 0.8) return 'Alta afinidade';
  if (peso >= 0.5) return 'Boa afinidade';
  return 'Afinidade neutra';
}

export function rotuloRelacaoComDestino(sintonia: 'favoravel' | 'neutro' | 'desfavoravel'): string {
  if (sintonia === 'favoravel') return 'Em harmonia com o seu Destino';
  if (sintonia === 'neutro') return 'Relação neutra com o seu Destino';
  return 'Tensão Vibracional com o seu Destino';
}
