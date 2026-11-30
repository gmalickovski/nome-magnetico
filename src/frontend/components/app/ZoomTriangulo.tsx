import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from '../ui/Modal';

/**
 * Zoom do triângulo. Quanto maior o nome, menores os números no desenho; o desenho não muda, quem
 * lê amplia.
 * - Toque: pinça com dois dedos dentro do próprio quadro, sem botão nem texto. Em repouso a tela é a
 *   mesma de sempre; ampliado, o quadro mantém o tamanho. Pinça de volta ou toque fora desfaz.
 * - Computador (mouse): um ícone sutil abre uma janela com o triângulo maior, − e +.
 */

/** Aparelho com mouse. Nos demais não há botão: só os gestos. */
const CONSULTA_COMPUTADOR = '(hover: hover) and (pointer: fine)';

/** Tamanho, em px na tela, que os números alcançam no zoom máximo dentro do quadro. */
const NUMERO_NO_MAXIMO_PX = 28;
/** Janela do computador: até quantas vezes o tamanho inicial dá para ampliar. */
const MAXIMO_NA_JANELA = 6;
const PASSO = 1.3;
/** Janela do computador: quanto cada seta do teclado desloca o desenho, em px. */
const PASSO_DAS_SETAS = 80;
const SETAS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const useEfeitoDeLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const ICONE =
  'inline-flex h-10 w-10 items-center justify-center rounded-full text-[#e5e2e1]/50 transition-colors hover:bg-white/5 hover:text-[#f2ca50] disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[#e5e2e1]/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#bea5ff]';

const DESENHOS = {
  ampliar: 'M15 4h5v5M20 4l-6 6M9 20H4v-5M4 20l6-6',
  ajustar: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  menos: 'M5 12h14',
  mais: 'M5 12h14M12 5v14',
  fechar: 'M6 6l12 12M18 6L6 18',
};

const BotaoIcone = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { rotulo: string; icone: keyof typeof DESENHOS }
>(function BotaoIcone({ rotulo, icone, className = '', ...props }, ref) {
  return (
    <button ref={ref} type="button" className={`${ICONE} ${className}`} aria-label={rotulo} title={rotulo} {...props}>
      <svg
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={DESENHOS[icone]} />
      </svg>
    </button>
  );
});

/** Ponto do conteúdo (fração de 0 a 1) que deve ficar numa posição do quadro (em px). */
interface Foco {
  fx: number;
  fy: number;
  x: number;
  y: number;
}

