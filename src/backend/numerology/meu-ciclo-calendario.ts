import { calcularDiasFavoraveis, calcularMeuCiclo } from './meu-ciclo';

export type FontePrivadaDiasFavoraveis = {
  versao: string;
  consultarPar: (mes: number, dia: number) => Promise<readonly [number, number] | null>;
};

export async function lerCalendarioFavoravel(
  nascimentoIso: string,
  referenciaIso: string,
  fonte: FontePrivadaDiasFavoraveis,
) {
  // Confere as datas sem usar o estado do Ano Pessoal: são regras distintas.
  calcularMeuCiclo(nascimentoIso, referenciaIso);
  const mes = Number(nascimentoIso.slice(5, 7));
  const dia = Number(nascimentoIso.slice(8, 10));
  let par: readonly [number, number] | null;
  try {
    par = await fonte.consultarPar(mes, dia);
  } catch {
    return { status: 'catalogo_pendente' } as const;
  }
  if (!par || par.length !== 2 || !par.every(n => Number.isInteger(n) && n >= 1 && n <= 9)) {
    return { status: 'catalogo_pendente' } as const;
  }
  return {
    status: 'disponivel',
    ...calcularDiasFavoraveis(referenciaIso, par),
    versaoCatalogo: fonte.versao,
  } as const;
}
