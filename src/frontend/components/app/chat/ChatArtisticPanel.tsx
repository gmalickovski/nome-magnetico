import { ReadingRadar } from './ReadingRadar';
import { AVISO_ARTISTICO_CONTRATOS_TEXT, precisaAvisoArtisticoContratos } from '../../../../shared/interactive-engine/ramos/artistico';
import { rotuloRelacaoComDestino } from '../../../../shared/interactive-engine/ramos/artistico-rotulos';
import { ChatPathTriangle } from './ChatPathTriangle';
import { ProductHarmonyStar } from '../../landing/ProductResultFrame';
import React from 'react';
import ReadingTopicCard from './ReadingTopicCard.js';
import type { NascimentoArtistico } from './artistic-suggestions-client.js';
import type { LeituraNomeArtistico, MapaArtistico } from '../../../../shared/interactive-engine/ramos/artistico-mapa.js';

/**
 * Painel lateral do nome artístico. A nota de nascimento serve de referência no chat;
 * a leitura do nome escolhido continua voltada ao palco.
 */

const COR_SINTONIA: Record<LeituraNomeArtistico['sintonia'], string> = {
  favoravel: 'text-emerald-400', neutro: 'text-amber-300', desfavoravel: 'text-red-400',
};

function Linha({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 min-w-0">
      <span className="text-xs uppercase tracking-[0.1em] text-[#e5e2e1]/55 shrink-0">{rotulo}</span>
      <span className="text-sm text-[#e5e2e1] text-right min-w-0 break-words">{valor}</span>
    </div>
  );
}

const ORIGEM_NUMEROS_ARTISTICOS = new Map([
  ['Destino', 'Vem da data de nascimento e não muda com o nome artístico.'],
  ['Expressão', 'Vem de todas as letras do nome escolhido. Descreve como esse nome se apresenta.'],
  ['Motivação', 'Vem das vogais do nome escolhido. É a leitura do que move por dentro.'],
  ['Missão', 'Combina Destino e Expressão. É a leitura dos talentos que o nome convida a usar.'],
  ['Impressão', 'Vem das consoantes do nome escolhido. É a leitura da primeira impressão.'],
]);

