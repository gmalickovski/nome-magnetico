import React from 'react';
import { CalendarioDiasNome } from '../../shared/chat-ui/CalendarioDiasNome.js';
import { DATA_PREVISTA_EXEMPLO } from '../../../../shared/nome-bebe/calendario-exemplo.js';
import type { DiaNome } from '../../../../shared/nome-bebe/calendario.js';

/** Calendário dos dias possíveis do parto nos mockups (mesmo componente do chat real). */
export function BabyCalendarCard({ dias, nome }: { dias: readonly DiaNome[]; nome?: string }) {
  return (
    <div className="rounded-2xl bg-[#181818] p-3.5 border border-white/[0.06]">
      <p className="font-inter text-[11px] font-medium uppercase tracking-[0.1em] text-[#d7c6ff] mb-2">
        Janela de Datas · exemplo{nome ? ` · ${nome}` : ''}
      </p>
      <CalendarioDiasNome dias={dias} dataPrevista={DATA_PREVISTA_EXEMPLO} compacto />
    </div>
  );
}
