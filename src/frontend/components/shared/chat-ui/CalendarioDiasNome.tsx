import React from 'react';
import {
  COR_STATUS_DIA,
  DIAS_SEMANA_CURTOS,
  dataCentralDaJanela,
  montarCalendario,
  type DiaNome,
  type StatusDiaNome,
} from '../../../../shared/nome-bebe/calendario.js';

export interface CalendarioDiasNomeProps {
  dias: readonly DiaNome[];
  /** Data prevista (dd/mm/aaaa). Sem ela, usa o meio da janela. */
  dataPrevista?: string;
  /** Versão menor, para os cards de sugestão. */
  compacto?: boolean;
  /** Distribui os meses pela largura útil do card no desktop do app. */
  fluidoNoDesktop?: boolean;
  className?: string;
}

/**
 * Dias possíveis do parto em formato de calendário, com os dias reais do mês (DEV-359).
 * Usado no card de sugestão do bebê, no painel de análise e nos mockups da landing.
 */
export function CalendarioDiasNome({ dias, dataPrevista, compacto = false, fluidoNoDesktop = false, className = '' }: CalendarioDiasNomeProps) {
  if (!dias.length) return null;
  const prevista = dataPrevista || dataCentralDaJanela(dias);
  const meses = montarCalendario(dias, prevista);
  const usados = (['bom', 'atencao', 'bloqueio'] as StatusDiaNome[]).filter((s) => dias.some((d) => d.status === s));
  const celula = compacto ? 'h-5 text-[10px]' : 'h-7 text-xs';

  return (
    <div className={`w-full min-w-0 text-left ${className}`} data-nm-calendario-dias="true">
      <div className={`grid gap-3 ${meses.length > 1 ? 'grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]' : ''} ${fluidoNoDesktop && meses.length > 1 ? 'lg:grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]' : ''}`}>
        {meses.map((mes) => (
          <div key={mes.rotulo} className={`min-w-0 max-w-[16rem] ${fluidoNoDesktop ? 'lg:max-w-none' : ''}`}>
            <p className="mb-1 text-[11px] font-semibold text-[#e5e2e1]/80">{mes.rotulo}</p>
            <div className="grid grid-cols-7 gap-0.5" aria-hidden="true">
              {DIAS_SEMANA_CURTOS.map((d, i) => (
                <span key={i} className="text-center text-[9px] text-[#e5e2e1]/45">
                  {d}
                </span>
              ))}
            </div>
            <ul className="grid grid-cols-7 gap-0.5">
              {mes.semanas.flatMap((semana, si) =>
                semana.map((c, ci) =>
                  c ? (
                    <li
                      key={c.data}
                      title={`${c.data}: ${COR_STATUS_DIA[c.status].rotulo}${c.prevista ? ' (data prevista)' : ''}`}
                      aria-label={`${c.data}: ${COR_STATUS_DIA[c.status].rotulo}${c.prevista ? ', data prevista' : ''}`}
                      className={`flex items-center justify-center rounded-md font-semibold tabular-nums ${celula} ${
                        c.prevista ? 'ring-2 ring-[#f2ca50]' : ''
                      }`}
                      style={{ backgroundColor: COR_STATUS_DIA[c.status].fundo, color: COR_STATUS_DIA[c.status].texto }}
                    >
                      {c.dia}
                    </li>
                  ) : (
                    <li key={`${si}-${ci}`} aria-hidden="true" />
                  ),
                ),
              )}
            </ul>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#e5e2e1]/65">
        {usados.map((s) => (
          <span key={s} className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: COR_STATUS_DIA[s].fundo }} />
            {COR_STATUS_DIA[s].rotulo}
          </span>
        ))}
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm ring-2 ring-[#f2ca50]" />
          Data prevista
        </span>
      </div>
    </div>
  );
}

export default CalendarioDiasNome;
