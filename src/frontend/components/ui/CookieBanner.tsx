import React, { useEffect, useRef, useState } from 'react';
import { readLocalStorage } from '../../../utils/browser-storage';
import { PAID_ADS_PREFERENCE } from '../../../shared/paid-attribution';
import { needsPreferenceRetry, saveCookiePreferences } from '../../lib/paid-attribution';
import { beginAdSensePreference, finishAdSensePreference, hasUnconfirmedAdSenseRevocation, takeAdSenseSaveNotice } from '../../lib/adsense-preference';
import { Button } from './Button';

const CONSENT_KEY = 'nm-cookie-consent';

export function CookieBanner({ adSensePilotEnabled = false }: { adSensePilotEnabled?: boolean }) {
  const [visible, setVisible] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [ads, setAds] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    function open(event?: Event) {
      if (event && document.activeElement instanceof HTMLElement) opener.current = document.activeElement;
      setAnalytics(readLocalStorage(CONSENT_KEY) === 'all');
      setAds(readLocalStorage(PAID_ADS_PREFERENCE) === 'granted' && (!adSensePilotEnabled || !hasUnconfirmedAdSenseRevocation()));
      setVisible(true);
    }
    if ((adSensePilotEnabled && takeAdSenseSaveNotice()) || needsPreferenceRetry()) {
      open();
      setAds(false);
      setError(true);
    } else if (!readLocalStorage(CONSENT_KEY)) open();
    window.addEventListener('nm-open-cookie-settings', open);
    return () => window.removeEventListener('nm-open-cookie-settings', open);
  }, [adSensePilotEnabled]);

  const banner = useRef<HTMLDivElement>(null);
  const spacer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!visible || !banner.current || !spacer.current) return;
    const element = banner.current;
    const space = spacer.current;
    if (opener.current) element.focus({ preventScroll: true });
    const resize = () => { space.style.height = element.offsetHeight + 'px'; };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible]);

  async function accept(allowAnalytics: boolean, allowAds: boolean) {
    setPending(true);
    setError(false);
    const revision = adSensePilotEnabled ? beginAdSensePreference(allowAnalytics && allowAds) : null;
    let saved = false;
    try {
      await saveCookiePreferences(allowAnalytics, allowAds);
      saved = true;
      setVisible(false);
      opener.current?.focus({ preventScroll: true });
      opener.current = null;
    } catch {
      setError(true);
    } finally {
      setPending(false);
      if (adSensePilotEnabled) finishAdSensePreference(revision, saved);
    }
  }

  if (!visible) return null;

  return (
    <>
      <div ref={spacer} aria-hidden="true" />
      <div ref={banner}
        className="nm-cookie-banner fixed bottom-0 left-0 right-0 z-50 px-4 pb-4"
        tabIndex={-1}
        role="dialog"
        aria-label="Aviso de cookies"
      >
        <div
          className="max-w-4xl mx-auto rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4 shadow-overlay"
          style={{
            background: 'rgba(19, 19, 19, 0.96)',
            backdropFilter: 'blur(24px)',
          }}
        >
          <div className="flex-1 min-w-0">
            <p className="text-[#e5e2e1] text-sm leading-relaxed">
              Cookies essenciais mantêm o site funcionando. Você pode escolher se quer permitir analytics e medição de anúncios.{' '}
              <a href="/privacidade" className="text-[#D4AF37] hover:text-[#f2ca50] underline underline-offset-2 transition-colors">
                Política de Privacidade
              </a>
            </p>
            <div className="mt-3 flex flex-wrap gap-4 text-[#e5e2e1] text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={analytics} disabled={pending} onChange={(event) => {
                  setAnalytics(event.target.checked);
                  if (!event.target.checked) setAds(false);
                }} />
                Analytics
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={ads} disabled={pending} onChange={(event) => {
                  setAds(event.target.checked);
                  if (event.target.checked) setAnalytics(true);
                }} />
                Medição de anúncios
              </label>
            </div>
            {error && <p className="mt-2 text-sm text-red-300" role="alert">O servidor não confirmou sua preferência. Tente novamente.</p>}
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => void accept(false, false)}
            >
              Apenas essenciais
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={pending}
              onClick={() => void accept(analytics, ads)}
            >
              Salvar preferências
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
