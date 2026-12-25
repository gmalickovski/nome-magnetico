import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface GlossaryPreviewPayload {
  slug: string;
  term: string;
  categoryLabel: string;
  summary: string;
  href: string;
  rect: { top: number; bottom: number; left: number; width: number };
}

export interface GlossaryTermOverlayProps {
  baseHref?: '/app/glossario' | '/glossario';
}

const DESKTOP_BREAKPOINT = 1024;

function findGlossaryTrigger(target: EventTarget | null): HTMLElement | null {
  // Document listeners can receive non-Element targets (for example Document or Text).
  if (!target || !('closest' in target) || typeof target.closest !== 'function') return null;
  return (target as Element).closest<HTMLElement>('[data-glossary-slug]');
}

function readPreviewFromElement(
  el: HTMLElement,
  defaultBaseHref: '/app/glossario' | '/glossario',
): GlossaryPreviewPayload | null {
  const slug = el.dataset.glossarySlug?.trim();
  const term = el.dataset.glossaryTerm?.trim();
  const summary = el.dataset.glossarySummary?.trim();
  if (!slug || !term) return null;

  const categoryLabel = el.dataset.glossaryCategory?.trim() || 'Glossário';
  const rawHref = el.getAttribute('href');
  const href = rawHref && rawHref.startsWith('/') ? rawHref : `${defaultBaseHref}/${slug}`;
  const box = el.getBoundingClientRect();

  return {
    slug,
    term,
    categoryLabel,
    summary: summary || 'Conceito da Numerologia Cabalística.',
    href,
    rect: {
      top: box.top,
      bottom: box.bottom,
      left: box.left,
      width: box.width,
    },
  };
}

/**
 * Controlador global de prévia para termos do glossário auto-linkados (`[data-glossary-slug]`).
 * - Desktop (`>= 1024px`): popover `.nm-floating-card` em hover/focus.
 * - Mobile (`< 1024px`): intercepta toque e abre bottom-sheet com `z-[95]` acima do `AppMobileDock` (`z-40`) e do `MobileReadingBottomSheet` (`z-[85]`).
 */
