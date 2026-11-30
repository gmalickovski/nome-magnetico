/**
 * DEV-362 · Os textos que hoje estão no código, no formato do banco.
 * É a fonte da carga inicial (sem mudar nenhuma palavra) e, a partir da fase 2, a reserva usada
 * quando o banco não responde.
 */
import * as I from '../numerology/interpretations';
import { ARCANOS } from '../numerology/arcanos';
import { ARQUETIPOS } from '../numerology/archetypes';
import { BLOQUEIOS_MAP } from '../numerology/triangle';
import { DEBITOS_CARMICOS_MAP, LICOES_CARMICAS, TENDENCIAS_OCULTAS } from '../numerology/karmic';
import * as P from '../numerology/products/nome-bebe-chat/textos-pais';
import * as B from '../numerology/products/nome-bebe-chat/temperamento-pais';
import { ARQUETIPO_NO_PALCO, QUALIDADE_ARTISTICA_POR_EXPRESSAO } from '../numerology/products/nome-artistico/afinidade-area';
import { CORES_POR_EXPRESSAO } from '../../shared/nome-bebe/cores-nome';
import { LEITURA } from '../../shared/textos/leitura-telas';
import type { CategoriaTexto, PublicoTexto, TextoNumerologia } from './tipos';

type Conteudo = Partial<Pick<TextoNumerologia, 'titulo' | 'resumo' | 'texto' | 'blocos'>>;

function linhas<V>(
  categoria: CategoriaTexto,
  publico: PublicoTexto,
  mapa: Record<string | number, V>,
  conteudo: (valor: V, chave: number) => Conteudo,
): TextoNumerologia[] {
  return Object.entries(mapa as Record<string, V>).map(([chave, valor]) => ({
    categoria,
    chave,
    publico,
    titulo: '',
    resumo: '',
    texto: '',
    blocos: {},
    ...conteudo(valor, Number(chave)),
  }));
}

