import { ressalvaEstiloBebe } from '../../../../shared/nome-bebe/estilo-curadoria';
import type { NomesBebePersistidos } from '../../../../shared/chat-analysis-persist';
import { avaliarCandidatoLivre, candidatoOfertavel, NOTA_MINIMA_NOME_LIVRE, NOTA_MINIMA_NOME_NOVO } from '../shared/avaliar-candidato';

export interface NomeComparadoNaJanela {
  nome: string;
  fonte: 'manual' | 'lista' | 'sistema';
  explicacao?: string;
}

export const chaveNomeNaJanela = (nome: string) => nome.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');

export function nomesSalvosNaJanela(
  listas: NomesBebePersistidos | null | undefined,
  janela: { centro: string; datas: readonly string[] },
): NomeComparadoNaJanela[] {
  if (listas?.janela?.centro !== janela.centro || listas.janela.dias !== janela.datas.length) return [];
  const candidatos: NomeComparadoNaJanela[] = [];
  const vistos = new Set<string>();
  const incluir = (lista: typeof listas.seusNomes, fonte: NomeComparadoNaJanela['fonte']) => {
    if (!Array.isArray(lista)) return;
    for (const item of lista) {
      if (typeof item?.nome !== 'string' || item.grupo === 'harmonizado') continue;
      const chave = chaveNomeNaJanela(item.nome);
      if (!chave || vistos.has(chave)) continue;
      vistos.add(chave);
      const explicacao = fonte === 'sistema' ? ressalvaEstiloBebe(item.aderenciaEstilo) : undefined;
      candidatos.push({ nome: item.nome, fonte, ...(explicacao ? { explicacao } : {}) });
    }
  };
  // A lista própria também guarda nomes digitados. O formato antigo não distingue os dois.
  incluir(listas.seusNomes, 'lista');
  incluir(listas.sugestoes, 'sistema');
  return candidatos;
}

export function metricasComparacaoJanela(candidato: NomeComparadoNaJanela, datas: readonly string[]) {
  const piso = candidato.fonte === 'sistema' ? NOTA_MINIMA_NOME_NOVO : NOTA_MINIMA_NOME_LIVRE;
  const avaliacoes = datas.map(data => avaliarCandidatoLivre(candidato.nome, data));
  const notas = avaliacoes.map(a => a.score);
  return {
    media: notas.reduce((soma, nota) => soma + nota, 0) / notas.length,
    menor: Math.min(...notas),
    maior: Math.max(...notas),
    livres: avaliacoes.filter(a => !a.temBloqueio).length,
    favoraveis: avaliacoes.filter(a => candidatoOfertavel(a, piso)).length,
    total: datas.length,
  };
}

export const formatoNotaJanela = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
