/** DEV-362 · O que cada painel do chat recebe de `GET /api/textos`. */
import type { CategoriaTexto, LinhaPainel, PublicoPainel, TextoNumerologia } from './tipos';

/** Categorias gerais que cada painel usa, além das linhas do próprio público. */
const CATEGORIAS: Record<PublicoPainel, { proprias: CategoriaTexto[] | 'todas'; gerais: CategoriaTexto[] }> = {
  geral: {
    proprias: ['numero', 'destino', 'expressao', 'motivacao', 'missao', 'impressao', 'arcano', 'triangulo'],
    gerais: [],
  },
  bebe: { proprias: 'todas', gerais: ['numero', 'arcano', 'cores'] },
  artistico: { proprias: ['numero', 'arquetipo'], gerais: ['numero', 'arcano', 'arquetipo'] },
};

/**
 * Monta o pacote só com os campos editoriais. Sem acesso ativo, vão apenas título e resumo
 * (`parcial`); o restante fica com o texto que o navegador já tem.
 */
export function montarPacotePainel(
  linhas: TextoNumerologia[],
  publico: PublicoPainel,
  acessoCompleto: boolean,
): LinhaPainel[] {
  const { proprias, gerais } = CATEGORIAS[publico];
  return linhas
    .filter((t) =>
      t.publico === publico
        ? proprias === 'todas' || proprias.includes(t.categoria)
        : t.publico === 'geral' && gerais.includes(t.categoria),
    )
    .flatMap((t): LinhaPainel[] => {
      const { categoria, chave, publico: p, titulo, resumo, texto, blocos } = t;
      if (acessoCompleto) return [{ categoria, chave, publico: p, titulo, resumo, texto, blocos }];
      if (!titulo && !resumo) return [];
      return [{ categoria, chave, publico: p, titulo, resumo, texto: '', blocos: {}, parcial: true }];
    });
}
