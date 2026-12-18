import { P } from './PDFLayoutBlocks';
import type { PdfLayoutTheme } from './pdfLayoutTheme';

export function PDFChecklistTracado({ theme }: { theme: PdfLayoutTheme }) {
  return (
    <P theme={theme} size={9}>
      A grafia escolhida é a que entra no cálculo. O traçado é como você a escreve à mão — e ele não muda a nota.
      Ao praticar, confira: letras legíveis, com os acentos da grafia; linha reta ou levemente ascendente;
      nenhum traço cortando as letras, sem exagerar nas descidas naturais; e um conjunto visualmente equilibrado.
    </P>
  );
}
