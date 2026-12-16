import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { capturePostHogEvent, captureCheckoutViewed, capturePurchaseReturn, getFunnelCaminho, setFunnelCaminho } from './analytics.js';

type Call = [string, Record<string, unknown> | undefined];

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

let calls: Call[] = [];

function fakeWindow(consent: string | null) {
  calls = [];
  const localStorage = memoryStorage(consent ? { 'nm-cookie-consent': consent } : {});
  Reflect.set(globalThis, 'localStorage', localStorage);
  Reflect.set(globalThis, 'window', {
    localStorage,
    sessionStorage: memoryStorage(),
    addEventListener: () => {},
    nmWhenPostHogReady: (send: () => void) => { if (localStorage.getItem("nm-cookie-consent") === "all") send(); },
    posthog: { capture: (e: string, p?: Record<string, unknown>) => calls.push([e, p]) },
  });
}

beforeEach(() => fakeWindow('all'));
afterEach(() => {
  Reflect.deleteProperty(globalThis, 'window');
  Reflect.deleteProperty(globalThis, 'localStorage');
});

test('caminho escolhido acompanha os eventos do funil e não os demais', () => {
  setFunnelCaminho('artistico');
  assert.equal(getFunnelCaminho(), 'artistico');
  capturePostHogEvent('suggestions_shown', { quantidade: 3 });
  capturePostHogEvent('cta_hero_click', {});
  assert.deepEqual(calls[0], ['suggestions_shown', { caminho: 'artistico', quantidade: 3 }]);
  assert.deepEqual(calls[1], ['cta_hero_click', {}]);
});

test('checkout_viewed sai com produto, superfície e caminho', () => {
  setFunnelCaminho('bebe');
  captureCheckoutViewed('nome_social', 'modal');
  assert.deepEqual(calls, [['checkout_viewed', { caminho: 'bebe', product_type: 'nome_social', surface: 'modal' }]]);
});

test('retorno do Stripe sai como purchase_complete com produto e caminho', () => {
  setFunnelCaminho('dia_a_dia');
  capturePurchaseReturn('nome_social');
  assert.deepEqual(calls, [['purchase_complete', { caminho: 'dia_a_dia', product_type: 'nome_social' }]]);
});

test('valor fora da lista não vira caminho', () => {
  setFunnelCaminho('Maria da Silva');
  assert.equal(getFunnelCaminho(), undefined);
});

test('sem consentimento total nada é enviado nem guardado', () => {
  fakeWindow('essential');
  setFunnelCaminho('bebe');
  capturePostHogEvent('checkout_viewed', {});
  assert.equal(getFunnelCaminho(), undefined);
  assert.equal(calls.length, 0);
});
