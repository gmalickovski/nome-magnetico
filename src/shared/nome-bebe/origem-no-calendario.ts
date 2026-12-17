import type { NomesBebePersistidos } from '../chat-analysis-persist';

type ListasBebeSalvas = Pick<NomesBebePersistidos, 'seusNomes' | 'sugestoes'>;

const chave = (nome: string) => nome.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Chat, painel salvo e PDF distinguem o nome escolhido da curadoria do nome digitado.
 * Use o nome completo salvo: nomes compostos e sobrenomes fazem parte da grafia calculada.
 * Registros antigos sem lista preservam a leitura histórica do PDF, sem selo de curadoria.
 */
export function nomeBebeFoiSugerido(nome: string, listas?: Partial<ListasBebeSalvas> | null): boolean {
  const alvo = chave(nome);
  if (!alvo) return false;
  const contem = (itens: unknown) => Array.isArray(itens)
    && itens.some((item) => typeof item?.nome === 'string' && chave(item.nome) === alvo);
  return !contem(listas?.seusNomes) && contem(listas?.sugestoes);
}
