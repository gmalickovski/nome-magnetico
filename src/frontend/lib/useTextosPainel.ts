import { useEffect, useState } from 'react';
import { carregarTextosPainel, type PublicoPainel } from '../../shared/interactive-engine/textos-painel';

/**
 * DEV-362 · Busca os textos do painel quando o caminho é conhecido. O número devolvido muda quando
 * os textos chegam: incluir nas dependências do `useMemo` que monta o painel.
 */
export function useTextosPainel(publico: PublicoPainel | null): number {
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    if (!publico) return;
    // A estrela também aparece em páginas públicas, onde o pedido seria recusado (exige login).
    if (publico === 'geral' && !/^\/app(\/|$)/.test(window.location.pathname)) return;
    let ativo = true;
    void carregarTextosPainel(publico).then((mudou) => {
      if (ativo && mudou) setVersao((v) => v + 1);
    });
    return () => {
      ativo = false;
    };
  }, [publico]);
  return versao;
}
