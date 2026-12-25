import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildDefaultFreeAnalysisMarketingUrls,
  createFireFreeAnalysisMarketingEvent,
  resolvePublicFreeAnalysisMarketingConsent,
} from './free-analysis-completed';
import type { FreeAnalysisMarketingNotifyInput } from './free-analysis-completed';

describe('resolvePublicFreeAnalysisMarketingConsent', () => {
  it('sem campo opt_in não envia marketing nem pedido de permissão', () => {
    const result = resolvePublicFreeAnalysisMarketingConsent(undefined);
    assert.deepEqual(result, { send: false, optIn: false, optInEm: null });
  });

  it('opt_in true registra consentimento explícito', () => {
    const result = resolvePublicFreeAnalysisMarketingConsent(true, new Date('2026-12-22T18:45:00-03:00'));
    assert.equal(result.send, true);
    if (result.send) {
      assert.equal(result.optIn, true);
      assert.equal(result.optInEm, '2026-12-22T21:45:00.000Z');
    }
  });

  it('não registra prova com instante inválido', () => {
    assert.deepEqual(resolvePublicFreeAnalysisMarketingConsent(true, new Date(NaN)), {
      send: false, optIn: false, optInEm: null,
    });
  });

  it('recusa não envia marketing nem pedido de permissão', () => {
    assert.deepEqual(resolvePublicFreeAnalysisMarketingConsent(false), {
      send: false,
      optIn: false,
      optInEm: null,
    });
  });
});

it('não trata uma string como autorização de marketing', () => {
  assert.equal(resolvePublicFreeAnalysisMarketingConsent('true').send, false);
});

describe('buildDefaultFreeAnalysisMarketingUrls', () => {
  it('usa downloadPath público quando informado', () => {
    const urls = buildDefaultFreeAnalysisMarketingUrls('https://nomemagnetico.com.br', 'lead-1', {
      downloadPath: '/api/download-pdf?id=lead-1',
    });
    assert.match(urls.analysisUrl, /download-pdf\?id=lead-1/);
    assert.match(urls.analysisUrl, /utm_source=brevo/);
  });
});

const sampleMarketingInput: FreeAnalysisMarketingNotifyInput = {
  email: 'ana@test.com',
  nomeCompleto: 'Ana Silva',
  analiseId: 'lead-abc',
  score: 55,
  potencial: 78,
  concluidaEm: '2026-10-14T12:00:00.000Z',
  optIn: false,
  optInEm: null,
  analysisUrl: 'https://example.com/pdf',
  offerUrl: 'https://example.com/offer',
  checkoutUrl: 'https://example.com/checkout',
};

describe('createFireFreeAnalysisMarketingEvent', () => {
  it('dispara o sender injetado no sucesso da análise pública', async () => {
    const calls: FreeAnalysisMarketingNotifyInput[] = [];
    const fire = createFireFreeAnalysisMarketingEvent(async (input) => {
      calls.push(input);
    });

    fire(sampleMarketingInput);
    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.email, 'ana@test.com');
    assert.equal(calls[0]?.optIn, false);
  });

  it('não propaga falha do sender (fire-and-forget)', async () => {
    const fire = createFireFreeAnalysisMarketingEvent(async () => {
      throw new Error('n8n indisponível');
    });

    assert.doesNotThrow(() => fire(sampleMarketingInput));
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
});
