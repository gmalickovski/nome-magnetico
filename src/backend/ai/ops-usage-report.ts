/** Transformação pura dos agregados da RPC privada. Nunca consultar o provedor para precificar aqui. */
export type AiDayAggregate = {
  dia: string;
  provedor: string;
  modelo: string;
  tarefa?: string;
  chamadas: number;
  sem_tokens: number;
  tokens_parciais: number;
  entrada_registrados: number;
  saida_registrados: number;
  chamadas_precificaveis: number;
  entrada_precificaveis: number;
  saida_precificaveis: number;
};

export type AiPriceBook = {
  version: string;
  usdPerMillion: Readonly<Record<string, { input: number; output: number }>>;
};

export type AiBrlQuote = { brlPerUsd: number; asOf: string; source: string };

type Totals = {
  calls: number;
  noTokens: number;
  partialTokens: number;
  inputTokens: number;
  outputTokens: number;
  pricedCalls: number;
  unpricedModelCalls: number;
  knownUsd: number | null;
  knownBrl: number | null;
  estimatedCostCoverage: number | null;
};

const newTotal = () => ({
  calls: 0, noTokens: 0, partialTokens: 0, inputTokens: 0, outputTokens: 0,
  pricedCalls: 0, unpricedModelCalls: 0, knownCost: 0,
});

const saoPaulo = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function civilParts(now: Date) {
  const p = Object.fromEntries(saoPaulo.formatToParts(now).map(({ type, value }) => [type, value]));
  const month = `${p.year}-${p.month}`;
  return {
    month, today: `${month}-${p.day}`, day: Number(p.day),
    daysInMonth: new Date(Date.UTC(Number(p.year), Number(p.month), 0)).getUTCDate(),
  };
}

function validQuote(quote?: AiBrlQuote): AiBrlQuote | null {
  return quote && Number.isFinite(quote.brlPerUsd) && quote.brlPerUsd > 0
    && /^\d{4}-\d{2}-\d{2}$/.test(quote.asOf) && quote.source.trim() ? quote : null;
}

function sumRow(total: ReturnType<typeof newTotal>, row: AiDayAggregate, book: AiPriceBook) {
  total.calls += row.chamadas;
  total.noTokens += row.sem_tokens;
  total.partialTokens += row.tokens_parciais;
  total.inputTokens += row.entrada_registrados;
  total.outputTokens += row.saida_registrados;
  const price = book.usdPerMillion[`${row.provedor}/${row.modelo}`];
  if (!price || ![price.input, price.output].every(n => Number.isFinite(n) && n >= 0)) {
    total.unpricedModelCalls += row.chamadas_precificaveis;
    return;
  }
  total.pricedCalls += row.chamadas_precificaveis;
  total.knownCost += (row.entrada_precificaveis * price.input + row.saida_precificaveis * price.output) / 1e6;
}

function present(t: ReturnType<typeof newTotal>, quote: AiBrlQuote | null): Totals {
  const { knownCost, ...counts } = t;
  const knownUsd = t.pricedCalls > 0 ? knownCost : null;
  return {
    ...counts, knownUsd, knownBrl: quote && knownUsd !== null ? knownUsd * quote.brlPerUsd : null,
    estimatedCostCoverage: t.calls > 0 ? t.pricedCalls / t.calls : null,
  };
}

/** Previsão pelo ritmo dos dias civis encerrados; ignora hoje incompleto e requer 3 dias. */
export function buildAiOpsMonthlyReport(rows: readonly AiDayAggregate[], book: AiPriceBook, now: Date, brlQuote?: AiBrlQuote, detailDay?: string) {
  const { month, today, day, daysInMonth } = civilParts(now);
  const quote = validQuote(brlQuote);
  const mtd = newTotal();
  const closed = newTotal();
  const daily = Array.from({ length: day }, () => newTotal());
  const detail = new Map<string, { provider: string; model: string; task: string; totals: ReturnType<typeof newTotal> }>();
  const byProvider = new Map<string, ReturnType<typeof newTotal>>();
  for (const row of rows) {
    if (!row.dia.startsWith(`${month}-`) || row.dia > today) continue;
    const idx = Number(row.dia.slice(-2)) - 1;
    if (!daily[idx]) continue;
    sumRow(mtd, row, book);
    sumRow(daily[idx]!, row, book);
    if (row.dia < today) sumRow(closed, row, book);
    const provider = byProvider.get(row.provedor) ?? newTotal();
    sumRow(provider, row, book);
    byProvider.set(row.provedor, provider);
    if (detailDay && row.dia !== detailDay) continue;
    const task = row.tarefa || 'não registrada';
    const key = JSON.stringify([row.provedor, row.modelo, task]);
    const group = detail.get(key) ?? { provider: row.provedor, model: row.modelo, task, totals: newTotal() };
    sumRow(group.totals, row, book);
    detail.set(key, group);
  }
  const closedDays = day - 1;
  // Sem fonte independente de cobertura, um dia sem chamadas não comprova custo zero.
  const observedDays = daily.slice(0, closedDays).filter(t => t.calls > 0).length;
  const partial = observedDays !== closedDays || closed.pricedCalls !== closed.calls;
  const forecastUsd = closedDays >= 3 && !partial ? closed.knownCost / closedDays * daysInMonth : null;
  return {
    month, pricingVersion: book.version, quote,
    total: present(mtd, quote),
    daily: daily.map((t, i) => ({ day: `${month}-${String(i + 1).padStart(2, '0')}`, ...present(t, quote) })),
    detail: [...detail.values()].map(({ totals, ...group }) => ({ ...group, ...present(totals, quote) })),
    byProvider: [...byProvider.entries()].sort(([a], [b]) => a.localeCompare(b))
      .map(([provider, t]) => ({ provider, ...present(t, quote) })),
    forecast: {
      closedDays, observedDays, daysInMonth, coverage: closed.calls > 0 ? closed.pricedCalls / closed.calls : null, knownUsd: forecastUsd,
      knownBrl: quote && forecastUsd !== null ? forecastUsd * quote.brlPerUsd : null,
      partial,
    },
  };
}
