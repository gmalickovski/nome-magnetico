import React from 'react';
import { avaliarCandidatoLivre } from '../../../../backend/numerology/products/shared/avaliar-candidato.js';
import { gerarJanelaDatas } from '../../../../backend/numerology/products/nome-bebe-chat/janela.js';
import { AVISO_JANELA } from '../../../../shared/nome-bebe/calendario.js';
import type { MapaBebe } from '../../../../shared/interactive-engine/ramos/bebe-mapa.js';
import ReadingTopicCard from './ReadingTopicCard.js';
import type { CandidateSuggestion } from './chat-types.js';

type Candidato = Pick<CandidateSuggestion, 'nome' | 'origem' | 'grupoBebe' | 'calendario' | 'explicacao'>;

export function nomesNaMesmaJanela(candidatos: readonly Candidato[], datas: readonly string[]) {
  const vistos = new Set<string>();
  return candidatos.filter(({ nome, calendario, grupoBebe }) => {
    if (!grupoBebe || grupoBebe === 'harmonizado' || calendario?.length !== datas.length
      || !calendario.every((dia, index) => dia.data === datas[index])) return false;
    const chave = nome.normalize('NFC').toLocaleLowerCase('pt-BR');
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
}

const formato = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export function LinhasComparacaoBebe({ candidatos, datas }: { candidatos: readonly Candidato[]; datas: readonly string[] }) {
  const linhas = candidatos.map((candidato) => {
    const notas = datas.map(data => avaliarCandidatoLivre(candidato.nome, data).score);
    return {
      ...candidato,
      media: notas.reduce((soma, nota) => soma + nota, 0) / notas.length,
      menor: Math.min(...notas),
      maior: Math.max(...notas),
      livres: candidato.calendario!.filter(dia => dia.status !== 'bloqueio').length,
    };
  }).sort((a, b) => b.media - a.media || b.livres - a.livres || a.nome.localeCompare(b.nome, 'pt-BR'));
  const [primeiro, segundo] = linhas;
  if (!primeiro || !segundo) return null;
  const mediaMaiorVisivel = formato.format(primeiro.media) !== formato.format(segundo.media);
  const mediaLider = formato.format(primeiro.media);
  const maiorMedia = linhas.filter(linha => formato.format(linha.media) === mediaLider).map(linha => linha.nome);
  return <>
    <p className="nm-card-text text-gray-300">
      {mediaMaiorVisivel ? <><strong>{primeiro.nome}</strong> teve a maior nota média nesta janela.</>
        : <>Empate na média exibida: <strong>{maiorMedia.join(' · ')}</strong>.</>}{' '}
      Se a prioridade é evitar bloqueios, olhem também quantos dias ficaram livres. Se é manter o estilo escolhido, confiram as observações antes de escolher.
    </p>
    <ol className="space-y-2">
      {linhas.map(linha => <li key={linha.nome} className="rounded-2xl bg-[#141414] px-3 py-2">
        <p className="break-words font-semibold">{linha.nome}</p>
        <p className="nm-caption text-gray-300">
          {linha.origem === 'manual' ? 'Digitado por vocês' : linha.grupoBebe === 'seu' ? 'Da lista de vocês' : 'Sugestão do sistema'}
        </p>
        <p className="nm-caption text-gray-300">Média {formato.format(linha.media)}/100 · faixa {linha.menor}–{linha.maior}/100</p>
        <p className="nm-caption text-gray-300">{linha.livres} de {datas.length} dias sem bloqueio</p>
        {linha.explicacao && <p className="nm-caption text-gray-300">{linha.explicacao}</p>}
      </li>)}
    </ol>
  </>;
}

export function ChatBabyWindowComparison({ mapa, candidatos }: { mapa: MapaBebe; candidatos: readonly Candidato[] }) {
  const [aberto, setAberto] = React.useState(false);
  const janela = React.useMemo(() => mapa.modoJanela && mapa.data ? gerarJanelaDatas(mapa.data) : null,
    [mapa.modoJanela, mapa.data]);
  const elegiveis = React.useMemo(() => janela ? nomesNaMesmaJanela(candidatos, janela.datas) : [], [candidatos, janela]);
  if (!janela || elegiveis.length < 2) return null;
  return (
    <ReadingTopicCard eyebrow="Comparação de nomes" title="Como cada nome varia na janela">
      <p className="nm-card-text text-gray-300">
        {janela.datas.length} dias · {janela.datas[0]} a {janela.datas.at(-1)} · previsão em {janela.centro}.
      </p>
      {mapa.sexoRotulo && <p className="nm-caption text-gray-300">Sexo informado: {mapa.sexoRotulo}</p>}
      {mapa.estilos.length > 0 && <p className="nm-caption text-gray-300">Estilo escolhido: {mapa.estilos.join(' · ')}</p>}
      <details onToggle={event => setAberto(event.currentTarget.open)}>
        <summary className="min-h-11 cursor-pointer py-2 font-semibold text-[#f2ca50]">Comparar os nomes da lista atual</summary>
        <div className="space-y-2">
          <p className="nm-caption text-gray-300">A média e a faixa usam a nota de cada dia. Esta lista compara nomes, não ordena as datas nem muda a curadoria.</p>
          {aberto && <LinhasComparacaoBebe candidatos={elegiveis} datas={janela.datas} />}
        </div>
      </details>
      <p className="nm-caption text-gray-300">{AVISO_JANELA}</p>
    </ReadingTopicCard>
  );
}
