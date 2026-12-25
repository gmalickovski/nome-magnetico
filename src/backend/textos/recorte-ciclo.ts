import type { TextoNumerologia } from './tipos';
import { calcularDiasFavoraveis, calcularMeuCiclo } from '../numerology/meu-ciclo';

// Projeção interna de uma revisão do catálogo, sem supor novas colunas no banco.
export type RevisaoCiclo = Pick<TextoNumerologia, 'chave' | 'publico' | 'resumo' | 'texto'> & {
  modulo: 'ano' | 'mes' | 'dia' | 'dias_favoraveis';
  versao: number;
  publicado: boolean;
  aprovado: boolean;
  fonte: string;
  pagina: number;
};

export function retratoCiclo(nascimento: string, referencia: string, catalogo: readonly RevisaoCiclo[],
  parRevisado?: readonly [number, number]) {
  const ciclo = calcularMeuCiclo(nascimento, referencia);
  if (ciclo.status !== 'calculado') return { referencia, ciclo } as const;
  const dias = parRevisado ? calcularDiasFavoraveis(referencia, parRevisado).dias : undefined;

  function resolver(modulo: RevisaoCiclo['modulo'], chave: string) {
    const ativas = catalogo.filter(t => t.modulo === modulo && t.chave === chave
      && t.publico === 'geral' && t.publicado);
    const t = ativas[0];
    if (ativas.length !== 1 || !t || !t.aprovado || !t.fonte?.trim() || !t.texto?.trim()
      || !Number.isSafeInteger(t.pagina) || t.pagina < 1
      || !Number.isSafeInteger(t.versao) || t.versao < 1) return null;
    return Object.freeze({ modulo, chave, fonte: t.fonte, pagina: t.pagina,
      versao: t.versao, resumo: t.resumo, texto: t.texto });
  }

  return { referencia, ciclo, dias, textos: {
    ano: resolver('ano', String(ciclo.anoPessoal)),
    mes: resolver('mes', String(ciclo.mesPessoal)),
    dia: resolver('dia', String(ciclo.diaPessoal)),
    // A orientação geral não depende do valor do Dia Pessoal.
    diasFavoraveis: dias ? resolver('dias_favoraveis', 'geral') : null,
  } } as const;
}
