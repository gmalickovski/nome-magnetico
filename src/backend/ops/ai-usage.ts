import { getSupabaseAdmin } from '../db/supabase';
import { loadPtax } from './ptax';
import { readServerEnv } from '../env/runtime';
import { buildAiOpsMonthlyReport, civilParts, type AiDayAggregate, type AiPriceBook } from '../ai/ops-usage-report';

const fields = ['chamadas','sem_tokens','tokens_parciais','entrada_registrados','saida_registrados',
  'chamadas_precificaveis','entrada_precificaveis','saida_precificaveis'] as const;
const isRow = (v: unknown): v is AiDayAggregate => {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return ['dia','provedor','modelo','tarefa'].every(k => typeof r[k] === 'string') &&
    fields.every(k => Number.isSafeInteger(r[k]) && (r[k] as number) >= 0);
};

const parsed = (raw?: string): unknown => {
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
};
const source = (x: unknown): x is string => typeof x === 'string' && /^https:\/\/[^\s]+$/.test(x);
const validDate = (x: unknown): x is string => {
  if (typeof x !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(x)) return false;
  const date = new Date(x);
  return Number.isFinite(+date) && date.toISOString().slice(0,10) === x;
};

export function readAiCostMetadata(today: string, rawBook?: string) {
  const catalog = parsed(rawBook) as (AiPriceBook & { source: string; asOf: string }) | null;
  const book = catalog && typeof catalog.version === 'string' && catalog.version.trim() &&
    source(catalog.source) && validDate(catalog.asOf) && catalog.asOf <= today &&
    catalog.usdPerMillion && typeof catalog.usdPerMillion === 'object' && !Array.isArray(catalog.usdPerMillion)
    ? catalog : null;
  return book;
}

/** Must only be called after opsGate. Uses one private aggregate and cached public FX, no AI API. */
export async function loadAiUsage(selected: string | null, now = new Date()) {
  const { month, today, day } = civilParts(now);
  const detailDay = validDate(selected) && selected.startsWith(month + '-') && selected <= today ? selected : undefined;
  const next = new Date(`${today}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const book = readAiCostMetadata(today, readServerEnv('OPS_AI_PRICE_BOOK_JSON'));
  try {
    const { data, error } = await getSupabaseAdmin().rpc('ops_ai_usage_by_day', {
      p_first_day: `${month}-01`, p_last_day_exclusive: next.toISOString().slice(0, 10),
    });
    if (error || !Array.isArray(data) || !data.every(isRow)) return null;
    const quote = book && data.some(row => row.chamadas_precificaveis > 0 && book.usdPerMillion[`${row.provedor}/${row.modelo}`])
      ? await loadPtax(now) : undefined;
    const report = buildAiOpsMonthlyReport(data, book ?? { version: '', usdPerMillion: {} }, now, quote, detailDay);
    return { report, catalog: book, ptax: quote, today, detailDay, todayTotal: report.daily[day - 1]! };
  } catch { return null; }
}
