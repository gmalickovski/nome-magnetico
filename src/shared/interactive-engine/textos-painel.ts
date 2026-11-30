/**
 * DEV-362 · Textos do banco nos painéis calculados no navegador (bebê e nome artístico).
 * Uma chamada por público em cada carregamento da página, sem repetição automática. Se falhar,
 * o painel segue com os textos do código.
 */
import type { LinhaPainel, PublicoPainel } from '../../backend/textos/tipos';

export type { PublicoPainel };

const pedidos = new Map<PublicoPainel, Promise<boolean>>();
/** Linhas já recebidas: um público novo não pode desfazer o que o outro aplicou. */
const recebidas = new Map<string, LinhaPainel>();

async function carregar(publico: PublicoPainel, buscar: typeof fetch): Promise<boolean> {
  try {
    const resposta = await buscar(`/api/textos?publico=${publico}`, { credentials: 'same-origin' });
    if (!resposta.ok) return false;
    const { linhas } = (await resposta.json()) as { linhas?: LinhaPainel[] };
    if (!linhas?.length) return false;
    // Carregado sob demanda: não pesa na abertura do chat.
    const { aplicarTextos } = await import('../../backend/textos/aplicar-textos');
    for (const linha of linhas) {
      const id = `${linha.categoria}/${linha.chave}/${linha.publico}`;
      // Uma resposta parcial não substitui o texto completo que outro público já trouxe.
      if (linha.parcial && recebidas.get(id) && !recebidas.get(id)!.parcial) continue;
      recebidas.set(id, linha);
    }
    return aplicarTextos([...recebidas.values()]).aplicados > 0;
  } catch {
    return false;
  }
}

/** Devolve `true` quando algum texto foi aplicado e o painel precisa se recalcular. */
export function carregarTextosPainel(publico: PublicoPainel, buscar: typeof fetch = fetch): Promise<boolean> {
  let pedido = pedidos.get(publico);
  if (!pedido) {
    pedido = carregar(publico, buscar);
    pedidos.set(publico, pedido);
  }
  return pedido;
}

/** Só para testes. */
export function esquecerTextosPainel(): void {
  pedidos.clear();
  recebidas.clear();
}
