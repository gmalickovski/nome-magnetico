// O relógio e a barra de progresso usam a mesma animação para retomar no ponto da pausa.
export function cyclePlayback(root: HTMLElement, viewport: Element, duration: number, next: () => void) {
  const controller = new AbortController();
  const { signal } = controller;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const choice = root.querySelector<HTMLInputElement>('[data-static]')!;
  let clock: Animation | undefined;
  let visible = false;
  let touching = false;
  let started = 0;
  let ignoreTapUntil = 0;

  function sync() {
    const paused = !visible || touching || document.hidden;
    root.toggleAttribute('data-paused', paused);
    if (paused) clock?.pause();
    else clock?.play();
  }

  function restart() {
    clock?.cancel();
    clock = undefined;
    const manual = motion.matches || choice.checked;
    root.toggleAttribute('data-static-view', manual);
    root.querySelector('[aria-live]')?.setAttribute('aria-live', manual ? 'polite' : 'off');
    if (manual) return;
    const bar = root.querySelector<HTMLElement>('[aria-pressed="true"] [data-progress]');
    clock = (bar ?? root).animate(bar ? { transform: ['scaleX(0)', 'scaleX(1)'] } : [], duration);
    clock.onfinish = () => {
      next();
      restart();
    };
    sync();
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= 0.35;
    sync();
  }, { threshold: 0.35 });
  observer.observe(viewport);

  // Eventos passivos mantêm a rolagem nativa e o gesto de zoom.
  function touch(event: TouchEvent) {
    touching = event.touches.length > 0;
    if (touching) {
      started = performance.now();
      ignoreTapUntil = 0;
    } else if (performance.now() - started > 350) {
      // Soltar após segurar um botão não deve trocar a data.
      ignoreTapUntil = performance.now() + 500;
    }
    sync();
  }
  for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) {
    document.addEventListener(type, touch, { passive: true, signal });
  }
  root.addEventListener('click', event => {
    if (event.detail && performance.now() < ignoreTapUntil) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, { capture: true, signal });
  document.addEventListener('visibilitychange', sync, { signal });
  choice.addEventListener('change', restart, { signal });
  motion.addEventListener('change', restart, { signal });
  restart();

  return {
    restart,
    destroy() {
      controller.abort();
      observer.disconnect();
      clock?.cancel();
    },
  };
}
