import React, { useState, useEffect, useRef } from 'react';

const PREVIEWS = [
  { href: '/mapa-magnetico', label: 'Mapa Magnético' },
  { href: '/meu-ciclo', label: 'Meu Ciclo' },
] as const;

const NICHE_NAV_LINKS = [
  { href: '/#para-quem-e', label: 'Ver os três caminhos' },
  { href: '/nome-social', label: 'Meu nome atual' },
  { href: '/nome-artistico', label: 'Nome Artístico' },
  { href: '/nome-bebe', label: 'Nome do Bebê' },
] as const;

export function LandingHeader({ isLoggedIn = false, preview = false, analysisHref = '/app' }: {
  isLoggedIn?: boolean;
  analysisHref?: string;
  preview?: boolean;
} = {}) {
  const loginHref = isLoggedIn ? '/app' : '/auth/login';
  const loginLabel = isLoggedIn ? 'Minha conta' : 'Entrar';
  const primaryHref = isLoggedIn ? analysisHref : preview ? '/analise-gratuita' : '/auth/cadastro';
  const primaryLabel = isLoggedIn ? 'Abrir análise' : preview ? 'Começar grátis' : 'Começar Agora';
  const primaryCtaId = isLoggedIn ? 'abrir_analise' : preview ? 'analise_gratis' : 'comecar';
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [nomeMenuOpen, setNomeMenuOpen] = useState(false);
  const [currentPath, setCurrentPath] = useState('');
  const [compact, setCompact] = useState<boolean | null>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<HTMLAnchorElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const nomeDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCurrentPath(window.location.pathname);
  }, []);

  useEffect(() => {
    if (!nomeMenuOpen && !menuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (nomeDropdownRef.current && !nomeDropdownRef.current.contains(event.target as Node)) {
        setNomeMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (menuOpen) toggleRef.current?.focus();
      else nomeDropdownRef.current?.querySelector('button')?.focus();
      setMenuOpen(false);
      setNomeMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [nomeMenuOpen, menuOpen]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const row = rowRef.current;
    const logo = logoRef.current;
    const nav = navRef.current;
    const actions = actionsRef.current;
    if (!row || !logo || !nav || !actions) return;

    const measure = () => {
      const prevNav = nav.className;
      const prevActions = actions.className;
      nav.className =
        'flex items-center gap-4 xl:gap-6 whitespace-nowrap absolute w-max invisible pointer-events-none';
      actions.className =
        'flex items-center gap-3 whitespace-nowrap absolute w-max invisible pointer-events-none';
      const navWidth = nav.scrollWidth;
      const actionsWidth = actions.scrollWidth;
      nav.className = prevNav;
      actions.className = prevActions;
      const styles = getComputedStyle(row);
      const pad = parseFloat(styles.paddingLeft) + parseFloat(styles.paddingRight);
      const available = row.clientWidth - pad;
      const logoWidth = logo.getBoundingClientRect().width;
      const maxSide = Math.max(logoWidth, actionsWidth);
      const fits = navWidth + maxSide * 2 + 32 <= available;
      setCompact(!fits);
      if (fits) setMenuOpen(false);
    };

    const observer = new ResizeObserver(measure);
    observer.observe(row);
    observer.observe(nav);
    observer.observe(actions);
    measure();
    return () => observer.disconnect();
  }, []);

  const desktopNavClass =
    compact === null
      ? 'hidden min-[1200px]:flex items-center justify-center gap-4 xl:gap-6 whitespace-nowrap shrink-0'
      : compact
        ? 'absolute w-max invisible pointer-events-none flex items-center gap-4 xl:gap-6 whitespace-nowrap'
        : 'flex items-center justify-center gap-4 xl:gap-6 whitespace-nowrap shrink-0';

  const desktopActionsClass =
    compact === null
      ? 'hidden min-[1200px]:flex items-center justify-end gap-3 whitespace-nowrap shrink-0'
      : compact
        ? 'absolute w-max invisible pointer-events-none flex items-center gap-3 whitespace-nowrap'
        : 'flex items-center justify-end gap-3 whitespace-nowrap shrink-0';

  const menuButtonClass =
    compact === null ? 'min-[1200px]:hidden' : compact ? '' : 'hidden';

  function navLink(href: string): string {
    const active = currentPath === href || (href !== '/' && currentPath.startsWith(href + '/'));
    const base = 'relative transition-colors text-sm after:absolute after:bottom-0 after:left-0 after:h-px after:bg-[#D4AF37] after:transition-[width] after:duration-300';
    return active
      ? `${base} text-[#D4AF37] after:w-full`
      : `${base} text-gray-400 hover:text-[#D4AF37] after:w-0 hover:after:w-full`;
  }

  const isNicheRoute = NICHE_NAV_LINKS.some(
    (item) => currentPath === item.href || currentPath.startsWith(item.href + '/'),
  );

  function mobileLink(href: string): string {
    const active = currentPath === href || (href !== '/' && currentPath.startsWith(href + '/'));
    return `block py-2.5 text-sm transition-colors ${active ? 'text-[#D4AF37] font-medium' : 'text-gray-400 hover:text-[#D4AF37]'}`;
  }

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 flex max-h-dvh flex-col transition-colors [&_:focus-visible]:outline [&_:focus-visible]:outline-[#E8C84A] [&_:focus-visible]:outline-offset-2 duration-300 border-b ${
        scrolled
          ? `bg-[#111111] backdrop-blur-md ${menuOpen ? 'border-transparent' : 'border-[#D4AF37]/20'}`
          : preview ? 'bg-dark-deeper border-transparent' : 'bg-transparent border-transparent'
      }`}
    >
      <div ref={rowRef} className={`w-full shrink-0 max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-10 lg:px-12 flex items-center justify-between ${scrolled ? 'py-3' : 'py-4 sm:py-5'}`}>
        {/* Coluna Esquerda: Logo permanece no mesmo lugar */}
        <div className="flex-1 flex items-center justify-start">
          <a ref={logoRef} href="/" className="hover:opacity-80 transition-opacity shrink-0">
            <img src="/logo-nm-header.svg" alt="Nome Magnético" className="block h-9 sm:h-10 md:h-11 w-auto max-w-none aspect-[2447/500]" />
          </a>
        </div>

        {/* Coluna Central: Textos do menu centralizados no header */}
        <nav ref={navRef} className={desktopNavClass} aria-hidden={compact === true}>
          <a href="/analise-gratuita" className={`${navLink('/analise-gratuita')} whitespace-nowrap shrink-0`}>
            Análise Gratuita
          </a>

          <div ref={nomeDropdownRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setNomeMenuOpen((prev) => !prev)}
              aria-expanded={nomeMenuOpen}
              aria-haspopup="menu"
              className={`relative inline-flex items-center gap-1.5 transition-colors text-sm whitespace-nowrap cursor-pointer ${
                isNicheRoute || nomeMenuOpen
                  ? 'text-[#D4AF37]'
                  : 'text-gray-400 hover:text-[#D4AF37]'
              }`}
            >
              <span>Harmonização</span>
              <svg
                className={`w-3.5 h-3.5 motion-safe:transition-transform duration-200 ${nomeMenuOpen ? 'rotate-180' : ''}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {nomeMenuOpen && (
              <div
                role="menu"
                aria-label="Caminhos de Harmonização"
                className="absolute left-0 top-full mt-3 w-52 rounded-2xl bg-[#19191c]/95 backdrop-blur-xl p-2 shadow-overlay ring-1 ring-white/10 z-50"
              >
                {NICHE_NAV_LINKS.map((item) => {
                  const active = currentPath === item.href || currentPath.startsWith(item.href + '/');
                  return (
                    <a
                      key={item.href}
                      href={item.href}
                      role="menuitem"
                      onClick={() => setNomeMenuOpen(false)}
                      className={`block rounded-xl px-3.5 py-2.5 text-sm transition-colors ${
                        active
                          ? 'bg-[#D4AF37]/15 text-[#f2ca50] font-medium'
                          : 'text-[#e5e2e1] hover:bg-white/5 hover:text-[#f2ca50]'
                      }`}
                    >
                      {item.label}
                    </a>
                  );
                })}
              </div>
            )}
          </div>

          {PREVIEWS.map(({ href, label }) => (
            <a key={href} href={href} className={navLink(href)}>{label}</a>
          ))}
          <a href="/precos" className={`${navLink('/precos')} whitespace-nowrap shrink-0`}>
            Preços
          </a>
          <a href="/blog" className={`${navLink('/blog')} whitespace-nowrap shrink-0`}>
            Blog
          </a>
        </nav>

        {/* Coluna Direita: Botões de ação e toggle mobile permanecem no mesmo lugar */}
        <div className="flex-1 flex items-center justify-end">
          <div ref={actionsRef} className={desktopActionsClass} aria-hidden={compact === true}>
            <a href={loginHref} className="shrink-0 whitespace-nowrap bg-[#111111] border border-[#D4AF37] text-[#D4AF37] font-medium text-sm px-5 py-2 rounded-full hover:bg-[#D4AF37]/10 transition-colors duration-300 shadow-md shadow-[#D4AF37]/10">
              {loginLabel}
            </a>
            <a
              href={primaryHref}
              data-cta-id={primaryCtaId}
              data-cta-position="header"
              className="shrink-0 whitespace-nowrap bg-[#D4AF37] text-[#1A1A1A] font-medium text-sm px-5 py-2.5 rounded-full hover:bg-[#f2ca50] transition motion-reduce:transition-none duration-300 motion-safe:hover:scale-[1.02] motion-safe:active:scale-[0.98] shadow-lg shadow-[#D4AF37]/20"
            >
              {primaryLabel}
            </a>
          </div>

          {/* Menu mobile toggle */}
          <button
            ref={toggleRef}
            type="button"
            aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
            className={`${menuButtonClass} -m-2.5 p-2.5 text-[#D4AF37] hover:text-[#f2ca50] transition-colors`}
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              {menuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Menu mobile aberto */}
      {menuOpen && (
        <div className={`${menuButtonClass} overflow-y-auto overscroll-contain bg-[#111111] border-t border-[#D4AF37]/20 px-4 py-6 space-y-1`}>
          <a href="/analise-gratuita" className="block text-gray-400 hover:text-[#D4AF37] py-2.5 text-sm" onClick={() => setMenuOpen(false)}>Análise Gratuita</a>
          <div className="py-1.5">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#D4AF37]/80 pb-1">Harmonização</p>
            <div className="pl-3 space-y-0.5">
              {NICHE_NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className={mobileLink(item.href)}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </a>
              ))}
            </div>
          </div>
          {PREVIEWS.map(({ href, label }) => (
            <a key={href} href={href} className={mobileLink(href)} onClick={() => setMenuOpen(false)}>{label} · Em breve</a>
          ))}
          <a href="/precos" className="block text-gray-400 hover:text-[#D4AF37] py-2.5 text-sm" onClick={() => setMenuOpen(false)}>Preços</a>
          <a href="/blog" className="block text-gray-400 hover:text-[#D4AF37] py-2.5 text-sm" onClick={() => setMenuOpen(false)}>Blog</a>

          <div className="pt-3 space-y-3">
            <a href={loginHref} className="block bg-[#111111] border border-[#D4AF37] text-[#D4AF37] font-medium text-center py-2.5 rounded-full hover:bg-[#D4AF37]/10 transition-colors duration-300" onClick={() => setMenuOpen(false)}>{loginLabel}</a>
            <a href={primaryHref} data-cta-id={primaryCtaId} data-cta-position="header_mobile" className="block bg-[#D4AF37] text-[#1A1A1A] font-medium text-center py-3 rounded-full hover:bg-[#f2ca50] transition-colors duration-300" onClick={() => setMenuOpen(false)}>
              {primaryLabel}
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
