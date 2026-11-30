import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from '../ui/Modal';

/**
 * Zoom do triângulo. Quanto maior o nome, menores os números no desenho; o desenho não muda, quem
 * lê amplia.
 * - Celular e tablet: amplia dentro do próprio quadro, que mantém o tamanho (nada em volta se mexe).
 * - Computador: um botão abre uma janela com o triângulo maior e os controles de zoom.
 */

/** Mouse e tela larga. Tela estreita ou de toque usa o zoom dentro do quadro. */
const CONSULTA_COMPUTADOR = '(min-width: 1024px) and (hover: hover) and (pointer: fine)';

/** Celular: tamanho, em px na tela, que os números buscam ao abrir o zoom e no zoom máximo. */
const NUMERO_AO_ABRIR_PX = 15;
const NUMERO_NO_MAXIMO_PX = 28;
/** Janela do computador: até quantas vezes o tamanho inicial dá para ampliar. */
const MAXIMO_NA_JANELA = 4;
const PASSO = 1.3;

const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const useEfeitoDeLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const BOTAO =
  'inline-flex h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-full bg-[#D4AF37]/15 px-3.5 text-xs font-bold text-[#f2ca50] transition-colors hover:bg-[#D4AF37]/25 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#bea5ff]';

function BotoesDeZoom({
  diminuir,
  aumentar,
  noMinimo,
  noMaximo,
}: {
  diminuir: () => void;
  aumentar: () => void;
  noMinimo: boolean;
  noMaximo: boolean;
}) {
  return (
    <>
      <button type="button" className={`${BOTAO} !text-lg`} aria-label="Diminuir o zoom" disabled={noMinimo} onClick={diminuir}>
        −
      </button>
      <button type="button" className={`${BOTAO} !text-lg`} aria-label="Aumentar o zoom" disabled={noMaximo} onClick={aumentar}>
        +
      </button>
    </>
  );
}

/** Ponto do conteúdo (fração de 0 a 1) que deve ficar numa posição do quadro (em px). */
interface Foco {
  fx: number;
  fy: number;
  x: number;
  y: number;
}

/** Calcula que ponto do desenho está sob (clientX, clientY); sem ponto, usa o centro do quadro. */
function focoEm(quadro: HTMLElement, conteudo: HTMLElement, clientX?: number, clientY?: number): Foco {
  const q = quadro.getBoundingClientRect();
  const c = conteudo.getBoundingClientRect();
  const px = clientX ?? q.left + q.width / 2;
  const py = clientY ?? q.top + q.height / 2;
  return {
    fx: entre((px - c.left) / c.width, 0, 1),
    fy: entre((py - c.top) / c.height, 0, 1),
    x: px - q.left,
    y: py - q.top,
  };
}

function rolarAte(quadro: HTMLElement, conteudo: HTMLElement, foco: Foco) {
  // O desenho só tem margem numa direção quando cabe nela, e aí não há o que rolar.
  quadro.scrollLeft = foco.fx * conteudo.offsetWidth - foco.x;
  quadro.scrollTop = foco.fy * conteudo.offsetHeight - foco.y;
}

/** Arrastar com o mouse para mover. No toque, a rolagem do próprio aparelho já faz isso. */
function useArrasteComMouse(ativo: boolean) {
  const ultimo = useRef<{ x: number; y: number } | null>(null);
  const soltar = () => {
    ultimo.current = null;
  };
  return {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!ativo || e.pointerType !== 'mouse') return;
      ultimo.current = { x: e.clientX, y: e.clientY };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!ultimo.current) return;
      e.currentTarget.scrollLeft -= e.clientX - ultimo.current.x;
      e.currentTarget.scrollTop -= e.clientY - ultimo.current.y;
      ultimo.current = { x: e.clientX, y: e.clientY };
    },
    onPointerUp: soltar,
    onPointerCancel: soltar,
  };
}

/** Deixa o desenho crescer além do tamanho original dele. */
const DESENHO_LIVRE = '[&_svg]:!max-w-none [&_.touch-scroll-container]:!overflow-visible';

