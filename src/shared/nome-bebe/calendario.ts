/**
 * Calendário dos dias possíveis do parto (DEV-359).
 *
 * Mostra os dias reais do mês, em colunas de dia da semana, no lugar de "-14 … +14". Módulo puro,
 * usado pelo PDF, pelo chat, pelo painel e pelos mockups.
 */

export type StatusDiaNome = 'bom' | 'atencao' | 'bloqueio';

export interface DiaNome {
  /** dd/mm/aaaa */
  data: string;
  status: StatusDiaNome;
}

/** Cores das faixas de harmonização (as mesmas da nota). */
export const COR_STATUS_DIA: Record<StatusDiaNome, { fundo: string; texto: string; rotulo: string }> = {
  bom: { fundo: '#D1FAE5', texto: '#047857', rotulo: 'Bom nesse dia' },
  atencao: { fundo: '#FEF3C7', texto: '#92400E', rotulo: 'Pede atenção' },
  bloqueio: { fundo: '#FEE2E2', texto: '#B91C1C', rotulo: 'Forma bloqueio' },
};

export const DIAS_SEMANA_CURTOS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export interface CelulaDia {
  dia: number;
  data: string;
  status: StatusDiaNome;
  prevista: boolean;
}

export interface MesCalendario {
  /** "Junho 2027" */
  rotulo: string;
  /** Semanas de 7 posições (domingo a sábado); `null` é dia fora da janela. */
  semanas: Array<Array<CelulaDia | null>>;
}

/** Agrupa os dias da janela por mês e semana, como num calendário de parede. */
export function montarCalendario(dias: readonly DiaNome[], dataPrevista: string): MesCalendario[] {
  const meses: Array<MesCalendario & { chave: string }> = [];
  for (const d of dias) {
    const [dd, mm, aaaa] = d.data.split('/').map(Number) as [number, number, number];
    const chave = `${aaaa}-${mm}`;
    let mes = meses.find((m) => m.chave === chave);
    if (!mes) {
      mes = { chave, rotulo: `${MESES[mm - 1]} ${aaaa}`, semanas: [] };
      meses.push(mes);
    }
    const coluna = new Date(Date.UTC(aaaa, mm - 1, dd)).getUTCDay();
    let semana = mes.semanas.at(-1);
    if (!semana || coluna === 0 || semana[coluna] !== null) {
      semana = Array<CelulaDia | null>(7).fill(null);
      mes.semanas.push(semana);
    }
    semana[coluna] = { dia: dd, data: d.data, status: d.status, prevista: d.data === dataPrevista };
  }
  return meses.map(({ rotulo, semanas }) => ({ rotulo, semanas }));
}

/** Data do meio da janela (a prevista), quando a lista vem completa e em ordem. */
export function dataCentralDaJanela(dias: readonly DiaNome[]): string {
  return dias[Math.floor(dias.length / 2)]?.data ?? '';
}