export function montarCatalogoCodigo(): TextoNumerologia[] {
  const estrela = LEITURA.significadoEstrela;
  return [
    ...linhas('numero', 'geral', I.NUMERO_NOMES, (titulo, n) => ({
      titulo,
      blocos: {
        vibracao: I.NUMERO_VIBRACAO[n],
        palavrasChave: I.NUMERO_PALAVRAS_CHAVE[n],
        rotuloEstrela: LEITURA.rotuloEstrela[n],
      },
    })),
    ...linhas('numero', 'bebe', B.QUALIDADE_NUMERO_BEBE, (qualidade, n) => ({
      blocos: { qualidade, ...B.SIGNIFICADO_NUMERO_BEBE[n], ...B.NUMERO_NA_INFANCIA[n] },
    })),
    ...linhas('numero', 'artistico', QUALIDADE_ARTISTICA_POR_EXPRESSAO, (qualidade) => ({ blocos: { qualidade } })),

    // Nos cinco números gerais, o resumo é o significado mostrado na estrela.
    ...linhas('destino', 'geral', I.DESTINO_DESC, (texto, n) => ({ titulo: I.DESTINO_TITULO[n], resumo: estrela.destino[n], texto })),
    ...linhas('destino', 'bebe', P.DESTINO_BEBE, (v) => ({ titulo: v.titulo, resumo: v.resumo })),
    ...linhas('expressao', 'geral', I.EXPRESSAO_DESC, (texto, n) => ({ titulo: I.EXPRESSAO_TITULO[n], resumo: estrela.expressao[n], texto })),
    ...linhas('expressao', 'bebe', P.EXPRESSAO_BEBE, (v) => ({ blocos: { ...v } })),
    ...linhas('motivacao', 'geral', I.MOTIVACAO_DESC, (texto, n) => ({ resumo: estrela.motivacao[n], texto })),
    ...linhas('motivacao', 'bebe', P.MOTIVACAO_BEBE, (v) => ({ blocos: { ...v } })),
    ...linhas('impressao', 'geral', I.IMPRESSAO_DESC, (texto, n) => ({ resumo: estrela.impressao[n], texto })),
    ...linhas('impressao', 'bebe', B.IMPRESSAO_BEBE, (v) => ({ texto: v.texto, blocos: { dica: v.dica } })),
    ...linhas('missao', 'geral', I.MISSAO_DESC, (texto, n) => ({ resumo: estrela.missao[n], texto })),
    ...linhas('missao', 'bebe', P.MISSAO_BEBE, (v) => ({ blocos: { ...v } })),

    ...linhas('arquetipo', 'geral', ARQUETIPOS, (a) => ({
      titulo: a.nome,
      resumo: a.essencia,
      texto: a.descricao,
      blocos: {
        sombra: a.sombra,
        expressaoPositiva: a.expressaoPositiva,
        expressaoSombra: a.expressaoSombra,
        figurasMiticas: a.figurasMiticas,
        marcasReferencia: a.marcasReferencia,
        posicionamento: a.posicionamento,
      },
    })),
    ...linhas('arquetipo', 'bebe', B.ARQUETIPO_BEBE, (_v, n) => {
      const { nome, temperamento, ...blocos } = B.arquetipoBebe(n);
      return { titulo: nome, texto: temperamento, blocos };
    }),
    ...linhas('arquetipo', 'artistico', ARQUETIPO_NO_PALCO, (v) => ({ blocos: { ...v } })),

    ...linhas('arcano', 'geral', ARCANOS, (a, n) => {
      const vibracaoCiclo = LEITURA.arcanoCiclo[n];
      return {
        titulo: a.nome,
        texto: a.descricao,
        blocos: { palavraChave: a.palavraChave, desafio: a.desafio, ...(vibracaoCiclo ? { vibracaoCiclo } : {}) },
      };
    }),
    ...linhas('arcano', 'bebe', B.ARCANO_BEBE, ({ tema, ladoEmocional, ...blocos }) => ({
      titulo: tema,
      texto: ladoEmocional,
      blocos,
    })),

    ...linhas('bloqueio', 'geral', BLOQUEIOS_MAP, (v) => ({ titulo: v.titulo, texto: v.descricao })),
    ...linhas('licao_carmica', 'geral', LICOES_CARMICAS, (v) => ({
      titulo: v.titulo,
      texto: v.descricao,
      blocos: { comoTrabalhar: v.comoTrabalhar },
    })),
    ...linhas('licao_carmica', 'bebe', P.QUALIDADE_LICAO_BEBE, (qualidade) => ({ blocos: { qualidade } })),
    ...linhas('tendencia_oculta', 'geral', TENDENCIAS_OCULTAS, (v) => ({
      titulo: v.titulo,
      texto: v.descricao,
      blocos: { comoEquilibrar: v.comoEquilibrar },
    })),
    ...linhas('debito_carmico', 'geral', DEBITOS_CARMICOS_MAP, (v) => ({ titulo: v.titulo, texto: v.descricao })),
    ...linhas('fases_crescimento', 'bebe', P.FASES_BEBE, (v) => ({ blocos: { ...v } })),
    ...linhas('cores', 'geral', CORES_POR_EXPRESSAO, (cores) => ({ blocos: { cores } })),

    ...linhas('triangulo', 'geral', LEITURA.trianguloTela, (resumo, _n) => ({ resumo })).map((t) => ({
      ...t,
      texto: LEITURA.trianguloPdf[t.chave] ?? '',
      blocos: { empresa: LEITURA.trianguloEmpresa[t.chave] },
    })),
    ...linhas('triangulo', 'bebe', LEITURA.trianguloBebe, (texto) => ({ texto })),
    ...linhas('triangulo', 'artistico', LEITURA.trianguloArtistico, (texto) => ({ texto })),
  ];
}
