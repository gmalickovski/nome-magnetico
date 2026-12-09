/** Nos PDFs sem gênero, adapta as referências genéricas sem alterar o catálogo. */
export function textoArcanoNoPdf(texto: string): string {
  return texto
    .replaceAll('O arcado do Carro', 'O arcano do Carro')
    .replaceAll('adverte ao homem que ele é o que está em seu coração; nele reside e se revela', 'adverte a pessoa de que ela é o que está em seu coração; nela reside e se revela')
    .replaceAll('do homem enraizado', 'da pessoa enraizada')
    .replaceAll('o homem se orienta na vida enquanto está encarnado', 'a pessoa se orienta na vida enquanto está encarnada')
    .replaceAll('homem egoísta', 'pessoa egoísta')
    .replace(/\bO homem\b/gu, 'A pessoa')
    .replace(/\bo homem\b/gu, 'a pessoa')
    .replace(/\bdo homem\b/gu, 'da pessoa')
    .replace(/\bao homem\b/gu, 'à pessoa')
    .replace(/\bpelo homem\b/gu, 'pela pessoa');
}
