import React, { useEffect, useRef, useState } from 'react';
import AvatarMenu from './AvatarMenu.js';
import { CHAT_SESSION_CHANGED_EVENT, hasUnfinishedChatSession } from './chat/chat-session-storage.js';

const CLASSE_BOTAO_ESCRITO =
  'inline-flex h-8 items-center whitespace-nowrap rounded-full px-4 text-xs font-bold uppercase tracking-wider';

export interface AppMobileHeaderProps {
  nome: string;
  isAdmin: boolean;
  userId?: string;
  showAnalysisCta?: boolean;
  variant?: 'app' | 'ops';
  homeHref?: string;
  email?: string;
  siteHref?: string;
}

/** Folga mínima, em px, entre o logo e o botão escrito. */
const FOLGA_ATE_O_LOGO = 8;

/** Compact visual avatar with a 44px touch target, centered brand and action. */
export default function AppMobileHeader({
  nome,
  isAdmin,
  userId,
  showAnalysisCta = false,
  variant = 'app',
  homeHref = '/app',
  email,
  siteHref,
}: AppMobileHeaderProps) {
  const isOps = variant === 'ops';
  const effectiveShowCta = !isOps && showAnalysisCta;
  const [hasUnfinishedSession, setHasUnfinishedSession] = useState(false);
  useEffect(() => {
    if (isOps) return;
    const sync = () => setHasUnfinishedSession(Boolean(userId && hasUnfinishedChatSession(userId)));
    sync();
    window.addEventListener('pageshow', sync);
    window.addEventListener('focus', sync);
    window.addEventListener('storage', sync);
    window.addEventListener(CHAT_SESSION_CHANGED_EVENT, sync);
    document.addEventListener('astro:page-load', sync);
    return () => {
      window.removeEventListener('pageshow', sync);
      window.removeEventListener('focus', sync);
      window.removeEventListener('storage', sync);
      window.removeEventListener(CHAT_SESSION_CHANGED_EVENT, sync);
      document.removeEventListener('astro:page-load', sync);
    };
  }, [isOps, userId, effectiveShowCta]);

  // O botão escrito (igual ao do computador) tem prioridade. Só vira círculo com ícone quando não
  // cabe, sem quebrar o texto, entre o logo centralizado e a borda direita.
  const textoCta = hasUnfinishedSession ? 'Retomar Análise' : '+ Nova Análise';
  const colunaRef = useRef<HTMLDivElement>(null);
  const medidaRef = useRef<HTMLSpanElement>(null);
  const [cabeTexto, setCabeTexto] = useState(false);
  useEffect(() => {
    if (!effectiveShowCta) return;
    const coluna = colunaRef.current;
    const medida = medidaRef.current;
    if (!coluna || !medida || typeof ResizeObserver === 'undefined') return;
    const medir = () => {
      if (!coluna.clientWidth) return;
      setCabeTexto(medida.offsetWidth + FOLGA_ATE_O_LOGO <= coluna.clientWidth);
    };
    medir();
    void document.fonts?.ready.then(medir);
    const observer = new ResizeObserver(medir);
    observer.observe(coluna);
    return () => observer.disconnect();
  }, [textoCta, effectiveShowCta]);

  return (
    <header className="lg:hidden sticky top-0 z-40 h-[52px] nm-chat-compact-header border-b border-[#D4AF37]/20 bg-[#111111]/80 backdrop-blur-md">
      <div className="mx-auto grid h-full max-w-[1440px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 px-3">
        <div className="justify-self-start">
          <AvatarMenu nome={nome} isAdmin={isAdmin} variant={variant} email={email} siteHref={siteHref} />
        </div>
        <a
          href={homeHref}
          aria-label={isOps ? 'Ir para o painel' : 'Ir para o início'}
          className="flex min-h-11 items-center justify-center transition-opacity hover:opacity-80"
        >
          <img src="/logo-nm-header.svg" alt="Nome Magnético" className="h-9 w-auto max-w-[56vw] object-contain" />
        </a>
        <div ref={colunaRef} className="relative flex min-w-0 w-full justify-end">
          {effectiveShowCta && userId && (
            // Régua invisível com a largura real do botão escrito.
            <span
              ref={medidaRef}
              aria-hidden="true"
              className={`pointer-events-none invisible absolute right-0 top-0 ${CLASSE_BOTAO_ESCRITO}`}
            >
              {textoCta}
            </span>
          )}
          {effectiveShowCta && userId && (
            <a href="/app/analise/nome-social" data-nm-mobile-header-cta="analise"
              aria-label={hasUnfinishedSession ? 'Retomar análise' : 'Nova análise'}
              title={hasUnfinishedSession ? 'Retomar análise' : 'Nova análise'}
              className="inline-flex h-11 min-w-11 items-center justify-end rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#bea5ff]">
              {cabeTexto ? (
                <span className={`${CLASSE_BOTAO_ESCRITO} bg-[#D4AF37] text-[#131313] transition-colors duration-300 hover:bg-[#f2ca50]`}>
                  {textoCta}
                </span>
              ) : (
              // Só o ícone: círculo do mesmo tamanho do avatar, dentro da área de toque de 44px.
              <span className="flex h-11 w-11 items-center justify-center">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D4AF37] text-[#131313] transition-colors duration-300 hover:bg-[#f2ca50]">
              {/* DEV-317: mesma folha (família Lucide do sistema); "+" para nova, seta para retomar. */}
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
                <path d="M14 2v4a2 2 0 0 0 2 2h4" />
                {hasUnfinishedSession ? (
                  <>
                    <path d="M8 14h7" />
                    <path d="m12.5 11 3 3-3 3" />
                  </>
                ) : (
                  <>
                    <path d="M12 11v6" />
                    <path d="M9 14h6" />
                  </>
                )}
              </svg>
              </span>
              </span>
              )}
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
