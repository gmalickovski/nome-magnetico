/** Semana ilustrativa de domingo a sábado, recortada da janela fictícia da landing. */

import type { DiaNome } from './calendario';

export const DATA_PREVISTA_EXEMPLO = '15/05/2027';

export const CALENDARIO_EXEMPLO_BEBE: DiaNome[] = Array.from({ length: 7 }, (_, i) => {
  const dia = i + 9;
  return {
    data: `${String(dia).padStart(2, '0')}/05/2027`,
    status: dia === 12 ? 'atencao' : 'bom',
  };
});
