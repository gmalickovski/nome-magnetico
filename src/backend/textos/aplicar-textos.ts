/**
 * DEV-362 · Aplica os textos publicados do banco sobre os mapas de texto do servidor.
 *
 * PDFs, páginas e funções auxiliares leem os mesmos objetos; por isso a troca acontece num ponto
 * só. Os textos são os mesmos para todas as pessoas, e a troca é síncrona (sem `await` no meio).
 * Cada aplicação parte da cópia original do código, que é a reserva: despublicar uma linha ou
 * deixar um campo vazio volta ao texto do código.
 *
 * Os cálculos usam as chaves desses mapas (ex.: quais sequências são bloqueios). O banco só troca
 * textos de chaves que já existem; nunca cria chaves. No navegador, só por
 * `shared/interactive-engine/textos-painel.ts`.
 */
import * as I from '../numerology/interpretations';
import { ARCANOS } from '../numerology/arcanos';
import { ARQUETIPOS } from '../numerology/archetypes';
import { BLOQUEIOS_MAP } from '../numerology/triangle';
import { DEBITOS_CARMICOS_MAP, LICOES_CARMICAS, TENDENCIAS_OCULTAS } from '../numerology/karmic';
import * as P from '../numerology/products/nome-bebe-chat/textos-pais';
import * as B from '../numerology/products/nome-bebe-chat/temperamento-pais';
import {
  ARQUETIPO_NO_PALCO,
  QUALIDADE_ARTISTICA_POR_EXPRESSAO,
  TEXTOS_NO_PALCO,
  type CategoriaNoPalco,
} from '../numerology/products/nome-artistico/afinidade-area';
import { CORES_POR_EXPRESSAO } from '../../shared/nome-bebe/cores-nome';
import { LEITURA } from '../../shared/textos/leitura-telas';
import { montarCatalogoCodigo } from './catalogo-codigo';
import { validarBlocos } from './blocos-schema';
import { idTexto, type LinhaPainel, type TextoNumerologia } from './tipos';

type Mapa = Record<string, any>;

/** Todos os mapas que a aplicação pode alterar. */
const MAPAS: Mapa[] = [
  I.NUMERO_NOMES, I.NUMERO_VIBRACAO, I.NUMERO_PALAVRAS_CHAVE,
  I.DESTINO_TITULO, I.DESTINO_DESC, I.EXPRESSAO_TITULO, I.EXPRESSAO_DESC,
  I.MOTIVACAO_DESC, I.IMPRESSAO_DESC, I.MISSAO_DESC,
  ARCANOS, ARQUETIPOS, BLOQUEIOS_MAP, LICOES_CARMICAS, TENDENCIAS_OCULTAS, DEBITOS_CARMICOS_MAP,
  P.DESTINO_BEBE, P.EXPRESSAO_BEBE, P.MOTIVACAO_BEBE, P.MISSAO_BEBE, P.FASES_BEBE, P.QUALIDADE_LICAO_BEBE,
  B.QUALIDADE_NUMERO_BEBE, B.SIGNIFICADO_NUMERO_BEBE, B.NUMERO_NA_INFANCIA, B.IMPRESSAO_BEBE,
  B.ARQUETIPO_BEBE, B.EXTRA_ARQUETIPO_BEBE, B.ARCANO_BEBE,
  QUALIDADE_ARTISTICA_POR_EXPRESSAO, ARQUETIPO_NO_PALCO, CORES_POR_EXPRESSAO,
  ...Object.values(TEXTOS_NO_PALCO),
  LEITURA.rotuloEstrela, ...Object.values(LEITURA.significadoEstrela), LEITURA.arcanoCiclo,
  LEITURA.trianguloTela, LEITURA.trianguloEmpresa, LEITURA.trianguloPdf, LEITURA.trianguloBebe,
  LEITURA.trianguloArtistico,
];

const ORIGINAIS: Mapa[] = MAPAS.map((m) => structuredClone(m));
const RESERVA = new Map(montarCatalogoCodigo().map((t) => [idTexto(t), t]));

export function restaurarTextosDoCodigo(): void {
  MAPAS.forEach((mapa, i) => {
    for (const k of Object.keys(mapa)) delete mapa[k];
    Object.assign(mapa, structuredClone(ORIGINAIS[i]));
  });
}

const MAPA_NUMERO_GERAL: Record<string, { titulo?: Mapa; texto: Mapa }> = {
  destino: { titulo: I.DESTINO_TITULO, texto: I.DESTINO_DESC },
  expressao: { titulo: I.EXPRESSAO_TITULO, texto: I.EXPRESSAO_DESC },
  motivacao: { texto: I.MOTIVACAO_DESC },
  impressao: { texto: I.IMPRESSAO_DESC },
  missao: { texto: I.MISSAO_DESC },
};

