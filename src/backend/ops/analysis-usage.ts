import { addCalendarDays, saoPauloISODate } from '../lifecycle/access-lifecycle';

export const PATHS = ['dia_a_dia', 'artistico', 'bebe', 'analise_gratuita', 'outro', 'legado', 'sem_classificacao'] as const;
type Path = typeof PATHS[number];
export const PATH_LABELS: Record<Path, string> = {
  dia_a_dia: 'Harmonização', artistico: 'Nome Artístico', bebe: 'Nome do Bebê',
  analise_gratuita: 'Gratuita no histórico', outro: 'Outros produtos', legado: 'Legado', sem_classificacao: 'Sem classificação',
};
type Row = { dia: string; caminho: string; concluidas: number | string };
export type ReadUsage = (first: string, end: string) => Promise<{ groups: number; total: number; rows: readonly Row[] }>;

export async function loadAnalysisUsage(period: string | null, read: ReadUsage, now = new Date()) {
  const days = period === '1' ? 1 : period === '30' ? 30 : 7;
  const today = saoPauloISODate(now);
  const first = addCalendarDays(today, 1 - days);
  const blank = () => Object.fromEntries(PATHS.map(path => [path, 0])) as Record<Path, number>;
  const timeline = Array.from({ length: days }, (_, i) => ({ day: addCalendarDays(first, i), counts: blank() }));
  const totals = blank();
  const seen = new Set<string>();
  try {
    const { rows, groups, total: sourceTotal } = await read(first, addCalendarDays(today, 1));
    if (!Array.isArray(rows) || rows.length !== groups || !Number.isSafeInteger(sourceTotal)) throw new Error('Agregado incompleto');
    for (const row of rows) {
      const entry = timeline.find(item => item.day === row.dia);
      const path = PATHS.find(item => item === row.caminho);
      const total = Number(row.concluidas);
      const key = `${row.dia}:${row.caminho}`;
      if (!entry || !path || !Number.isSafeInteger(total) || total < 0 || seen.has(key)) throw new Error('Agregado inválido');
      seen.add(key);
      entry.counts[path] = total;
      totals[path] += total;
      if (!Number.isSafeInteger(totals[path])) throw new Error('Total inválido');
    }
    if (Object.values(totals).reduce((a,b) => a + b, 0) !== sourceTotal) throw new Error('Contagens divergentes');
  } catch {
    return { days, report: null };
  }
  const ranked = PATHS.slice(0, 3);
  const classified = ranked.reduce((sum, path) => sum + totals[path], 0);
  return {
    days,
    report: {
      timeline, totals,
      total: Object.values(totals).reduce((a, b) => a + b, 0),
      ranking: ranked.map(path => ({
        path, count: totals[path], share: classified ? totals[path] / classified : null,
      })).sort((a,b) => b.count - a.count),
    },
  };
}
