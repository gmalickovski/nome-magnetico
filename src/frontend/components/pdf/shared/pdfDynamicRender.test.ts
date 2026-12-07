import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

test('DEV-422: não convergir conserva o último buffer e registra só o aviso', async () => {
  const warnings = mock.fn();
  const buffers: Buffer[] = [];
  mock.module('@react-pdf/renderer', {
    namedExports: {
      renderToBuffer: async () => {
        const buffer = Buffer.from('passada-' + buffers.length);
        buffers.push(buffer);
        return buffer;
      },
    },
  });
  mock.module('./pdfDestinationInspect.ts', {
    namedExports: { inspectNamedDestinations: async () => ({ ancora: buffers.length % 2 ? 1 : 3 }) },
  });
  mock.module('../../../../sentry/fluxo.ts', { namedExports: { captureFluxoWarning: warnings } });
  const { renderProductPdfBuffer } = await import('./pdfDynamicRender.ts');
  const resultado = await renderProductPdfBuffer(() => null, { analysis: Object.create(null), magneticNames: [] }, ['ancora']);

  assert.equal(buffers.length, 7);
  assert.equal(resultado, buffers.at(-1));
  assert.equal(warnings.mock.callCount(), 1);
  assert.deepEqual(warnings.mock.calls[0].arguments, ['pdf_sumario', 'pdf_sumario_paginacao_nao_estabilizou']);
});
