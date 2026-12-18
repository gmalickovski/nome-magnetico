import { civilParts } from '../ai/ops-usage-report';

const endpoint = 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)';
export const PTAX_SOURCE = 'https://www.bcb.gov.br/estabilidadefinanceira/historicocotacoes';
export type PtaxQuote = { brlPerUsd: number; asOf: string; source: string; dates: string[] };

export function ptaxAverage(data: unknown, first: string, today: string): PtaxQuote | undefined {
  const rows = (data as { value?: unknown } | null)?.value;
  if (!Array.isArray(rows)) return;
  const daily = new Map<string, { time: string; rate: number }>();
  for (const row of rows) {
    const time = row?.dataHoraCotacao;
    const rate = row?.cotacaoVenda;
    if (typeof time !== 'string' || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(time)
      || typeof rate !== 'number' || rate <= 0 || !Number.isFinite(rate)) continue;
    const day = time.slice(0, 10);
    const date = new Date(day + 'T00:00:00Z');
    if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== day || day < first || day > today) continue;
    const old = daily.get(day);
    if (!old || time > old.time) daily.set(day, { time, rate });
    else if (time === old.time && rate !== old.rate) return;
  }
  const dates = [...daily.keys()].sort().reverse().slice(0, 3);
  if (dates.length !== 3) return;
  return { dates, asOf: dates[0]!, source: PTAX_SOURCE,
    brlPerUsd: dates.reduce((sum, day) => sum + daily.get(day)!.rate / 3, 0) };
}

type Fetch = typeof fetch;
export function makePtaxLoader(fetcher: Fetch = fetch) {
  let cache: { today: string; until: number; value: Promise<PtaxQuote | undefined> } | undefined;
  return (now: Date) => {
    const { today } = civilParts(now);
    if (cache?.today === today && cache.until > +now) return cache.value;
    const start = new Date(today + 'T00:00:00Z');
    start.setUTCDate(start.getUTCDate() - 14);
    const first = start.toISOString().slice(0, 10);
    const asBcb = (day: string) => `'${day.slice(5)}-${day.slice(0, 4)}'`;
    const url = new URL(endpoint);
    url.searchParams.set('@dataInicial', asBcb(first));
    url.searchParams.set('@dataFinalCotacao', asBcb(today));
    url.searchParams.set('$format', 'json');
    const value = (async () => {
      try {
        const response = await fetcher(url, { signal: AbortSignal.timeout(2_500), redirect: 'error' });
        if (response.ok) return ptaxAverage(await response.json(), first, today);
      } catch { /* Conversion unavailable; USD is independent. */ }
    })();
    const entry = { today, until: +now + 3_600_000, value };
    cache = entry;
    void value.then(result => { if (!result) entry.until = +now + 60_000; });
    return value;
  };
}
export const loadPtax = makePtaxLoader();
