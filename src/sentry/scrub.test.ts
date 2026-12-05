import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ErrorEvent } from '@sentry/astro';
import { scrubSentryEvent } from './scrub';

const UUID = '6f1c2b3a-4d5e-4f60-8a9b-0c1d2e3f4a5b';

describe('scrubSentryEvent: id da análise (DEV-379)', () => {
  it('mantém analysis_id quando é UUID', () => {
    const event = scrubSentryEvent({ extra: { analysis_id: UUID, fase: 'get' } } as ErrorEvent);
    assert.equal(event.extra?.analysis_id, UUID);
    assert.equal(event.extra?.fase, 'get');
  });

  it('filtra analysis_id que não é UUID e o resto do corpo da análise', () => {
    const event = scrubSentryEvent({
      extra: { analysis_id: 'Maria Silva', analysis: { nome: 'Maria' }, analise_texto: 'abc' },
    } as ErrorEvent);
    assert.equal(event.extra?.analysis_id, '[Filtered]');
    assert.equal(event.extra?.analysis, '[Filtered]');
    assert.equal(event.extra?.analise_texto, '[Filtered]');
  });
});
