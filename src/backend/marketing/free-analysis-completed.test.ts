import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildDefaultFreeAnalysisMarketingUrls,
  createFireFreeAnalysisMarketingEvent,
  resolvePublicFreeAnalysisMarketingConsent,
  buildPublicFreeAnalysisMarketingRecord,
} from './free-analysis-completed';
import type { FreeAnalysisMarketingNotifyInput } from './free-analysis-completed';

describe('registro de consentimento da análise pública', () => {
  const attribution = { utm_source: 'newsletter', utm_medium: 'email', utm_campaign: 'teste' };

  it('persiste o mesmo opt-in e data usados na notificação', () => {
    const consent = resolvePublicFreeAnalysisMarketingConsent(true);
    assert.deepEqual(buildPublicFreeAnalysisMarketingRecord(consent, attribution), {
      opt_in: true,
      opt_in_data: consent.optInEm,
      opt_in_origem: 'analise_gratuita_publica',
      opt_in_versao: 'analise-gratuita-email-v1',
      ...attribution,
    });
  });

  it('registra recusa explícita e campo ausente como false, sem data de aceite', () => {
    for (const choice of [false, undefined]) {
      const consent = resolvePublicFreeAnalysisMarketingConsent(choice);
      const record = buildPublicFreeAnalysisMarketingRecord(consent, attribution);
      assert.equal(record.opt_in, false);
      assert.equal(record.opt_in_data, null);
    }
  });
});

describe('resolvePublicFreeAnalysisMarketingConsent', () => {
  it('sem campo opt_in não envia marketing nem pedido de permissão', () => {
    const result = resolvePublicFreeAnalysisMarketingConsent(undefined);
    assert.deepEqual(result, { send: false, optIn: false, optInEm: null });
  });

  it('opt_in true registra consentimento explícito', () => {
    const result = resolvePublicFreeAnalysisMarketingConsent(true);
    assert.equal(result.send, true);
    if (result.send) {
      assert.equal(result.optIn, true);
      assert.match(result.optInEm ?? '', /^\d{4}-\d{2}-\d{2}T/);
    }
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
