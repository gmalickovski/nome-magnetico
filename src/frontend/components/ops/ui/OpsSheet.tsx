import React, { useEffect, useId, useRef } from 'react';

export interface OpsSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  footer?: React.ReactNode;
  closeDisabled?: boolean;
  children: React.ReactNode;
}

/** Folha inferior no celular e painel lateral direito no desktop, sem bordas de seção. */
export function OpsSheet({
  open,
  onClose,
  title,
  description,
  footer,
  closeDisabled = false,
  children,
}: OpsSheetProps) {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !closeDisabled) {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, closeDisabled, onClose]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    headingRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end lg:items-stretch lg:justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={() => {
          if (!closeDisabled) onClose();
        }}
      />

      <div className="relative z-10 flex w-full max-h-[85dvh] flex-col rounded-t-2xl bg-[#1c1b1a] shadow-[0_-12px_40px_rgba(0,0,0,0.6)] lg:h-full lg:max-h-none lg:w-[min(480px,100vw)] lg:rounded-none lg:rounded-l-2xl lg:shadow-[-12px_0_40px_rgba(0,0,0,0.6)]">
        <div className="flex justify-center pt-3 lg:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-white/15" />
        </div>

        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pt-4 pb-3 sm:px-6">
          <div className="min-w-0">
            <h3
              id={titleId}
              ref={headingRef}
              tabIndex={-1}
              className="font-cinzel text-lg font-bold text-[#f2ca50] focus:outline-none"
            >
              {title}
            </h3>
            {description && <p className="mt-1 text-xs leading-relaxed text-[#a0a0a0]">{description}</p>}
          </div>
          <button
            type="button"
            disabled={closeDisabled}
            onClick={() => {
              if (!closeDisabled) onClose();
            }}
            aria-label="Fechar"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#a0a0a0] transition-colors hover:bg-white/5 hover:text-[#e5e2e1] disabled:opacity-40"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-3 sm:px-6">
          {children}
        </div>

        {footer && (
          <div className="shrink-0 bg-[#161514] px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export default OpsSheet;
