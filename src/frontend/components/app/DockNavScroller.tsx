import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface DockNavScrollerProps {
  groupLabel: string;
  measureKey: string;
  children: React.ReactNode;
}

const SCROLL_EPSILON = 2;
const ARROW_BASE_CLASS =
  'flex h-11 shrink-0 items-center justify-center text-[#A0A0A0]/70 transition-[opacity,width,color] duration-200 hover:text-[#f2ca50]';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Faixa rolável horizontal da dock mobile com setas sutis dinâmicas nas pontas com overflow. */
export function DockNavScroller({ groupLabel, measureKey, children }: DockNavScrollerProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateArrows = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanLeft(el.scrollLeft > SCROLL_EPSILON);
    setCanRight(maxScroll > SCROLL_EPSILON && el.scrollLeft < maxScroll - SCROLL_EPSILON);
  }, []);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateArrows();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateArrows);
    ro.observe(el);
    window.addEventListener('resize', updateArrows);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateArrows);
    };
  }, [measureKey, updateArrows]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const activeEl = el.querySelector<HTMLElement>('[aria-current="page"]');
    if (!activeEl) return;
    const elLeft = activeEl.offsetLeft;
    const elRight = elLeft + activeEl.offsetWidth;
    const viewLeft = el.scrollLeft;
    const viewRight = viewLeft + el.clientWidth;
    if (elLeft < viewLeft) {
      el.scrollLeft = elLeft;
    } else if (elRight > viewRight) {
      el.scrollLeft = elRight - el.clientWidth;
    }
    updateArrows();
  }, [measureKey, updateArrows]);

  const scrollByDir = (dir: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(88, Math.round(el.clientWidth * 0.75));
    el.scrollBy({
      left: dir * step,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  };

  return (
    <div className="relative flex min-w-0 shrink items-center">
      <button
        type="button"
        aria-label="Ver páginas anteriores"
        tabIndex={-1}
        aria-hidden={!canLeft || undefined}
        onClick={() => scrollByDir(-1)}
        className={`${ARROW_BASE_CLASS} ${canLeft ? 'opacity-100 w-5' : 'opacity-0 pointer-events-none w-0 overflow-hidden'}`}
      >
        <svg
          className="h-4 w-4 shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m15 18-6-6 6-6" />
        </svg>
      </button>

      <div
        ref={scrollRef}
        role="group"
        aria-label={groupLabel}
        onScroll={updateArrows}
        className="nm-dock-nav-scroll inline-flex min-w-0 items-center gap-1 overflow-x-auto overscroll-x-contain scroll-smooth snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>

      <button
        type="button"
        aria-label="Ver páginas seguintes"
        tabIndex={-1}
        aria-hidden={!canRight || undefined}
        onClick={() => scrollByDir(1)}
        className={`${ARROW_BASE_CLASS} ${canRight ? 'opacity-100 w-5' : 'opacity-0 pointer-events-none w-0 overflow-hidden'}`}
      >
        <svg
          className="h-4 w-4 shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m9 18 6-6-6-6" />
        </svg>
      </button>
    </div>
  );
}

export default DockNavScroller;