function ZoomNoQuadro({ children }: { children: React.ReactNode }) {
  const raizRef = useRef<HTMLDivElement>(null);
  const quadroRef = useRef<HTMLDivElement>(null);
  const conteudoRef = useRef<HTMLDivElement>(null);
  const focoRef = useRef<Foco | null>(null);
  const [zoom, setZoom] = useState(1);
  const [alturaBase, setAlturaBase] = useState<number | null>(null);
  const [limites, setLimites] = useState({ abrir: 2.5, maximo: 5 });
  const ampliado = zoom > 1;

  const fechar = useCallback(() => {
    focoRef.current = null;
    setZoom(1);
    setAlturaBase(null);
    if (quadroRef.current) {
      quadroRef.current.scrollLeft = 0;
      quadroRef.current.scrollTop = 0;
    }
  }, []);

  /** Calcula o zoom pelo tamanho que o número tem hoje na tela. */
  const medirLimites = () => {
    const svg = quadroRef.current?.querySelector('svg');
    const larguraDesenho = svg?.viewBox.baseVal.width;
    if (!svg || !larguraDesenho) return limites;
    const numeroPx = (14 * svg.getBoundingClientRect().width) / larguraDesenho;
    const abrir = entre(NUMERO_AO_ABRIR_PX / numeroPx, 1.8, 8);
    return { abrir, maximo: entre(NUMERO_NO_MAXIMO_PX / numeroPx, abrir * PASSO, 14) };
  };

  /** Muda o zoom mantendo parado o ponto escolhido. */
  const aplicar = (alvo: number, maximo: number, clientX?: number, clientY?: number) => {
    const quadro = quadroRef.current;
    const conteudo = conteudoRef.current;
    if (!quadro || !conteudo) return;
    const novo = entre(alvo, 1, maximo);
    if (novo <= 1.01) {
      fechar();
      return;
    }
    focoRef.current = focoEm(quadro, conteudo, clientX, clientY);
    if (!ampliado) setAlturaBase(quadro.getBoundingClientRect().height);
    setZoom(novo);
  };

  const abrir = (clientX?: number, clientY?: number) => {
    const medidos = medirLimites();
    setLimites(medidos);
    // Pelo botão, começa pelo topo do desenho, onde estão o nome e os valores das letras.
    aplicar(medidos.abrir, medidos.maximo, clientX, clientY ?? quadroRef.current?.getBoundingClientRect().top);
  };

  // Antes de pintar o novo tamanho, rola até o ponto escolhido continuar no mesmo lugar.
  useEfeitoDeLayout(() => {
    const quadro = quadroRef.current;
    const conteudo = conteudoRef.current;
    if (quadro && conteudo && focoRef.current && zoom > 1) rolarAte(quadro, conteudo, focoRef.current);
  }, [zoom]);

  useEffect(() => {
    if (!ampliado) return;
    const aoClicar = (e: MouseEvent) => {
      if (!raizRef.current?.contains(e.target as Node)) fechar();
    };
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Esc fecha só o zoom; o painel em volta continua aberto.
      e.preventDefault();
      fechar();
    };
    document.addEventListener('click', aoClicar, true);
    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.removeEventListener('click', aoClicar, true);
      document.removeEventListener('keydown', aoTeclar);
    };
  }, [ampliado, fechar]);

  // Dois dedos. Os ouvintes são nativos e não passivos para o aparelho (inclusive o iPhone) não
  // ampliar a página inteira junto; no máximo uma atualização por quadro de tela.
  const atualRef = useRef({ zoom, limites, medirLimites, aplicar });
  atualRef.current = { zoom, limites, medirLimites, aplicar };
  useEffect(() => {
    const quadro = quadroRef.current;
    if (!quadro) return;
    let inicio: { distancia: number; zoom: number; maximo: number } | null = null;
    let pedido = 0;
    const distancia = (t: TouchList) => Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
    const comecar = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      const atual = atualRef.current;
      const medidos = atual.zoom > 1 ? atual.limites : atual.medirLimites();
      if (atual.zoom <= 1) setLimites(medidos);
      inicio = { distancia: distancia(e.touches), zoom: atual.zoom, maximo: medidos.maximo };
    };
    const mover = (e: TouchEvent) => {
      if (!inicio || e.touches.length !== 2) return;
      e.preventDefault();
      const alvo = inicio.zoom * (distancia(e.touches) / inicio.distancia);
      const x = (e.touches[0]!.clientX + e.touches[1]!.clientX) / 2;
      const y = (e.touches[0]!.clientY + e.touches[1]!.clientY) / 2;
      const { maximo } = inicio;
      cancelAnimationFrame(pedido);
      pedido = requestAnimationFrame(() => atualRef.current.aplicar(alvo, maximo, x, y));
    };
    const terminar = (e: TouchEvent) => {
      if (e.touches.length < 2) inicio = null;
    };
    const semZoomDaPagina = (e: Event) => e.preventDefault();
    quadro.addEventListener('touchstart', comecar, { passive: false });
    quadro.addEventListener('touchmove', mover, { passive: false });
    quadro.addEventListener('touchend', terminar);
    quadro.addEventListener('touchcancel', terminar);
    quadro.addEventListener('gesturestart', semZoomDaPagina);
    return () => {
      cancelAnimationFrame(pedido);
      quadro.removeEventListener('touchstart', comecar);
      quadro.removeEventListener('touchmove', mover);
      quadro.removeEventListener('touchend', terminar);
      quadro.removeEventListener('touchcancel', terminar);
      quadro.removeEventListener('gesturestart', semZoomDaPagina);
    };
  }, []);

  const arraste = useArrasteComMouse(ampliado);

  return (
    <div ref={raizRef} className="w-full min-w-0" data-nm-zoom-triangulo={ampliado ? 'ampliado' : 'normal'}>
      <div
        ref={quadroRef}
        className={`w-full rounded-2xl ${
          ampliado
            ? 'overflow-auto overscroll-contain bg-[#141414] cursor-grab active:cursor-grabbing select-none'
            : 'overflow-hidden cursor-zoom-in'
        }`}
        style={{
          height: ampliado && alturaBase ? alturaBase : undefined,
          // Sem o zoom do navegador aqui: os dois dedos ampliam só o triângulo.
          touchAction: ampliado ? 'pan-x pan-y' : 'pan-y',
        }}
        onClick={ampliado ? undefined : (e) => abrir(e.clientX, e.clientY)}
        {...arraste}
      >
        <div ref={conteudoRef} className={ampliado ? DESENHO_LIVRE : undefined} style={{ width: `${zoom * 100}%` }}>
          {children}
        </div>
      </div>

      {/* A linha de controles existe nos dois estados, para nada em volta se mexer. */}
      <div className="mt-2 flex min-h-11 items-center justify-between gap-2">
        <p className="nm-caption min-w-0 text-[#e5e2e1]/60">
          {ampliado ? 'Toque fora para voltar.' : 'Toque para ampliar.'}
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          {ampliado ? (
            <>
              <BotoesDeZoom
                diminuir={() => aplicar(zoom / PASSO, limites.maximo)}
                aumentar={() => aplicar(zoom * PASSO, limites.maximo)}
                noMinimo={false}
                noMaximo={zoom >= limites.maximo - 0.01}
              />
              <button type="button" className={BOTAO} onClick={fechar}>
                Fechar
              </button>
            </>
          ) : (
            <button type="button" className={BOTAO} aria-label="Ampliar o triângulo" onClick={() => abrir()}>
              Ampliar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Conteúdo da janela do computador. Zoom 1 = triângulo inteiro, no maior tamanho que cabe. */
function TrianguloNaJanela({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: React.ReactNode }) {
  const quadroRef = useRef<HTMLDivElement>(null);
  const conteudoRef = useRef<HTMLDivElement>(null);
  const fecharRef = useRef<HTMLButtonElement>(null);
  const focoRef = useRef<Foco | null>(null);
  const [zoom, setZoom] = useState(1);
  const [larguraInteira, setLarguraInteira] = useState<number | null>(null);

  useEffect(() => {
    fecharRef.current?.focus();
  }, []);

  useEfeitoDeLayout(() => {
    const quadro = quadroRef.current;
    if (!quadro || typeof ResizeObserver === 'undefined') return;
    const medir = () => {
      const caixa = quadro.querySelector('svg')?.viewBox.baseVal;
      if (!caixa?.width || !caixa.height) return;
      // Cabe na largura e na altura da janela; a folga cobre o respiro do desenho.
      setLarguraInteira(
        Math.floor(Math.min(quadro.offsetWidth - 16, ((quadro.offsetHeight - 24) * caixa.width) / caixa.height)),
      );
    };
    medir();
    const observer = new ResizeObserver(medir);
    observer.observe(quadro);
    return () => observer.disconnect();
  }, []);

  useEfeitoDeLayout(() => {
    const quadro = quadroRef.current;
    const conteudo = conteudoRef.current;
    if (quadro && conteudo && focoRef.current) rolarAte(quadro, conteudo, focoRef.current);
  }, [zoom]);

  const aplicar = (alvo: number) => {
    if (quadroRef.current && conteudoRef.current) focoRef.current = focoEm(quadroRef.current, conteudoRef.current);
    setZoom(entre(alvo, 1, MAXIMO_NA_JANELA));
  };
  const arraste = useArrasteComMouse(zoom > 1);

  return (
    <div className="flex h-[calc(92vh-3rem)] flex-col gap-4 text-left">
      <div className="flex items-center justify-between gap-4">
        <h3 className="min-w-0 truncate font-cinzel text-lg font-bold text-[#e5e2e1]">{titulo}</h3>
        <div className="flex shrink-0 items-center gap-2">
          <BotoesDeZoom
            diminuir={() => aplicar(zoom / PASSO)}
            aumentar={() => aplicar(zoom * PASSO)}
            noMinimo={zoom <= 1.001}
            noMaximo={zoom >= MAXIMO_NA_JANELA - 0.001}
          />
          <button ref={fecharRef} type="button" className={BOTAO} onClick={fechar}>
            Fechar
          </button>
        </div>
      </div>
      <div
        ref={quadroRef}
        data-nm-janela-quadro=""
        className={`flex min-h-0 flex-1 overflow-auto overscroll-contain rounded-2xl bg-[#141414] select-none ${
          zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
        {...arraste}
      >
        {/* m-auto centraliza quando cabe e não corta o começo quando passa do tamanho. */}
        <div
          ref={conteudoRef}
          className={`m-auto shrink-0 ${DESENHO_LIVRE}`}
          style={{ width: larguraInteira ? larguraInteira * zoom : '100%' }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function ZoomEmJanela({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  const [aberta, setAberta] = useState(false);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const fechar = useCallback(() => {
    setAberta(false);
    botaoRef.current?.focus();
  }, []);

  return (
    <div className="w-full min-w-0" data-nm-zoom-triangulo="janela">
      <div className="w-full overflow-hidden">{children}</div>
      <div className="mt-2 flex justify-center">
        <button ref={botaoRef} type="button" className={BOTAO} aria-haspopup="dialog" onClick={() => setAberta(true)}>
          Ampliar triângulo
        </button>
      </div>
      {aberta &&
        // No corpo da página: o painel em volta não corta nem desloca a janela.
        createPortal(
          <Modal open onClose={fechar} className="!max-w-[min(1200px,94vw)]">
            <TrianguloNaJanela titulo={titulo} fechar={fechar}>
              {children}
            </TrianguloNaJanela>
          </Modal>,
          document.body,
        )}
    </div>
  );
}

export function ZoomTriangulo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  // No servidor e na primeira renderização vale o zoom do quadro, para a hidratação coincidir.
  const [computador, setComputador] = useState(false);
  useEffect(() => {
    const consulta = window.matchMedia(CONSULTA_COMPUTADOR);
    const atualizar = () => setComputador(consulta.matches);
    atualizar();
    consulta.addEventListener('change', atualizar);
    return () => consulta.removeEventListener('change', atualizar);
  }, []);

  return computador ? <ZoomEmJanela titulo={titulo}>{children}</ZoomEmJanela> : <ZoomNoQuadro>{children}</ZoomNoQuadro>;
}