function escrever(t: TextoNumerologia): void {
  const k = t.chave;
  const blocos = structuredClone(t.blocos) as Mapa;
  const em = (mapa: Mapa, valor: unknown) => {
    mapa[k] = valor;
  };
  switch (`${t.categoria}/${t.publico}`) {
    case 'numero/geral':
      em(I.NUMERO_NOMES, t.titulo);
      em(I.NUMERO_VIBRACAO, blocos.vibracao);
      em(I.NUMERO_PALAVRAS_CHAVE, blocos.palavrasChave);
      em(LEITURA.rotuloEstrela, blocos.rotuloEstrela);
      return;
    case 'numero/bebe': {
      const { qualidade, fala, tempero, gesto, infancia, familia } = blocos;
      em(B.QUALIDADE_NUMERO_BEBE, qualidade);
      em(B.SIGNIFICADO_NUMERO_BEBE, { fala, tempero, gesto });
      em(B.NUMERO_NA_INFANCIA, { infancia, familia });
      return;
    }
    case 'numero/artistico':
      return em(QUALIDADE_ARTISTICA_POR_EXPRESSAO, blocos.qualidade);
    case 'destino/geral':
    case 'expressao/geral':
    case 'motivacao/geral':
    case 'impressao/geral':
    case 'missao/geral': {
      const alvo = MAPA_NUMERO_GERAL[t.categoria]!;
      if (alvo.titulo) em(alvo.titulo, t.titulo);
      em(LEITURA.significadoEstrela[t.categoria as keyof typeof LEITURA.significadoEstrela], t.resumo);
      return em(alvo.texto, t.texto);
    }
    case 'destino/bebe':
      return em(P.DESTINO_BEBE, { titulo: t.titulo, resumo: t.resumo });
    case 'expressao/bebe':
      return em(P.EXPRESSAO_BEBE, blocos);
    case 'motivacao/bebe':
      return em(P.MOTIVACAO_BEBE, blocos);
    case 'missao/bebe':
      return em(P.MISSAO_BEBE, blocos);
    case 'impressao/bebe':
      return em(B.IMPRESSAO_BEBE, { texto: t.texto, dica: blocos.dica });
    case 'arquetipo/geral':
      return em(ARQUETIPOS, {
        ...(ARQUETIPOS as Mapa)[k],
        ...blocos,
        nome: t.titulo,
        essencia: t.resumo,
        descricao: t.texto,
      });
    case 'arquetipo/bebe': {
      const { comoApoiar, ...extra } = blocos;
      em(B.ARQUETIPO_BEBE, { nome: t.titulo, temperamento: t.texto, comoApoiar });
      return em(B.EXTRA_ARQUETIPO_BEBE, extra);
    }
    case 'arquetipo/artistico':
      return em(ARQUETIPO_NO_PALCO, blocos);
    case 'arcano/geral': {
      const { vibracaoCiclo, ...arcano } = blocos;
      if (vibracaoCiclo) em(LEITURA.arcanoCiclo, vibracaoCiclo);
      return em(ARCANOS, { numero: Number(k), nome: t.titulo, descricao: t.texto, ...arcano });
    }
    case 'arcano/bebe':
      return em(B.ARCANO_BEBE, { tema: t.titulo, ladoEmocional: t.texto, ...blocos });
    case 'bloqueio/geral':
      return em(BLOQUEIOS_MAP, { titulo: t.titulo, descricao: t.texto });
    case 'licao_carmica/geral':
      return em(LICOES_CARMICAS, { titulo: t.titulo, descricao: t.texto, ...blocos });
    case 'licao_carmica/bebe':
      return em(P.QUALIDADE_LICAO_BEBE, blocos.qualidade);
    case 'tendencia_oculta/geral':
      return em(TENDENCIAS_OCULTAS, { titulo: t.titulo, descricao: t.texto, ...blocos });
    case 'debito_carmico/geral':
      return em(DEBITOS_CARMICOS_MAP, { titulo: t.titulo, descricao: t.texto });
    case 'fases_crescimento/bebe':
      return em(P.FASES_BEBE, blocos);
    case 'triangulo/geral':
      em(LEITURA.trianguloTela, t.resumo);
      em(LEITURA.trianguloEmpresa, blocos.empresa);
      // O Triângulo da Vida não tem anexo no PDF.
      if (t.texto) em(LEITURA.trianguloPdf, t.texto);
      return;
    case 'triangulo/bebe':
      return em(LEITURA.trianguloBebe, t.texto);
    case 'triangulo/artistico':
      return em(LEITURA.trianguloArtistico, t.texto);
    case 'cores/geral':
      return em(CORES_POR_EXPRESSAO, blocos.cores);
  }
}