/** Calcula que ponto do desenho está sob (clientX, clientY); sem ponto, usa o centro do quadro. */
function focoEm(quadro: Element, conteudo: Element, clientX?: number, clientY?: number): Foco {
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
      if (!ativo || e.pointerType !== 'mouse' || e.button !== 0) return;
      // Sem isto o navegador tenta selecionar ou arrastar o próprio desenho.
      e.preventDefault();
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

interface Gesto {
  zoom: number;
  /** Zoom máximo, medido no começo do gesto. */
  limite: () => number;
  aplicar: (alvo: number, maximo: number, clientX: number, clientY: number) => void;
}

/**
 * Pinça com dois dedos no quadro. Os ouvintes são nativos e não passivos para o aparelho (inclusive
 * o iPhone) não ampliar a página inteira junto; no máximo uma atualização por quadro de tela.
 */
function usePinca(quadroRef: React.RefObject<HTMLDivElement | null>, gesto: Gesto) {
  const atualRef = useRef(gesto);
  atualRef.current = gesto;
  useEffect(() => {
    const quadro = quadroRef.current;
    if (!quadro) return;
    let inicio: { distancia: number; zoom: number; maximo: number } | null = null;
    let pedido = 0;
    const distancia = (t: TouchList) => Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
    const comecar = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      inicio = { distancia: distancia(e.touches), zoom: atualRef.current.zoom, maximo: atualRef.current.limite() };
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
  }, [quadroRef]);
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

  /** Último zoom pedido; a roda manda vários eventos antes de a tela redesenhar. */
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const aplicar = (alvo: number, clientX?: number, clientY?: number) => {
    const novo = entre(alvo, 1, MAXIMO_NA_JANELA);
    if (novo === zoomRef.current) return;
    if (quadroRef.current && conteudoRef.current) {
      focoRef.current = focoEm(quadroRef.current, conteudoRef.current, clientX, clientY);
    }
    zoomRef.current = novo;
    setZoom(novo);
  };
  const ajustar = () => aplicar(1);

  // Tela de toque: a mesma pinça do celular.
  usePinca(quadroRef, { zoom, limite: () => MAXIMO_NA_JANELA, aplicar: (alvo, _maximo, x, y) => aplicar(alvo, x, y) });

  // Roda do mouse e teclado, com o cursor em qualquer ponto da janela.
  const raizRef = useRef<HTMLDivElement>(null);
  const controlesRef = useRef({ aplicar, ajustar });
  controlesRef.current = { aplicar, ajustar };
  useEffect(() => {
    const janela = raizRef.current?.closest('[data-nm-modal="true"]') as HTMLElement | null;
    if (!janela) return;
    const aoRodar = (e: WheelEvent) => {
      e.preventDefault();
      // Fora da janela, no fundo escuro, a roda não faz nada.
      if (e.target === janela.firstElementChild) return;
      const emPx = e.deltaY * (e.deltaMode === 1 ? 33 : 1);
      // A pinça do touchpad chega como roda com Ctrl, em passos bem menores.
      const fator = Math.exp(-entre(emPx, -100, 100) * (e.ctrlKey ? 0.01 : 0.0018));
      const quadro = quadroRef.current?.getBoundingClientRect();
      if (!quadro) return;
      controlesRef.current.aplicar(
        zoomRef.current * fator,
        entre(e.clientX, quadro.left, quadro.right),
        entre(e.clientY, quadro.top, quadro.bottom),
      );
    };
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const quadro = quadroRef.current;
      const seta = SETAS[e.key];
      if (e.key === '+' || e.key === '=') controlesRef.current.aplicar(zoomRef.current * PASSO);
      else if (e.key === '-') controlesRef.current.aplicar(zoomRef.current / PASSO);
      else if (e.key === '0') controlesRef.current.ajustar();
      else if (seta && quadro) quadro.scrollBy(seta[0] * PASSO_DAS_SETAS, seta[1] * PASSO_DAS_SETAS);
      else return;
      e.preventDefault();
    };
    janela.addEventListener('wheel', aoRodar, { passive: false });
    window.addEventListener('keydown', aoTeclar);
    return () => {
      janela.removeEventListener('wheel', aoRodar);
      window.removeEventListener('keydown', aoTeclar);
    };
  }, []);

  const arraste = useArrasteComMouse(zoom > 1);

  return (
    <div ref={raizRef} className="flex h-[calc(92vh-3rem)] flex-col gap-4 text-left">
      <div className="flex items-center justify-between gap-4">
        <h3 className="min-w-0 truncate font-cinzel text-lg font-bold text-[#e5e2e1]">{titulo}</h3>
        <div className="flex shrink-0 items-center gap-1">
          <BotaoIcone rotulo="Diminuir o zoom" icone="menos" disabled={zoom <= 1.001} onClick={() => aplicar(zoom / PASSO)} />
          <BotaoIcone
            rotulo="Aumentar o zoom"
            icone="mais"
            disabled={zoom >= MAXIMO_NA_JANELA - 0.001}
            onClick={() => aplicar(zoom * PASSO)}
          />
          <BotaoIcone rotulo="Ajustar à janela" icone="ajustar" disabled={zoom <= 1.001} onClick={ajustar} />
          <BotaoIcone ref={fecharRef} rotulo="Fechar" icone="fechar" onClick={fechar} />
        </div>
      </div>
      <div
        ref={quadroRef}
        data-nm-janela-quadro=""
        // Sem barras de rolagem: move-se arrastando, como num visualizador de imagem.
        className={`flex min-h-0 flex-1 overflow-auto overscroll-contain rounded-2xl bg-[#141414] select-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
        }`}
        style={{ touchAction: 'pan-x pan-y' }}
        // Duplo clique aproxima no ponto clicado; no máximo, volta a mostrar o triângulo inteiro.
        onDoubleClick={(e) =>
          zoom >= MAXIMO_NA_JANELA - 0.001 ? ajustar() : aplicar(zoom * PASSO * PASSO, e.clientX, e.clientY)
        }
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

export function ZoomTriangulo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  const raizRef = useRef<HTMLDivElement>(null);
  const quadroRef = useRef<HTMLDivElement>(null);
  const conteudoRef = useRef<HTMLDivElement>(null);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const focoRef = useRef<Foco | null>(null);
  const maximoRef = useRef(5);
  /** Tamanho do quadro e do desenho em repouso, medidos quando o zoom começa. */
  const [base, setBase] = useState<{ largura: number; altura: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [aberta, setAberta] = useState(false);
  // No servidor e na primeira renderização não há botão, para a hidratação coincidir.
  const [computador, setComputador] = useState(false);
  const ampliado = zoom > 1 && base !== null;

  useEffect(() => {
    const consulta = window.matchMedia(CONSULTA_COMPUTADOR);
    const atualizar = () => setComputador(consulta.matches);
    atualizar();
    consulta.addEventListener('change', atualizar);
    return () => consulta.removeEventListener('change', atualizar);
  }, []);

  const voltar = useCallback(() => {
    focoRef.current = null;
    setZoom(1);
    setBase(null);
    if (quadroRef.current) {
      quadroRef.current.scrollLeft = 0;
      quadroRef.current.scrollTop = 0;
    }
  }, []);

  /** Calcula o zoom máximo pelo tamanho que o número tem em repouso. */
  const limite = () => {
    if (ampliado) return maximoRef.current;
    const svg = quadroRef.current?.querySelector('svg');
    const larguraDesenho = svg?.viewBox.baseVal.width;
    if (!svg || !larguraDesenho) return maximoRef.current;
    const numeroPx = (14 * svg.getBoundingClientRect().width) / larguraDesenho;
    maximoRef.current = entre(NUMERO_NO_MAXIMO_PX / numeroPx, 2.5, 14);
    return maximoRef.current;
  };

  /** Muda o zoom mantendo parado o ponto entre os dois dedos. */
  const aplicar = (alvo: number, maximo: number, clientX: number, clientY: number) => {
    const quadro = quadroRef.current;
    const conteudo = conteudoRef.current;
    const svg = quadro?.querySelector('svg');
    if (!quadro || !conteudo || !svg) return;
    const novo = entre(alvo, 1, maximo);
    if (novo <= 1.01) {
      voltar();
      return;
    }
    // Em repouso o foco é medido no próprio desenho, que passa a ocupar todo o conteúdo.
    focoRef.current = focoEm(quadro, ampliado ? conteudo : svg, clientX, clientY);
    if (!ampliado) {
      setBase({ largura: svg.getBoundingClientRect().width, altura: quadro.getBoundingClientRect().height });
    }
    setZoom(novo);
  };

  usePinca(quadroRef, { zoom, limite, aplicar });

  // Antes de pintar o novo tamanho, rola até o ponto escolhido continuar no mesmo lugar.
  useEfeitoDeLayout(() => {
    const quadro = quadroRef.current;
    const conteudo = conteudoRef.current;
    if (quadro && conteudo && focoRef.current && zoom > 1) rolarAte(quadro, conteudo, focoRef.current);
  }, [zoom]);

  useEffect(() => {
    if (!ampliado) return;
    const aoClicar = (e: MouseEvent) => {
      if (!raizRef.current?.contains(e.target as Node)) voltar();
    };
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Esc desfaz só o zoom; o painel em volta continua aberto.
      e.preventDefault();
      voltar();
    };
    document.addEventListener('click', aoClicar, true);
    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.removeEventListener('click', aoClicar, true);
      document.removeEventListener('keydown', aoTeclar);
    };
  }, [ampliado, voltar]);

  const fecharJanela = useCallback(() => {
    setAberta(false);
    botaoRef.current?.focus();
  }, []);

  return (
    <div ref={raizRef} className="relative w-full min-w-0" data-nm-zoom-triangulo={ampliado ? 'ampliado' : 'normal'}>
      <div
        ref={quadroRef}
        className={ampliado ? 'overflow-auto overscroll-contain' : undefined}
        // Um dedo rola como sempre; dois dedos ampliam só o triângulo, não a página.
        style={{ height: ampliado ? base.altura : undefined, touchAction: 'pan-x pan-y' }}
      >
        <div
          ref={conteudoRef}
          className={ampliado ? `mx-auto ${DESENHO_LIVRE}` : undefined}
          style={ampliado ? { width: base.largura * zoom } : undefined}
        >
          {children}
        </div>
      </div>

      {computador && (
        // No canto de baixo, que o triângulo invertido deixa vazio: não muda a disposição de nada.
        <BotaoIcone
          ref={botaoRef}
          rotulo="Ampliar o triângulo"
          icone="ampliar"
          className="absolute bottom-1 right-0"
          aria-haspopup="dialog"
          onClick={() => {
            voltar();
            setAberta(true);
          }}
        />
      )}
      {aberta &&
        // No corpo da página: o painel em volta não corta nem desloca a janela.
        createPortal(
          <Modal open onClose={fecharJanela} className="!max-w-[min(1200px,94vw)]">
            <TrianguloNaJanela titulo={titulo} fechar={fecharJanela}>
              {children}
            </TrianguloNaJanela>
          </Modal>,
          document.body,
        )}
    </div>
  );
}
