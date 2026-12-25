import React from 'react';
import { chaveNomeNaJanela, formatoNotaJanela as formato, metricasComparacaoJanela, type NomeComparadoNaJanela } from '../../../../backend/numerology/products/nome-bebe-chat/comparacao-janela.js';
import { gerarJanelaDatas } from '../../../../backend/numerology/products/nome-bebe-chat/janela.js';
import { AVISO_JANELA } from '../../../../shared/nome-bebe/calendario.js';
import { resumoComparacaoJanela } from '../../../../shared/nome-bebe/resumo-comparacao-janela.js';
import type { MapaBebe } from '../../../../shared/interactive-engine/ramos/bebe-mapa.js';
import ReadingTopicCard from './ReadingTopicCard.js';
import type { CandidateSuggestion } from './chat-types.js';

type Candidato = Pick<CandidateSuggestion, 'nome' | 'origem' | 'grupoBebe' | 'calendario' | 'explicacao'>;

export function nomesNaMesmaJanela(candidatos: readonly Candidato[], datas: readonly string[]) {
  const vistos = new Set<string>();
  return candidatos.filter(({ nome, calendario, grupoBebe }) => {
    if (!grupoBebe || grupoBebe === 'harmonizado' || calendario?.length !== datas.length
      || !calendario.every((dia, index) => dia.data === datas[index])) return false;
    const chave = chaveNomeNaJanela(nome);
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
}

type Linha = NomeComparadoNaJanela & { explicacao?: string };

export function LinhasComparacaoBebe({ candidatos, datas, listaSalva = false }: { candidatos: readonly (Candidato | Linha)[]; datas: readonly string[]; listaSalva?: boolean }) {
  const linhas = candidatos.map((candidato) => {
    const linha: Linha = 'fonte' in candidato ? candidato : {
      nome: candidato.nome,
      fonte: candidato.origem === 'manual' ? 'manual' : candidato.grupoBebe === 'seu' ? 'lista' : 'sistema',
      explicacao: candidato.explicacao,
    };
    return { ...linha, ...metricasComparacaoJanela(linha, datas) };
  }).sort((a, b) => b.media - a.media || b.livres - a.livres || a.nome.localeCompare(b.nome, 'pt-BR'));
  const [primeiro, segundo] = linhas;
  if (!primeiro || !segundo) return null;
  const mediaMaiorVisivel = formato.format(primeiro.media) !== formato.format(segundo.media);
  const mediaLider = formato.format(primeiro.media);
  const maiorMedia = linhas.filter(linha => formato.format(linha.media) === mediaLider).map(linha => linha.nome);
  const resumo = listaSalva && linhas.length <= 6 ? resumoComparacaoJanela(linhas) : null;
  return <>
    {resumo ? <p className="nm-card-text text-gray-300">{resumo}</p> : <p className="nm-card-text text-gray-300">
      {mediaMaiorVisivel ? <><strong>{primeiro.nome}</strong> teve a maior nota média nesta janela.</>
        : <>Empate na média exibida: <strong>{maiorMedia.join(' · ')}</strong>.</>}{' '}
      Se a prioridade é evitar bloqueios, olhem também quantos dias ficaram livres. Se é manter o estilo escolhido, confiram as observações antes de escolher.
    </p>}
    <ol className="space-y-2">
      {linhas.map(linha => <li key={linha.nome} className="rounded-2xl bg-[#141414] px-3 py-2">
        <p className="break-words font-semibold">{linha.nome}</p>
        <p className="nm-caption text-gray-300">
          {linha.fonte === 'manual' ? 'Digitado por vocês' : linha.fonte === 'lista' ? 'Da lista de vocês' : 'Sugestão do sistema'}
        </p>
        <p className="nm-caption text-gray-300">Média {formato.format(linha.media)}/100 · faixa {linha.menor}–{linha.maior}/100</p>
        <p className="nm-caption text-gray-300">{linha.livres} de {datas.length} dias sem bloqueio · {linha.favoraveis} dias favoráveis</p>
        {linha.explicacao && <p className="nm-caption text-gray-300">{linha.explicacao}</p>}
      </li>)}
    </ol>
  </>;
}

export function ChatBabyWindowComparison({
  mapa, candidatos = [], candidatosSalvos,
}: { mapa: MapaBebe; candidatos?: readonly Candidato[]; candidatosSalvos?: readonly NomeComparadoNaJanela[] }) {
  const [aberto, setAberto] = React.useState(false);
  const janela = React.useMemo(() => mapa.modoJanela && mapa.data ? gerarJanelaDatas(mapa.data) : null,
    [mapa.modoJanela, mapa.data]);
  const elegiveis = React.useMemo(() => janela ? nomesNaMesmaJanela(candidatos, janela.datas) : [], [candidatos, janela]);
  const linhas = candidatosSalvos ?? elegiveis;
  if (!janela || linhas.length < 2) return null;
  return (
    <ReadingTopicCard eyebrow="Comparação de nomes" title="Como cada nome varia na janela">
      <p className="nm-card-text text-gray-300">
        {janela.datas.length} dias · {janela.datas[0]} a {janela.datas.at(-1)} · previsão em {janela.centro}.
      </p>
      {mapa.sexoRotulo && <p className="nm-caption text-gray-300">Sexo informado: {mapa.sexoRotulo}</p>}
      {mapa.estilos.length > 0 && <p className="nm-caption text-gray-300">Estilo escolhido: {mapa.estilos.join(' · ')}</p>}
      <details onToggle={event => setAberto(event.currentTarget.open)}>
        <summary className="min-h-11 cursor-pointer py-2 font-semibold text-[#f2ca50]">{candidatosSalvos ? 'Comparar os nomes salvos' : 'Comparar os nomes da lista atual'}</summary>
        <div className="space-y-2">
          <p className="nm-caption text-gray-300">A média e a faixa usam a nota de cada dia. Um dia favorável exige também nota mínima e ausência de tensão vibracional, além de não ter bloqueio. A comparação não muda a curadoria.</p>
          {aberto && <LinhasComparacaoBebe candidatos={linhas} datas={janela.datas} listaSalva={Boolean(candidatosSalvos)} />}
        </div>
      </details>
      <p className="nm-caption text-gray-300">{AVISO_JANELA}</p>
    </ReadingTopicCard>
  );
}
