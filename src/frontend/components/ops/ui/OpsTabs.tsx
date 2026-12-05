import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface OpsTabItem<T extends string = string> {
  id: T;
  label: string;
}

export interface OpsTabsProps<T extends string = string> {
  tabs: Array<OpsTabItem<T>>;
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
}

const SCROLL_EPSILON = 2;
const ARROW_BASE =
  'flex h-11 shrink-0 items-center justify-center text-[#A0A0A0]/70 transition-[opacity,width,color] duration-200 hover:text-[#f2ca50]';

/** Abas horizontais roláveis com indicador sutil nos lados com overflow e navegação por teclado. */
export function OpsTabs<T extends string = string>({
  tabs,
  activeId,
  onChange,
  ariaLabel,
}: OpsTabsProps<T>) {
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
  }, [tabs.length, updateArrows]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const activeEl = el.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!activeEl) return;
    const left = activeEl.offsetLeft;
    const right = left + activeEl.offsetWidth;
    if (left < el.scrollLeft) {
      el.scrollLeft = left;
    } else if (right > el.scrollLeft + el.clientWidth) {
      el.scrollLeft = right - el.clientWidth;
    }
    updateArrows();
  }, [activeId, updateArrows]);

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    let nextIndex = -1;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const nextTab = tabs[nextIndex];
    if (nextTab) onChange(nextTab.id);
  }

  return (
    <div className="relative flex min-w-0 items-center">
      <button
        type="button"
        aria-label="Ver abas anteriores"
        tabIndex={-1}
        aria-hidden={!canLeft || undefined}
        onClick={() => scrollRef.current?.scrollBy({ left: -160, behavior: 'smooth' })}
        className={`${ARROW_BASE} ${canLeft ? 'opacity-100 w-5' : 'opacity-0 pointer-events-none w-0 overflow-hidden'}`}
      >
        <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m15 18-6-6 6-6" />
        </svg>
      </button>

      <div
        ref={scrollRef}
        role="tablist"
        aria-label={ariaLabel}
        onScroll={updateArrows}
        className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto overscroll-x-contain scroll-smooth snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((item, idx) => {
          const selected = activeId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onKeyDown={(event) => onKeyDown(event, idx)}
              onClick={() => onChange(item.id)}
              className={`min-h-11 shrink-0 snap-start whitespace-nowrap rounded-full px-5 text-sm font-medium transition-colors duration-300 ${
                selected ? 'bg-[#f2ca50]/15 text-[#f2ca50]' : 'text-[#e5e2e1]/80 hover:bg-white/5'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        aria-label="Ver próximas abas"
        tabIndex={-1}
        aria-hidden={!canRight || undefined}
        onClick={() => scrollRef.current?.scrollBy({ left: 160, behavior: 'smooth' })}
        className={`${ARROW_BASE} ${canRight ? 'opacity-100 w-5' : 'opacity-0 pointer-events-none w-0 overflow-hidden'}`}
      >
        <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m9 18 6-6-6-6" />
        </svg>
      </button>
    </div>
  );
}

export default OpsTabs;
