import { avaliarNome } from './score';
import { getScoreVersion } from './score-version';

/**
 * Nota v3 que o motor dá hoje para um nome e data (DEV-421, teste do Farofa, 07/12/2026).
 *
 * `analyses.score_v3` é gravado no dia da análise. Quando o motor muda (ex.: regras do curso,
 * DEV-260), a nota salva fica velha: o dashboard mostrava 66 para um nome que o chat calcula
 * ao vivo como 64. A regra documentada é "mesmo nome e mesma data dão sempre a mesma nota",
 * então as telas que exibem uma análise salva usam o cálculo de agora e só caem na nota
 * salva quando não há nome/data ou o cálculo falha. Com `SCORE_VERSION=v1` (rollback) nada muda.
 *
 * Não vale para o nome do bebê: a nota dele depende da data do bebê e da janela, não da data
 * gravada na análise.
 */
export function notaV3Atual(
  nome: string | null | undefined,
  dataPt: string | null | undefined,
  salvo: number | null | undefined,
): number | null {
  const fallback = typeof salvo === 'number' && Number.isFinite(salvo) ? salvo : null;
  if (getScoreVersion() !== 'v3' || !nome?.trim() || !dataPt?.trim()) return fallback;
  try {
    const nota = avaliarNome(nome.trim(), dataPt.trim()).score_v3;
    return Number.isFinite(nota) ? nota : fallback;
  } catch {
    return fallback;
  }
}
