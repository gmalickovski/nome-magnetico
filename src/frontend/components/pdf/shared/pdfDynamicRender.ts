import React from 'react';
import { captureFluxoWarning } from '../../../../sentry/fluxo.ts';
import { renderToBuffer } from '@react-pdf/renderer';
import type { ProductPDFProps } from './PDFTypes.ts';
import { inspectNamedDestinations } from './pdfDestinationInspect.ts';
import { artisticoTocAnchorIds, bebeChatTocAnchorIds, gratuitoTocAnchorIds, paidTocAnchorIds } from './pdfTocCatalog.ts';

/** Ids usados no two-pass (superset: pago com ranking). */
export const PDF_TOC_ANCHOR_IDS = {
  gratuito: gratuitoTocAnchorIds(),
  nome_social: paidTocAnchorIds(true),
  nome_artistico: artisticoTocAnchorIds(),
  nome_bebe_chat: bebeChatTocAnchorIds(),
} as const;

type PdfComponent = React.ComponentType<ProductPDFProps>;

function buildPageNumbers(
  pass1Dests: Record<string, number>,
  anchorIds: readonly string[],
  tocPages: number,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of anchorIds) {
    const p = pass1Dests[id];
    if (typeof p === 'number') out[id] = p + tocPages;
  }
  return out;
}

/** Render com sumário após capa: números de página derivados da paginação final (two-pass). */
export async function renderProductPdfBuffer(
  Component: PdfComponent,
  props: Omit<ProductPDFProps, 'pdfRender'>,
  anchorIds: readonly string[],
): Promise<Buffer> {
  const pass1 = await renderToBuffer(
    React.createElement(Component, {
      ...props,
      pdfRender: { omitTableOfContents: true },
    }) as React.ReactElement,
  );
  const pass1Dests = await inspectNamedDestinations(Buffer.from(pass1));
  let tocPageNumbers = 'error' in pass1Dests ? {} : buildPageNumbers(pass1Dests, anchorIds, 1);
  let ultimoBuffer = pass1;

  for (let attempt = 0; attempt < 6; attempt++) {
    const pass2 = await renderToBuffer(
      React.createElement(Component, {
        ...props,
        pdfRender: { omitTableOfContents: false, tocPageNumbers },
      }) as React.ReactElement,
    );
    ultimoBuffer = pass2;
    const pass2Dests = await inspectNamedDestinations(Buffer.from(pass2));
    if ('error' in pass1Dests || 'error' in pass2Dests) {
      captureFluxoWarning('pdf_sumario', 'pdf_sumario_destinos_indisponiveis');
      return ultimoBuffer;
    }
    const actual = buildPageNumbers(pass2Dests, anchorIds, 0);
    if (anchorIds.every((id) => actual[id] === tocPageNumbers[id])) return pass2;
    tocPageNumbers = actual;
  }

  captureFluxoWarning('pdf_sumario', 'pdf_sumario_paginacao_nao_estabilizou');
  return ultimoBuffer;
}
