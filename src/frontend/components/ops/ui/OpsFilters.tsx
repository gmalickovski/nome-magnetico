import React, { useId, useState } from 'react';
import { OpsSheet } from './OpsSheet';

export interface OpsFiltersProps {
  activeCount: number;
  onSubmit: () => void;
  onClear?: () => void;
  desktopClassName?: string;
  submitLabel?: string;
  trailing?: React.ReactNode;
  children: React.ReactNode;
}

/** Filtros em linha no desktop (`lg+`) e recolhidos em botão "Filtros" com folha inferior no celular. */
export function OpsFilters({
  activeCount,
  onSubmit,
  onClear,
  desktopClassName = 'grid gap-4 rounded-2xl bg-[#1c1b1a] p-5 md:grid-cols-[1.4fr_0.8fr_0.8fr_auto] md:items-end',
  submitLabel = 'Filtrar',
  trailing,
  children,
}: OpsFiltersProps) {
  const [open, setOpen] = useState(false);
  const mobileFormId = useId();

  return (
    <>
      <div className="hidden lg:flex lg:flex-wrap lg:items-end lg:justify-between lg:gap-4">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
          className={`flex-1 min-w-0 ${desktopClassName}`}
        >
          {children}
          <button
            type="submit"
            className="min-h-11 rounded-full bg-[#f2ca50] px-6 py-2.5 text-sm font-medium text-[#131313] shadow-[0_0_24px_rgba(242,202,80,0.18)] transition-colors duration-300 hover:bg-[#d4af37]"
          >
            {submitLabel}
          </button>
        </form>
        {trailing ? <div className="shrink-0">{trailing}</div> : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 lg:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#1c1b1a] px-5 text-sm font-medium text-[#e5e2e1] shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-colors hover:bg-white/10"
        >
          <svg className="h-4 w-4 text-[#f2ca50]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3 4h18l-7 8v6l-4 2v-8L3 4z" />
          </svg>
          <span>Filtros</span>
          {activeCount > 0 && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#f2ca50]/15 px-1.5 text-xs font-semibold text-[#f2ca50]">
              {activeCount}
            </span>
          )}
        </button>
        {trailing ? <div className="shrink-0">{trailing}</div> : null}
      </div>

      <OpsSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Filtros"
        footer={
          <div className="flex flex-wrap items-center justify-end gap-3">
            {onClear && (
              <button
                type="button"
                onClick={() => {
                  onClear();
                  setOpen(false);
                }}
                className="min-h-11 rounded-full bg-white/5 px-5 text-sm font-medium text-[#e5e2e1] transition-colors hover:bg-white/10"
              >
                Limpar
              </button>
            )}
            <button
              type="submit"
              form={mobileFormId}
              className="min-h-11 rounded-full bg-[#f2ca50] px-6 text-sm font-medium text-[#131313] transition-colors hover:bg-[#d4af37]"
            >
              Aplicar
            </button>
          </div>
        }
      >
        <form
          id={mobileFormId}
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
            setOpen(false);
          }}
          className="space-y-4"
        >
          {children}
        </form>
      </OpsSheet>
    </>
  );
}

export default OpsFilters;
