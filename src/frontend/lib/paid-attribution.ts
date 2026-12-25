import { readLocalStorage, removeLocalStorage, writeLocalStorage } from '../../utils/browser-storage';
import { gaClientIdPattern, PAID_ADS_PREFERENCE, paidTouchFromSearch } from '../../shared/paid-attribution';

const ENDPOINT = '/api/analytics/paid-preferences';
let measurementId = '';
let observation: Promise<void> | undefined;

async function save(body: object): Promise<Response> {
  return fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
    signal: AbortSignal.timeout(4000),
  });
}

const CONSENT = 'nm-cookie-consent';
const REVISION = 'nm-cookie-choice-revision';
const RETRY = 'nm-cookie-retry';

export function needsPreferenceRetry(): boolean {
  return readLocalStorage(RETRY) === '1';
}

export function hasAdsConsent(): boolean {
  return readLocalStorage(CONSENT) === 'all' && readLocalStorage(PAID_ADS_PREFERENCE) === 'granted';
}

export async function saveCookiePreferences(analytics: boolean, ads: boolean): Promise<void> {
  ads = analytics && ads;
  // A resposta de uma aba antiga não pode desfazer uma recusa posterior.
  const revision = crypto.getRandomValues(new Uint32Array(4)).join('-');
  writeLocalStorage(REVISION, revision);
  const revoke = !analytics || (!ads && hasAdsConsent());
  if (revoke) {
    if (!analytics) writeLocalStorage(CONSENT, 'essential');
    writeLocalStorage(PAID_ADS_PREFERENCE, 'denied');
    writeLocalStorage(RETRY, '1');
    window.dispatchEvent(new Event('nm-cookie-preferences-changed'));
  }

  const touch = ads ? paidTouchFromSearch(window.location.search) : undefined;
  const response = await save({ type: 'preferences', analytics, ads, touch });
  if (response.status !== 204 || readLocalStorage(REVISION) !== revision) {
    throw new Error('Preferência indisponível');
  }
  removeLocalStorage(RETRY);
  if (!analytics) return;
  writeLocalStorage(PAID_ADS_PREFERENCE, ads ? 'granted' : 'denied');
  writeLocalStorage(CONSENT, 'all');
  window.dispatchEvent(new Event('consentGranted'));
  window.dispatchEvent(new Event('nm-cookie-preferences-changed'));
}

function readGaField(field: 'client_id' | 'session_id'): Promise<unknown> {
  const gtag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
  if (!measurementId || !gtag) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(undefined), 300);
    gtag('get', measurementId, field, (value: unknown) => {
      window.clearTimeout(timer);
      resolve(value);
    });
  });
}

async function observe() {
  const revision = readLocalStorage(REVISION);
  const current = () => readLocalStorage(CONSENT) === 'all' && !needsPreferenceRetry()
    && readLocalStorage(REVISION) === revision;
  if (!current()) return;
  const ads = hasAdsConsent();
  const touch = ads ? paidTouchFromSearch(window.location.search) : undefined;
  // Guardar o clique assim que a página carrega, antes de esperar o SDK do GA.
  let response = await save({ type: 'observe', touch });
  if (response.status === 428 && current()) {
    response = await save({
      type: 'preferences',
      analytics: true,
      ads: readLocalStorage(PAID_ADS_PREFERENCE) === 'granted',
      touch,
    });
  }

  if (response.status !== 204 || !current()) return;
  const [clientId, sessionId] = await Promise.all([readGaField('client_id'), readGaField('session_id')]);
  if (!current()) return;
  if (typeof clientId !== 'string' || !gaClientIdPattern.test(clientId)) return;
  const numericSessionId = Number(sessionId);
  await save({ type: 'observe', ga: {
    client_id: clientId,
    session_id: Number.isInteger(numericSessionId) && numericSessionId > 0 && numericSessionId <= 9_999_999_999
      ? numericSessionId : undefined,
  } });
}

export function observePaidAttribution(): Promise<void> {
  observation ??= observe().catch(() => {}).finally(() => { observation = undefined; });
  return observation;
}

export function initializePaidAttribution(id: string, enabled: boolean) {
  if (!enabled || typeof window === 'undefined') return;
  measurementId = id;
  window.addEventListener('nm-cookie-preferences-changed', () => void observePaidAttribution());
  void observePaidAttribution();
}
