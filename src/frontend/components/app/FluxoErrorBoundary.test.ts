import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';

const tags: Record<string, string> = {};
let captured = 0;
mock.module('@sentry/astro', {
  namedExports: {
    withScope: (cb: (s: unknown) => void) => cb({ setTag: (k: string, v: string) => { tags[k] = v; }, setExtra() {} }),
    captureException: () => { captured += 1; },
  },
});

const { FluxoErrorBoundary } = await import('./FluxoErrorBoundary.js');
const React = (await import('react')).default;
const { renderToStaticMarkup } = await import('react-dom/server');

describe('FluxoErrorBoundary (DEV-380)', () => {
  it('renderiza os filhos quando não há erro', () => {
    const html = renderToStaticMarkup(
      React.createElement(FluxoErrorBoundary, { fluxo: 'questionario', ilha: 'Teste' }, React.createElement('p', null, 'ok')),
    );
    assert.match(html, /ok/);
  });

  it('erro de render vira tela amigável e avisa o Sentry com a tag do fluxo', () => {
    const b = new FluxoErrorBoundary({ fluxo: 'nomes_bebe', caminho: 'bebe', ilha: 'ChatBabyMapPanel', children: null });
    assert.deepEqual(FluxoErrorBoundary.getDerivedStateFromError(), { quebrou: true });
    b.componentDidCatch(new Error('render quebrou'), { componentStack: '\n at X' } as never);
    assert.equal(captured, 1);
    assert.equal(tags.fluxo, 'nomes_bebe');
    assert.equal(tags.caminho, 'bebe');
    assert.equal(tags.etapa, 'render');
    b.state = { quebrou: true };
    const html = renderToStaticMarkup(b.render() as never);
    assert.match(html, /Recarregar/);
    assert.match(html, /role="alert"/);
  });
});