const CATEGORIAS_NO_PALCO = new Set<string>(Object.keys(TEXTOS_NO_PALCO));

export interface ResultadoAplicacao {
  aplicados: number;
  /** Linhas ignoradas, com o motivo. Nesses casos vale o texto do código. */
  ignorados: string[];
}

export function aplicarTextos(linhas: LinhaPainel[]): ResultadoAplicacao {
  restaurarTextosDoCodigo();
  const ignorados: string[] = [];
  let aplicados = 0;
  for (const linha of linhas) {
    const id = idTexto(linha);
    // Textos só do nome artístico para os cinco números e arcanos: não têm reserva no código.
    if (linha.publico === 'artistico' && CATEGORIAS_NO_PALCO.has(linha.categoria)) {
      if (!linha.texto || !/^\d+$/.test(linha.chave)) {
        ignorados.push(`${id}: texto vazio ou chave inválida`);
        continue;
      }
      TEXTOS_NO_PALCO[linha.categoria as CategoriaNoPalco][Number(linha.chave)] = {
        titulo: linha.titulo,
        texto: linha.texto,
      };
      aplicados += 1;
      continue;
    }
    const reserva = RESERVA.get(id);
    if (!reserva) {
      ignorados.push(`${id}: sem uso no produto`);
      continue;
    }
    // Linha parcial (sem acesso ativo): o que não veio continua com o texto do código.
    const blocos = linha.parcial ? reserva.blocos : linha.blocos;
    const erro = validarBlocos(linha.categoria, linha.publico, blocos);
    if (erro) {
      ignorados.push(`${id}: ${erro}`);
      continue;
    }
    escrever({
      categoria: linha.categoria,
      chave: linha.chave,
      publico: linha.publico,
      blocos,
      titulo: linha.titulo || reserva.titulo,
      resumo: linha.resumo || reserva.resumo,
      texto: linha.texto || reserva.texto,
    });
    aplicados += 1;
  }
  return { aplicados, ignorados };
}

const COPIAS: Record<string, { mapa: Mapa; id: 'codigo' | 'numero' }> = {
  bloqueios: { mapa: BLOQUEIOS_MAP, id: 'codigo' },
  licoes_carmicas: { mapa: LICOES_CARMICAS, id: 'numero' },
  licoesCarmicas: { mapa: LICOES_CARMICAS, id: 'numero' },
  tendencias_ocultas: { mapa: TENDENCIAS_OCULTAS, id: 'numero' },
  tendenciasOcultas: { mapa: TENDENCIAS_OCULTAS, id: 'numero' },
  debitos_carmicos: { mapa: DEBITOS_CARMICOS_MAP, id: 'numero' },
  debitosCarmicos: { mapa: DEBITOS_CARMICOS_MAP, id: 'numero' },
};

const CAMPOS_DE_TEXTO = ['titulo', 'descricao', 'comoTrabalhar', 'comoEquilibrar'] as const;

function ehObjeto(v: unknown): v is Mapa {
  return !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
}

function atualizarItem(item: unknown, { mapa, id }: { mapa: Mapa; id: 'codigo' | 'numero' }): unknown {
  if (!ehObjeto(item)) return item;
  const atual = mapa[String(item[id])];
  if (!atual) return item;
  const novo = { ...item };
  for (const campo of CAMPOS_DE_TEXTO) {
    if (typeof novo[campo] === 'string' && atual[campo]) novo[campo] = atual[campo];
  }
  return novo;
}

/**
 * As análises salvas guardam cópias de título e descrição. Devolve uma cópia da análise com o texto
 * publicado atual, buscado pelo código ou número. Não grava nada: a análise no banco não muda.
 */
export function comTextosAtuais<T>(valor: T): T {
  if (Array.isArray(valor)) return valor.map((v) => comTextosAtuais(v)) as T;
  if (!ehObjeto(valor)) return valor;
  return Object.fromEntries(
    Object.entries(valor).map(([chave, v]) => {
      const copia = Object.hasOwn(COPIAS, chave) ? COPIAS[chave] : undefined;
      return [chave, copia && Array.isArray(v) ? v.map((item) => atualizarItem(item, copia)) : comTextosAtuais(v)];
    }),
  ) as T;
}
