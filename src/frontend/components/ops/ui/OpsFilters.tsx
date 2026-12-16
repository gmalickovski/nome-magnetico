import React, { useId, useState } from 'react';
import { Button } from '../../ui/Button';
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
  desktopClassName = 'nm-ops-panel nm-ops-form md:grid-cols-[minmax(0,1.4fr)_minmax(0,.8fr)_minmax(0,.8fr)_auto] md:items-end',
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
          <Button type="submit" size="sm" pill>
            {submitLabel}
          </Button>
        </form>
        {trailing ? <div className="shrink-0">{trailing}</div> : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 lg:hidden">
        <Button
          type="button"
          onClick={() => setOpen(true)}
          size="sm"
          pill
          variant="secondary"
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
        </Button>
        {trailing ? <div className="shrink-0">{trailing}</div> : null}
      </div>

      <OpsSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Filtros"
        footer={
          <div className="flex flex-wrap items-center justify-end gap-3">
            {onClear && (
              <Button
                type="button"
                onClick={() => {
                  onClear();
                  setOpen(false);
                }}
                variant="secondary"
                size="sm"
                pill
              >
                Limpar
              </Button>
            )}
            <Button
              type="submit"
              form={mobileFormId}
              size="sm"
              pill
            >
              Aplicar
            </Button>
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
