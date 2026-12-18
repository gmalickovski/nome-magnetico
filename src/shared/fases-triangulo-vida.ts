/** Exibição das fases já calculadas pelo Triângulo da Vida: não interfere na nota. */
export function montarFasesDoTrianguloVida(pares: readonly number[], indiceAtual: number) {
  const duracao = pares.length ? 90 / pares.length : 0;
  return pares.map((numero, indice) => ({
    numero,
    indice,
    idadeInicio: Math.round(indice * duracao),
    idadeFim: Math.round((indice + 1) * duracao),
    atual: indice === indiceAtual,
    noCrescimento: indice * duracao < 21,
  }));
}

export function selecionarFasesDaCarreira(fases: ReturnType<typeof montarFasesDoTrianguloVida>, indiceAtual: number) {
  return fases.filter(({ indice }) => indice >= indiceAtual && indice < indiceAtual + 3);
}
