/** DEV-362 · Formato de `blocos` por categoria e público. Combinação sem entrada aqui não é aceita. */
import { z } from 'zod';
import type { CategoriaTexto, PublicoTexto } from './tipos';

const t = z.string().min(1);
const lista = z.array(t).min(1);
const objeto = <S extends z.ZodRawShape>(s: S) => z.object(s).strict();
const vazio = objeto({});

type PorPublico = Partial<Record<PublicoTexto, z.ZodTypeAny>>;

export const SCHEMAS_BLOCOS: Record<CategoriaTexto, PorPublico> = {
  numero: {
    geral: objeto({ vibracao: t, palavrasChave: t, rotuloEstrela: t }),
    bebe: objeto({ qualidade: t, fala: t, tempero: t, gesto: t, infancia: t, familia: t }),
    artistico: objeto({ qualidade: t }),
  },
  destino: { geral: vazio, bebe: vazio, artistico: vazio },
  expressao: {
    geral: vazio,
    bebe: objeto({ comoExpressa: t, dicaExpressao: t, comoAprende: t, dicaAprende: t }),
    artistico: vazio,
  },
  motivacao: {
    geral: vazio,
    bebe: objeto({ movePorDentro: t, dicaMove: t, comoAcolher: t, dicaAcolher: t }),
    artistico: vazio,
  },
  impressao: { geral: vazio, bebe: objeto({ dica: t }), artistico: vazio },
  missao: { geral: vazio, bebe: objeto({ talentos: t, dicaTalentos: t }), artistico: vazio },
  arquetipo: {
    geral: objeto({
      sombra: t, expressaoPositiva: lista, expressaoSombra: lista, figurasMiticas: lista,
      marcasReferencia: lista, posicionamento: t,
    }),
    bebe: objeto({ comoApoiar: t, imagem: t, floresce: lista, carinho: lista, brincar: t }),
    artistico: objeto({ presenca: t, publico: t, cuidado: t }),
  },
  arcano: {
    // vibracaoCiclo: painel do triângulo, só nos arcanos 1 a 22.
    geral: objeto({ palavraChave: t, desafio: t, vibracaoCiclo: t.optional() }),
    bebe: objeto({ observar: t, comoAcolher: t, artigo: t, dom: t, base: t }),
    artistico: vazio,
  },
  bloqueio: { geral: vazio, bebe: vazio },
  licao_carmica: { geral: objeto({ comoTrabalhar: t }), bebe: objeto({ qualidade: t }) },
  tendencia_oculta: { geral: objeto({ comoEquilibrar: t }) },
  debito_carmico: { geral: vazio },
  triangulo: { geral: objeto({ empresa: t }), bebe: vazio, artistico: vazio },
  fases_crescimento: { bebe: objeto({ bebe: t, infancia: t, adolescencia: t }) },
  cores: {
    geral: objeto({ cores: z.array(objeto({ nome: t, hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable() })).min(1) }),
  },
};

/** Devolve `null` quando o formato está certo, ou a descrição do erro. */
export function validarBlocos(categoria: CategoriaTexto, publico: PublicoTexto, blocos: unknown): string | null {
  const schema = SCHEMAS_BLOCOS[categoria][publico];
  if (!schema) return `não há formato definido para ${categoria}/${publico}`;
  const r = schema.safeParse(blocos);
  return r.success ? null : r.error.issues.map((i) => `${i.path.join('.') || '(raiz)'}: ${i.message}`).join('; ');
}
