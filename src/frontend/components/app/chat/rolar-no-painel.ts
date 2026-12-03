/**
 * Rolagem do chat só dentro do painel de mensagens (DEV-371).
 *
 * `scrollIntoView` rola todos os ancestrais que conseguem rolar, inclusive caixas com
 * `overflow: hidden`. No chat isso empurrava a moldura inteira para cima: o topo da conversa e o
 * painel lateral ficavam embaixo do header e, no pior caso, a tela ficava preta. Aqui a rolagem
 * mexe só no painel (`.chat-scroll-pane`) e a moldura nunca sai do lugar.
 */

export type BlocoDeRolagem = 'start' | 'center' | 'nearest' | 'end';

/** Respiro entre o topo do painel (logo abaixo do header) e o elemento. */
export const MARGEM_TOPO_PX = 12;

function comportamento(suave: boolean): ScrollBehavior {
  if (!suave || typeof window === 'undefined') return 'auto';
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

/** O painel de rolagem do chat que contém o elemento. */
export function painelDeRolagem(el: Element | null | undefined): HTMLElement | null {
  let p = el?.parentElement ?? null;
  while (p) {
    if (p.classList.contains('chat-scroll-pane')) return p;
    p = p.parentElement;
  }
  return null;
}

/** Leva o elemento para a posição pedida mexendo só no painel do chat. */
export function rolarNoPainel(
  el: Element | null | undefined,
  { bloco = 'start', margem = MARGEM_TOPO_PX, suave = true }: { bloco?: BlocoDeRolagem; margem?: number; suave?: boolean } = {},
): void {
  const painel = painelDeRolagem(el);
  if (!el || !painel) return;
  const p = painel.getBoundingClientRect();
  const e = el.getBoundingClientRect();
  const topo = e.top - p.top + painel.scrollTop;
  let alvo: number;
  if (bloco === 'center') alvo = topo - (painel.clientHeight - e.height) / 2;
  else if (bloco === 'end') alvo = topo + e.height - painel.clientHeight + margem;
  else if (bloco === 'nearest') {
    if (e.top < p.top + margem) alvo = topo - margem;
    else if (e.bottom > p.bottom - margem) alvo = topo + e.height - painel.clientHeight + margem;
    else return;
  } else alvo = topo - margem;
  const maximo = Math.max(0, painel.scrollHeight - painel.clientHeight);
  painel.scrollTo({ top: Math.min(maximo, Math.max(0, alvo)), behavior: comportamento(suave) });
}

/** Desce o painel até o fim (mensagem nova), sem mexer na moldura. */
export function rolarAoFimDoPainel(painel: HTMLElement | null | undefined, suave = true): void {
  if (!painel) return;
  painel.scrollTo({ top: painel.scrollHeight, behavior: comportamento(suave) });
}

/**
 * Mantém a moldura parada: se algo (foco de campo, teclado virtual, código antigo) rolar a caixa,
 * ela volta a zero na hora. Devolve a função que desliga a trava.
 */
export function travarRolagemDaMoldura(caixas: Array<HTMLElement | null | undefined>): () => void {
  const alvos = caixas.filter((c): c is HTMLElement => Boolean(c));
  const voltar = (ev: Event) => {
    const c = ev.currentTarget as HTMLElement;
    if (c.scrollTop !== 0) c.scrollTop = 0;
    if (c.scrollLeft !== 0) c.scrollLeft = 0;
  };
  for (const c of alvos) {
    c.addEventListener('scroll', voltar, { passive: true });
    c.scrollTop = 0;
    c.scrollLeft = 0;
  }
  return () => {
    for (const c of alvos) c.removeEventListener('scroll', voltar);
  };
}
