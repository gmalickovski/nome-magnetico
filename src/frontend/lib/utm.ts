/**
 * First-touch de UTM: a primeira combinação vista na URL fica no localStorage
 * e não é substituída por visitas seguintes.
 */

import { readLocalStorage, writeLocalStorage } from '../../utils/browser-storage';

export const UTM_FIRST_TOUCH_KEY = 'nm-utm-first-touch';

/** Mantém a query do destino e transporta UTMs nas navegações de autenticação. */
export function withAuthUtm(target: string, currentUrl: string): string {
  try {
    const current = new URL(currentUrl);
    const next = new URL(target, current.origin);
    if (next.origin !== current.origin || next.pathname.startsWith('//')) return '/app';

    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
      const value = sanitizeUtm(current.searchParams.get(key));
      if (value && !next.searchParams.has(key)) next.searchParams.set(key, value);
    }
    return next.pathname + next.search + next.hash;
  } catch {
    return '/app';
  }
}

const ANALYSIS_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Retornos explícitos ao app têm precedência sobre o funil de pré-compra. */
export function resolvePasswordLoginRedirect(authUrl: string, pendingProduct: string | null) {
  const current = new URL(authUrl);
  const redirect = current.searchParams.get('redirect');
  if (redirect) {
    try {
      const next = new URL(redirect, current.origin);
      const path = next.pathname.replace(/\/$/, '');
      const legacyResult = path.match(/^\/app\/resultado\/([^/]+)$/)?.[1];
      const isSavedAnalysis = (path === '/app/analises'
        && next.searchParams.get('painel') === '1'
        && ANALYSIS_ID_PATTERN.test(next.searchParams.get('id') ?? ''))
        || (legacyResult !== undefined && ANALYSIS_ID_PATTERN.test(legacyResult));
      const isResume = next.origin === current.origin && (
        isSavedAnalysis ||
        (path === '/app/analise/nome-social' || path === '/app/analise/nome-artistico' || path === '/app/analise/nome-bebe') ||
        (path === '/app'
          && next.searchParams.get('checkout') === 'success'
          && next.searchParams.get('produto') === 'nome_social'
          && next.searchParams.get('resume') === '1')
      );
      if (isResume) {
        return { href: withAuthUtm(redirect, authUrl), consumePendingProduct: true };
      }
    } catch {
      // Destinos inválidos seguem o fluxo pré-compra ou o fallback seguro abaixo.
    }
  }
  const produto = current.searchParams.get('produto') || pendingProduct;
  const target = produto ? '/comprar?' + new URLSearchParams({ produto }).toString() : redirect || '/app';
  return { href: withAuthUtm(target, authUrl), consumePendingProduct: Boolean(produto) };
}

export interface FirstTouchUtm {
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
}

const EMPTY_UTM: FirstTouchUtm = {
  utm_source: null,
  utm_medium: null,
  utm_campaign: null,
};

function sanitizeUtm(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 200);
  return trimmed || null;
}

function hasAnyUtm(utm: FirstTouchUtm): boolean {
  return Boolean(utm.utm_source || utm.utm_medium || utm.utm_campaign);
}

export function parseUtmSearch(search: string): FirstTouchUtm {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return {
    utm_source: sanitizeUtm(params.get('utm_source')),
    utm_medium: sanitizeUtm(params.get('utm_medium')),
    utm_campaign: sanitizeUtm(params.get('utm_campaign')),
  };
}

function readStored(): FirstTouchUtm | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = readLocalStorage(UTM_FIRST_TOUCH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as Record<string, unknown>;
    const utm: FirstTouchUtm = {
      utm_source: sanitizeUtm(record.utm_source),
      utm_medium: sanitizeUtm(record.utm_medium),
      utm_campaign: sanitizeUtm(record.utm_campaign),
    };
    return hasAnyUtm(utm) ? utm : null;
  } catch {
    return null;
  }
}

function writeStored(utm: FirstTouchUtm): void {
  if (typeof window === 'undefined') return;
  writeLocalStorage(UTM_FIRST_TOUCH_KEY, JSON.stringify(utm));
}

/** Grava a primeira passagem com UTM. Se já houver first-touch, devolve o valor salvo. */
export function captureFirstTouchUtm(search?: string): FirstTouchUtm {
  if (typeof window === 'undefined') return { ...EMPTY_UTM };
  const existing = readStored();
  if (existing) return existing;

  const fromUrl = parseUtmSearch(search ?? window.location.search);
  if (!hasAnyUtm(fromUrl)) return { ...EMPTY_UTM };
  writeStored(fromUrl);
  return fromUrl;
}

export function readFirstTouchUtm(): FirstTouchUtm {
  return captureFirstTouchUtm();
}

/** Campos de marketing para o body de `/api/analyze`. UTMs só entram quando existem. */
export function marketingBodyFields(optIn: boolean): {
  opt_in: boolean;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
} {
  const utm = readFirstTouchUtm();
  return {
    opt_in: optIn,
    ...(utm.utm_source ? { utm_source: utm.utm_source } : {}),
    ...(utm.utm_medium ? { utm_medium: utm.utm_medium } : {}),
    ...(utm.utm_campaign ? { utm_campaign: utm.utm_campaign } : {}),
  };
}
