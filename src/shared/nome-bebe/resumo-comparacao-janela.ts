interface FinalistaNaJanela {
  nome: string;
  media: number;
  livres: number;
  total: number;
  explicacao?: string;
}

const formato = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** Compara medidas já calculadas. Não ordena nem escolhe finalistas. */
export function resumoComparacaoJanela(finalistas: readonly FinalistaNaJanela[]): string | null {
  if (finalistas.length < 2) return null;
  const total = finalistas[0]!.total;
  if (!Number.isInteger(total) || total < 2
    || finalistas.some(f => !f.nome.trim() || !Number.isFinite(f.media)
      || f.media < 0 || f.media > 100 || f.total !== total
      || !Number.isInteger(f.livres) || f.livres < 0 || f.livres > total)
    || new Set(finalistas.map(f => f.nome.normalize('NFC').trim().toLowerCase())).size !== finalistas.length) return null;

  const media = formato.format(Math.max(...finalistas.map(f => f.media)));
  const maisDias = Math.max(...finalistas.map(f => f.livres));
  const melhorMedia = finalistas.filter(f => formato.format(f.media) === media).map(f => f.nome.trim()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const maisLivres = finalistas.filter(f => f.livres === maisDias).map(f => f.nome.trim()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const mediaTexto = melhorMedia.length > 1
    ? `Empate na média exibida (${media}/100): ${melhorMedia.join(' · ')}.`
    : `Maior média na janela: ${melhorMedia[0]} (${media}/100).`;
  const diasTexto = maisLivres.length > 1
    ? `Empate em dias sem bloqueio (${maisDias}/${total}): ${maisLivres.join(' · ')}.`
    : `Mais dias sem bloqueio: ${maisLivres[0]} (${maisDias}/${total}).`;
  const estilo = finalistas.some(f => f.explicacao?.trim()) ? ' Antes de escolher, vejam a ressalva de estilo.' : '';
  return `${mediaTexto} ${diasTexto} Dias sem bloqueio não equivalem a dias favoráveis. A data real pode mudar a leitura.${estilo}`;
}
