import React from 'react';
import {
  COR_STATUS_DIA,
  COR_CONTORNO_PREVISTA,
  AVISO_JANELA,
  EXPLICACAO_JANELA,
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
  diaSelecionado?: string;
  comAjuda?: boolean;
  className?: string;
}

/**
 * Dias possíveis do parto em formato de calendário, com os dias reais do mês (DEV-359).
 * Usado no card de sugestão do bebê, no painel de análise e nos mockups da landing.
 */
export function CalendarioDiasNome({ dias, dataPrevista, compacto = false, diaSelecionado, comAjuda = false, className = '' }: CalendarioDiasNomeProps) {
  const amostraLegenda = 'inline-block size-3 shrink-0 rounded-sm';
  const dialog = React.useRef<HTMLDialogElement>(null);
  const titulo = React.useId();
  if (!dias.length) return null;
  const prevista = dataPrevista || dataCentralDaJanela(dias);
  const meses = montarCalendario(dias, prevista);
  const usados = (['bom', 'atencao', 'bloqueio'] as StatusDiaNome[]).filter((s) => dias.some((d) => d.status === s));

  return (
    <div className={`mx-auto w-full min-w-0 text-left ${className}`} data-nm-calendario-dias="true">
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
        {meses.map(mes => (
          <div key={mes.rotulo} className="nm-calendario-mes min-w-0">
            <p className="mb-1 text-sm font-semibold text-[#e5e2e1]">{mes.rotulo}</p>
            <div className="flex gap-0.5" aria-hidden="true">
              {DIAS_SEMANA_CURTOS.map((d, i) => <span key={i} className="min-w-0 flex-1 text-center text-sm text-[#c2bbb0]">{d}</span>)}
            </div>
            {mes.semanas.map((semana, si) => (
              <ul key={si} className="mt-0.5 flex w-full gap-0.5">
                {semana.map((c, ci) => {
                  if (!c) return <li key={ci} aria-hidden="true" className="min-w-0 flex-1 border border-transparent" />;
                  const cor = COR_STATUS_DIA[c.status];
                  const selecionado = c.data === diaSelecionado;
                  const label = [c.data, cor.rotulo, c.prevista && 'Data prevista', selecionado && 'Dia selecionado'].filter(Boolean).join(', ');
                  return (
                    <li key={ci} title={label} aria-label={label}
                      className={`nm-calendario-dia flex min-w-0 flex-1 items-center justify-center rounded border border-[#8a7246] font-semibold tabular-nums ${selecionado ? 'outline outline-2 -outline-offset-2 outline-white' : ''}`}
                      style={{ backgroundColor: cor.fundo, color: cor.texto }}>
                      {c.prevista && <span aria-hidden="true" className="nm-contorno-prevista" style={{ borderColor: COR_CONTORNO_PREVISTA }} />}
                      <span aria-hidden="true">{c.dia}</span>
                      {c.status !== 'bom' && (
                        <span aria-hidden="true" className="nm-calendario-marcas">
                          <span className="nm-calendario-status">{c.status === 'atencao' ? '!' : '×'}</span>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ))}
          </div>
        ))}
      </div>
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#ded8cd] ${compacto ? 'mt-3.5' : 'mt-4'}`}>
        {usados.map((s) => (
          <span key={s} className="inline-flex items-center gap-1">
            <span aria-hidden="true" className={`${amostraLegenda} border border-[#8a7246]`} style={{ backgroundColor: COR_STATUS_DIA[s].fundo }} />
            {s === 'atencao' ? '! ' : s === 'bloqueio' ? '× ' : ''}{COR_STATUS_DIA[s].rotulo}
          </span>
        ))}
        <span className="inline-flex items-center gap-1">
          <span aria-hidden="true" className={`${amostraLegenda} border-2`} style={{ borderColor: COR_CONTORNO_PREVISTA }} />
          Data prevista
        </span>
      </div>
      {comAjuda && (
        <div className="mt-2 text-sm text-[#ded8cd]">
          <p>{AVISO_JANELA}</p>
          <button type="button" className="nm-calendario-ajuda mt-1 text-[#f2ca50] underline" onClick={() => dialog.current?.showModal()}>Como funciona a janela?</button>
          <dialog ref={dialog} aria-labelledby={titulo} onKeyDown={event => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              event.currentTarget.close();
            }
          }} className="fixed inset-0 m-auto w-[min(90vw,28rem)] rounded-xl bg-[#201e1c] p-5 text-left text-[#f3eee4] backdrop:bg-black/70">
            <h3 id={titulo} className="mb-2 font-bold">Como funciona a janela?</h3>
            <p>{EXPLICACAO_JANELA}</p><p className="mt-2">{AVISO_JANELA}</p>
            <button type="button" autoFocus className="mt-4 text-[#f2ca50] underline" onClick={() => dialog.current?.close()}>Voltar ao calendário</button>
          </dialog>
        </div>
      )}
    </div>
  );
}

export default CalendarioDiasNome;
