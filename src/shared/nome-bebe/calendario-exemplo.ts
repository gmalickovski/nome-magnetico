/** Janela de exemplo (dados fictícios) dos mockups da landing: prevista 15/05/2027, bom em 26 de 29. */

import type { DiaNome } from './calendario';

export const DATA_PREVISTA_EXEMPLO = '15/05/2027';

export const CALENDARIO_EXEMPLO_BEBE: DiaNome[] = Array.from({ length: 29 }, (_, i) => {
  const dia = i + 1;
  return {
    data: `${String(dia).padStart(2, '0')}/05/2027`,
    status: dia === 8 || dia === 17 || dia === 26 ? 'atencao' : 'bom',
  };
});