function ComoLerEstrela({ numeros }: { numeros: LeituraNomeArtistico['numeros'] }) {
  return (
    <details className="rounded-xl bg-white/[0.04] px-3 py-1">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold text-[#f2ca50]">Como ler a estrela</summary>
      <dl className="space-y-2 pb-2 nm-caption text-gray-300">
        {numeros.map(({ rotulo, numero }) => (
          <div key={rotulo}>
            <dt className="font-semibold text-gray-100">{rotulo} {numero}</dt>
            <dd>{ORIGEM_NUMEROS_ARTISTICOS.get(rotulo)}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function NomeEscolhido({ leitura, personagem, referencia }: {
  leitura: LeituraNomeArtistico; personagem: boolean; referencia?: NascimentoArtistico | null;
}) {
  const nums = leitura.numeros.map(n => n.numero);
  const base = referencia?.numeros;
  const comparar = Boolean(base && base.length === nums.length && base[0] === nums[0] &&
    [...base, ...nums].every(n => Number.isInteger(n) && n > 0) &&
    referencia?.nome.toLocaleLowerCase('pt-BR') !== leitura.nome.toLocaleLowerCase('pt-BR'));
  return (
    <>
      <ReadingTopicCard
        eyebrow="Nome escolhido"
        title={leitura.nome}
        subtitle={`Nota ${leitura.nota} · ${leitura.bloqueios.length === 0 ? 'sem bloqueios' : `bloqueio ${leitura.bloqueios.join(', ')}`}`}
      >
        {comparar && referencia && base ? (
          <>
            <p className="nm-caption text-gray-300">A estrela compara o nome de nascimento com o nome artístico escolhido. “Era” mostra o valor no nome de nascimento.</p>
            <ProductHarmonyStar play variant="dual" birthName={referencia.nome} birthScore={referencia.score} birthNums={base}
              harmonizedName={leitura.nome} harmonizedScore={leitura.nota} harmonizedNums={nums}
              comparativeLabel="Estrela comparativa entre nome de nascimento e nome artístico escolhido" />
          </>
        ) : (
          <ProductHarmonyStar play variant="birth-only" birthName={leitura.nome} birthScore={leitura.nota} birthNums={nums} />
        )}
        <ComoLerEstrela numeros={leitura.numeros} />
        <p className={`text-xs ${COR_SINTONIA[leitura.sintonia]}`}>{rotuloRelacaoComDestino(leitura.sintonia)}</p>
      </ReadingTopicCard>

      {leitura.radar && <ReadingTopicCard eyebrow="Mapa simbólico do nome artístico" subtitle="Índices do nome escolhido e da data desta análise. Não medem desempenho artístico.">
        <ReadingRadar axes={leitura.radarNascimento?.axes ?? leitura.radar}
          overlayAxes={leitura.radarNascimento ? leitura.radar : undefined}
          labels={{ expressao: 'Foco' }}
          birthScore={leitura.radarNascimento?.score ?? leitura.nota}
          overlayScore={leitura.radarNascimento ? leitura.nota : undefined}
          showNumericLabels={Boolean(leitura.radarNascimento)} />
        {leitura.radarNascimento
          ? <p className="nm-caption text-gray-300">Nome de nascimento × nome artístico escolhido. Os pontos mostram o que muda entre os dois nomes, na mesma data.</p>
          : <p className="nm-caption text-gray-300">Sem nome de nascimento confirmado para esta análise. O gráfico mostra apenas o nome escolhido.</p>}
        <p className="nm-card-text text-gray-300">Para pensar no uso artístico: a Expressão inspira como se apresentar, a Impressão fala da primeira leitura do nome e a Motivação convida a refletir sobre o que move seu trabalho.</p>
      </ReadingTopicCard>}

      <ChatPathTriangle nome={leitura.nome} />
      <ReadingTopicCard eyebrow={`Referência do método para a área · Expressão ${leitura.afinidade.expressao}`} title={leitura.afinidade.nivel}>
        <p className="nm-card-text text-gray-300">{leitura.afinidade.texto}</p>
      </ReadingTopicCard>

      <ReadingTopicCard eyebrow={personagem ? 'Arquétipo do personagem' : 'Arquétipo do nome'} title={leitura.arquetipo.nome}>
        <p className="nm-card-text text-gray-300">{leitura.arquetipo.essencia}</p>
        {leitura.arquetipo.palco && (
          <dl className="space-y-2 nm-caption text-gray-300">
            <div><dt className="font-semibold">Presença no palco</dt><dd>{leitura.arquetipo.palco.presenca}</dd></div>
            <div><dt className="font-semibold">Como pode ser percebido</dt><dd>{leitura.arquetipo.palco.publico}</dd></div>
            <div><dt className="font-semibold">Ponto de atenção</dt><dd>{leitura.arquetipo.palco.cuidado}</dd></div>
          </dl>
        )}
        {leitura.arcano && (
          <p className="nm-caption text-[#d7c6ff]">
            Arcano regente {leitura.arcano.numero} · {leitura.arcano.nome} · {leitura.arcano.palavraChave}
          </p>
        )}
      </ReadingTopicCard>

      {leitura.fasesCarreira.length > 0 && (
        <ReadingTopicCard eyebrow="Leitura complementar" title="Fases da carreira">
          <p className="nm-caption text-gray-300">Idades aproximadas do Triângulo da Vida do nome escolhido. É uma leitura simbólica, sem prever acontecimentos nem mudar a nota.</p>
          <ol className="space-y-2 nm-caption text-gray-300">
            {leitura.fasesCarreira.map((fase) => (
              <li key={fase.indice}>
                <span className="font-semibold text-gray-100">{fase.atual ? 'Fase atual' : 'Próxima fase'} · dos {fase.idadeInicio} aos {fase.idadeFim} anos</span>
                <p>Arcano de trânsito {fase.numero}{fase.titulo !== `Arcano ${fase.numero}` ? ` · ${fase.titulo}` : ''} · {fase.tema}</p>
              </li>
            ))}
          </ol>
        </ReadingTopicCard>
      )}

      <ReadingTopicCard eyebrow="Nome escolhido" title="Leituras complementares">
        <div className="space-y-3">
          {leitura.leiturasComplementares.map((bloco) => (
            <div key={bloco.titulo}>
              <h4 className="text-sm font-semibold text-gray-100">{bloco.titulo}</h4>
              <p className="nm-caption text-gray-300">{bloco.contexto}</p>
              <p className="nm-caption text-gray-300">{bloco.itens.length ? bloco.itens.join('; ') : 'Nenhum identificado nesta leitura.'}</p>
            </div>
          ))}
        </div>
      </ReadingTopicCard>
    </>
  );
}

function PontoDePartida({ nascimento, notaEscolhida }: {
  nascimento: NascimentoArtistico;
  notaEscolhida?: number;
}) {
  const diferenca = notaEscolhida === undefined ? null : notaEscolhida - nascimento.score;
  return (
    <ReadingTopicCard eyebrow="Seu nome de nascimento" title={nascimento.nome}>
      {notaEscolhida === undefined ? (
        <Linha rotulo="Nota" valor={nascimento.score} />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div className="min-w-0 rounded-xl bg-[#141414] p-2.5">
              <dt className="text-[#e5e2e1]/70">Nota de nascimento</dt>
              <dd className="font-semibold tabular-nums text-[#f2ca50]">{nascimento.score}</dd>
            </div>
            <div className="min-w-0 rounded-xl bg-[#141414] p-2.5">
              <dt className="text-[#e5e2e1]/70">Nota do nome escolhido</dt>
              <dd className="font-semibold tabular-nums text-[#f2ca50]">{notaEscolhida}</dd>
            </div>
          </dl>
          {diferenca !== null && (
            <Linha rotulo="Diferença" valor={`${diferenca > 0 ? '+' : ''}${diferenca} ${Math.abs(diferenca) === 1 ? 'ponto' : 'pontos'}`} />
          )}
        </>
      )}
      <Linha rotulo="Expressão" valor={nascimento.expressao} />
      <Linha rotulo="Destino" valor={nascimento.destino} />
      <p className="nm-caption text-[#e5e2e1]/70">O Destino vem da data de nascimento e permanece o mesmo ao escolher um nome artístico.</p>
    </ReadingTopicCard>
  );
}

export function ChatArtisticPanel({
  mapa,
  nascimento = null,
  selecionado = null,
  compararNascimento = true,
}: {
  mapa: MapaArtistico;
  nascimento?: NascimentoArtistico | null;
  selecionado?: LeituraNomeArtistico | null;
  compararNascimento?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4" data-nm-artistic-map="true">
      {nascimento && <PontoDePartida nascimento={nascimento} notaEscolhida={compararNascimento ? selecionado?.nota : undefined} />}
      {selecionado && <NomeEscolhido leitura={selecionado} personagem={mapa.personagem} referencia={compararNascimento ? nascimento : null} />}
      {mapa.linhas.length > 0 && (
        <ReadingTopicCard
          eyebrow={mapa.personagem ? 'O personagem' : 'Seu perfil artístico'}
          subtitle={mapa.origem === 'salva' ? 'Respostas registradas nesta análise' : 'A referência para escolher o nome · atualiza a cada resposta'}
        >
          <div className="flex flex-col gap-2.5">
            {mapa.linhas.map((l) => (
              <Linha key={l.rotulo} rotulo={l.rotulo} valor={l.valor} />
            ))}
          </div>
        </ReadingTopicCard>
      )}
      {precisaAvisoArtisticoContratos('artistico', mapa.outrosUsos) && (
        <ReadingTopicCard eyebrow="Informação de uso" title="Nome civil em documentos">
          <p className="nm-caption text-gray-300">{AVISO_ARTISTICO_CONTRATOS_TEXT}</p>
        </ReadingTopicCard>
      )}
    </div>
  );
}

export default ChatArtisticPanel;
