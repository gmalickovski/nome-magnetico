import { LEITURA, LEITURA_CODIGO, type LeituraTelas } from '../../shared/textos/leitura-telas';
import { useTextosPainel } from './useTextosPainel';

/**
 * DEV-362 · Textos da estrela e do painel dos triângulos. No servidor e na primeira renderização
 * valem os do código, para a hidratação coincidir; depois da resposta, os do banco.
 */
export function useLeituraTelas(): LeituraTelas {
  return useTextosPainel('geral') > 0 ? LEITURA : LEITURA_CODIGO;
}