export function GlossaryTermOverlay({ baseHref = '/glossario' }: GlossaryTermOverlayProps) {
  const overlayId = `glossary-preview-${useId().replace(/:/g, '')}`;
  const triggerRef = useRef<HTMLElement | null>(null);
  const skipFocusRef = useRef(false);
  const [mounted, setMounted] = useState(false);
  const [preview, setPreview] = useState<GlossaryPreviewPayload | null>(null);
  const [mode, setMode] = useState<'desktop' | 'mobile'>('desktop');
  const closeTimerRef = useRef<number | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const cancelCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const closeAndRestoreFocus = () => {
    cancelCloseTimer();
    skipFocusRef.current = true;
    triggerRef.current?.focus({ preventScroll: true });
    skipFocusRef.current = false;
    setPreview(null);
  };

  const scheduleDesktopClose = () => {
    cancelCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      if (document.activeElement !== triggerRef.current && !cardRef.current?.contains(document.activeElement)) setPreview(null);
    }, 180);
  };

  useEffect(() => {
    setMounted(true);

    const handleMouseOver = (event: MouseEvent) => {
      if (document.activeElement?.closest('[data-glossary-preview]') || document.activeElement?.matches('[aria-expanded="true"][aria-controls^="glossary-"]')) return;
      if (window.innerWidth < DESKTOP_BREAKPOINT) return;
      const anchor = findGlossaryTrigger(event.target);
      if (!anchor) return;
      triggerRef.current = anchor;
      const data = readPreviewFromElement(anchor, baseHref);
      if (!data) return;
      cancelCloseTimer();
      setMode('desktop');
      setPreview(data);
    };

    const handleMouseOut = (event: MouseEvent) => {
      if (window.innerWidth < DESKTOP_BREAKPOINT) return;
      const anchor = findGlossaryTrigger(event.target);
      if (!anchor) return;
      const related = event.relatedTarget;
      if (related instanceof Node && cardRef.current?.contains(related)) return;
      scheduleDesktopClose();
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (skipFocusRef.current) { skipFocusRef.current = false; return; }
      if (window.innerWidth < DESKTOP_BREAKPOINT) return;
      const anchor = findGlossaryTrigger(event.target);
      if (!anchor) return;
      triggerRef.current = anchor;
      const data = readPreviewFromElement(anchor, baseHref);
      if (!data) return;
      cancelCloseTimer();
      setMode('desktop');
      setPreview(data);
    };

    const handleFocusOut = (event: FocusEvent) => {
      if (window.innerWidth < DESKTOP_BREAKPOINT) return;
      const related = event.relatedTarget;
      if (related instanceof Node && cardRef.current?.contains(related)) return;
      if (findGlossaryTrigger(event.target)) {
        scheduleDesktopClose();
      }
    };

    const handleClick = (event: MouseEvent) => {
      const anchor = findGlossaryTrigger(event.target);
      if (anchor && window.innerWidth < DESKTOP_BREAKPOINT) {
        if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const data = readPreviewFromElement(anchor, baseHref);
        if (!data) return;
        event.preventDefault();
        triggerRef.current = anchor;
        cancelCloseTimer();
        setMode('mobile');
        setPreview(data);
        return;
      }

      const target = event.target;
      if (mode === 'desktop' && !anchor && cardRef.current && !(target instanceof Node && cardRef.current.contains(target))) {
        setPreview(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        cancelCloseTimer();
        if (cardRef.current?.contains(document.activeElement)) return closeAndRestoreFocus();
        setPreview(null);
      }
      if (event.key === 'Tab' && preview) {
        const items = Array.from(cardRef.current?.querySelectorAll<HTMLElement>('a[href],button') ?? []);
        if (mode === 'mobile' && items.length) {
          if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus(); }
          else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0].focus(); }
        } else if (!event.shiftKey && document.activeElement === triggerRef.current) { event.preventDefault(); items[0]?.focus(); }
        else if (cardRef.current?.contains(document.activeElement)) {
          event.preventDefault();
          if (event.shiftKey) { skipFocusRef.current = true; triggerRef.current?.focus(); }
          else {
            const focusable = Array.from(document.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),[tabindex="0"]')).filter(el => el.getClientRects().length && !cardRef.current?.contains(el));
            const next = focusable[focusable.indexOf(triggerRef.current!) + 1]; setPreview(null); next?.focus();
          }
        }
      }
    };

    const handleScroll = () => {
      if (mode === 'desktop' && preview) {
        setPreview(null);
      }
    };

    const otherPreview = (event: Event) => { if ((event as CustomEvent).detail !== overlayId) setPreview(null); };
    document.addEventListener('nm-glossary-preview-open', otherPreview);
    document.addEventListener('mouseover', handleMouseOver);
    document.addEventListener('mouseout', handleMouseOut);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    // Intercept mobile glossary links before Astro ClientRouter handles the bubbling click.
    document.addEventListener('click', handleClick, true);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      cancelCloseTimer();
      document.removeEventListener('nm-glossary-preview-open', otherPreview);
      document.removeEventListener('mouseover', handleMouseOver);
      document.removeEventListener('mouseout', handleMouseOut);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [baseHref, mode, preview]);

  useEffect(() => {
    const trigger = triggerRef.current;
    if (!preview || !trigger) return;
    document.dispatchEvent(new CustomEvent('nm-glossary-preview-open', { detail: overlayId }));
    trigger.setAttribute('aria-expanded', 'true');
    trigger.setAttribute('aria-controls', overlayId);
    if (mode === 'mobile') cardRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    return () => { trigger.removeAttribute('aria-controls'); trigger.setAttribute('aria-expanded', 'false'); };
  }, [preview, mode, overlayId]);

  if (!mounted || !preview) return null;

  if (mode === 'mobile') {
    return createPortal(
      <div
        className="fixed inset-0 z-[95] flex items-end justify-center bg-black/70 backdrop-blur-sm p-3 sm:items-center lg:hidden"
        role="dialog"
        aria-modal="true"
        aria-label={`Significado de ${preview.term}`}
        onClick={closeAndRestoreFocus}
      >
        <div
          ref={cardRef}
      id={overlayId} data-glossary-preview
          onClick={(e) => e.stopPropagation()}
          className="nm-floating-card nm-floating-card--overlay w-full max-w-md max-h-[calc(100dvh-24px)] overflow-y-auto rounded-2xl p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#bea5ff]">
                {preview.categoryLabel}
              </span>
              <h3 className="mt-1 font-cinzel text-lg font-bold leading-snug text-[#f2ca50]">
                {preview.term}
              </h3>
            </div>
            <button
              type="button"
              onClick={closeAndRestoreFocus}
              aria-label="Fechar resumo do glossário"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[#e5e2e1] hover:text-[#f2ca50]"
            >
              ✕
            </button>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-[#e5e2e1]/90">
            {preview.summary}
          </p>

          <div className="mt-5 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={closeAndRestoreFocus}
              className="rounded-full px-4 py-2 text-xs font-medium text-[#A0A0A0] hover:text-[#e5e2e1]"
            >
              Fechar
            </button>
            <a
              href={preview.href}
              className="inline-flex items-center justify-center rounded-full bg-[#D4AF37] px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#131313] hover:bg-[#f2ca50]"
            >
              Ver no glossário
            </a>
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  // Desktop popover posicionado dentro dos limites visíveis da viewport
  const cardWidth = 340;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const left = Math.max(
    16,
    Math.min(vw - cardWidth - 16, preview.rect.left + preview.rect.width / 2 - cardWidth / 2),
  );
  const preferBelow = preview.rect.bottom + 210 < vh;
  const top = preferBelow ? preview.rect.bottom + 10 : Math.max(16, preview.rect.top - 188);

  return createPortal(
    <div
      ref={cardRef}
        id={overlayId} data-glossary-preview
      role="region" aria-label={`Significado de ${preview.term}`}
      onMouseEnter={cancelCloseTimer}
      onMouseLeave={scheduleDesktopClose}
      style={{ position: 'fixed', top: `${top}px`, left: `${left}px`, width: `${cardWidth}px`, maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto' }}
      className="fixed z-[95] nm-floating-card nm-floating-card--overlay rounded-2xl p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#bea5ff]">
          {preview.categoryLabel}
        </span>
        <button
          type="button"
          onClick={closeAndRestoreFocus}
          aria-label="Fechar prévia"
          className="text-xs text-[#A0A0A0] hover:text-[#e5e2e1]"
        >
          Esc
        </button>
      </div>
      <h4 className="mt-1 font-cinzel text-base font-bold text-[#f2ca50]">{preview.term}</h4>
      <p className="mt-1.5 text-xs leading-relaxed text-[#e5e2e1]/90">{preview.summary}</p>
      <div className="mt-3 pt-2.5 border-t border-white/[0.06]">
        <a
          href={preview.href}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#D4AF37] hover:text-[#f2ca50]"
        >
          Ver no glossário
        </a>
      </div>
    </div>,
    document.body,
  );
}

export default GlossaryTermOverlay;
