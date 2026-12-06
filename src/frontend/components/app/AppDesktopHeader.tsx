import React, { useEffect, type ReactNode } from 'react';
import { CHAT_SESSION_CHANGED_EVENT, syncAnaliseCtaLabels } from './chat/chat-session-storage.js';
import AvatarMenu from './AvatarMenu.js';
import { useDesktopHeaderSnapshot } from '../../lib/desktop-header-store.js';
import { getScoreTierVisual } from '../landing/ProductResultFrame.js';

export interface AppDesktopHeaderProps {
  nome: string;
  isAdmin?: boolean;
  logoAlignLeft?: boolean;
  variant?: 'app' | 'ops';
  homeHref?: string;
  email?: string;
  siteHref?: string;
  children?: ReactNode;
}

export function AppDesktopHeader({
  nome,
  isAdmin,
  logoAlignLeft = false,
  variant = 'app',
  homeHref = '/app',
  email,
  siteHref,
  children,
}: AppDesktopHeaderProps) {
  const isOps = variant === 'ops';

  useEffect(() => {
    if (isOps) return;
    const sync = () => syncAnaliseCtaLabels();
    sync();
    window.addEventListener(CHAT_SESSION_CHANGED_EVENT, sync);
    document.addEventListener('astro:page-load', sync);
    return () => {
      window.removeEventListener(CHAT_SESSION_CHANGED_EVENT, sync);
      document.removeEventListener('astro:page-load', sync);
    };
  }, [isOps]);
  const snapshot = useDesktopHeaderSnapshot();
  const hasProgress = !isOps && Boolean(snapshot.progress);
  const isLogoLeft = Boolean(logoAlignLeft || hasProgress);

  const percent = snapshot.progress
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(
            (snapshot.progress.currentStep / Math.max(snapshot.progress.totalSteps, 1)) * 100
          )
        )
      )
    : 0;

  const displayPercent = percent === 0 ? 0 : Math.max(5, percent);
  const visual = getScoreTierVisual(displayPercent);

  return (
    <header className="app-fixed-header fixed top-0 right-0 left-0 lg:left-20 z-40 hidden h-14 border-b border-[#D4AF37]/15 bg-[#111111]/95 backdrop-blur-md lg:flex lg:items-center px-4 lg:px-5">
      <div className="relative flex w-full h-full items-center justify-between min-w-0">
        {/* Logotipo do Nome Magnético posicionado na esquerda na entrevista ou centralizado nas demais telas */}
        <a
          href={homeHref}
          className={`absolute top-1/2 -translate-y-1/2 flex items-center z-20 transition-opacity duration-200 hover:opacity-85 ${
            isLogoLeft ? 'left-4 md:left-5 translate-x-0' : 'left-1/2 -translate-x-1/2'
          }`}
          aria-label={isOps ? 'Ir para o painel' : 'Ir para Dashboard'}
        >
          <img
            src="/logo-nm-header.svg"
            alt="Nome Magnético"
            className="h-8 md:h-9 w-auto select-none"
          />
        </a>

        {/* Espaçador à esquerda que reserva espaço para o logo quando alinhado à esquerda */}
        <div
          className="shrink-0 pointer-events-none"
          style={{ width: isLogoLeft ? '185px' : '0px' }}
          aria-hidden="true"
        />

        {/* Barra de Progresso auto-ajustável (flex-1) */}
        <div className="flex-1 min-w-0 flex items-center justify-center px-2 md:px-4">
          <div
            className={`w-full max-w-2xl flex items-center gap-3 rounded-full bg-[#131313] border border-[#D4AF37]/25 px-3 sm:px-4 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-all duration-500 ease-out ${
              hasProgress
                ? 'opacity-100 scale-100 translate-y-0'
                : 'opacity-0 scale-95 pointer-events-none -translate-y-2'
            }`}
            style={{ display: hasProgress ? 'flex' : 'none' }}
          >
            <span
              className="shrink-0 text-xs sm:text-sm font-semibold tabular-nums w-9 sm:w-10 text-right"
              style={{ color: visual.text }}
              aria-live="polite"
            >
              {percent}%
            </span>
            <div
              className="h-2.5 sm:h-3 min-w-0 flex-1 rounded-full bg-white/10 overflow-hidden"
              role="progressbar"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progresso da análise"
            >
              <div
                className={`h-full rounded-full bg-gradient-to-r ${visual.barGradient} transition-all duration-500 ease-out`}
                style={{ width: `${percent === 0 ? 0 : Math.max(displayPercent, 2)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Bloco à direita: Ações acumuladas lado a lado e Avatar encostado na borda */}
        <div className="shrink-0 flex items-center gap-2.5 md:gap-3 z-20">
          {children ? <div className="flex items-center gap-2">{children}</div> : null}
          {!isOps && snapshot.actions ? (
            <div className="flex items-center gap-2">{snapshot.actions}</div>
          ) : null}
          <div className="flex items-center">
            <AvatarMenu nome={nome} isAdmin={isAdmin} variant={variant} email={email} siteHref={siteHref} />
          </div>
        </div>
      </div>
    </header>
  );
}

export default AppDesktopHeader;
