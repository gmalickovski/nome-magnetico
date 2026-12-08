import React from 'react';
import ReadingTopicCard from './ReadingTopicCard.js';
import type { NascimentoArtistico } from './artistic-suggestions-client.js';
import type { LeituraNomeArtistico, MapaArtistico } from '../../../../shared/interactive-engine/ramos/artistico-mapa.js';

/**
 * Painel lateral do nome artístico. A nota de nascimento serve de referência no chat;
 * a leitura do nome escolhido continua voltada ao palco.
 */

const SINTONIA: Record<LeituraNomeArtistico['sintonia'], { rotulo: string; cor: string }> = {
  favoravel: { rotulo: 'Em harmonia com o seu Destino', cor: 'text-emerald-400' },
  neutro: { rotulo: 'Relação neutra com o seu Destino', cor: 'text-amber-300' },
  desfavoravel: { rotulo: 'Tensão Vibracional com o seu Destino', cor: 'text-red-400' },
};

function Linha({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 min-w-0">
      <span className="text-xs uppercase tracking-[0.1em] text-[#e5e2e1]/55 shrink-0">{rotulo}</span>
      <span className="text-sm text-[#e5e2e1] text-right min-w-0 break-words">{valor}</span>
    </div>
  );
}

function NomeEscolhido({ leitura, personagem }: { leitura: LeituraNomeArtistico; personagem: boolean }) {
  return (
    <>
      <ReadingTopicCard
        eyebrow="Nome escolhido"
        title={leitura.nome}
        subtitle={`Nota ${leitura.nota} · ${leitura.bloqueios.length === 0 ? 'sem bloqueios' : `bloqueio ${leitura.bloqueios.join(', ')}`}`}
      >
        <ul className="grid grid-cols-5 gap-1.5">
          {leitura.numeros.map((n) => (
            <li key={n.rotulo} className="flex min-w-0 flex-col items-center gap-0.5 rounded-xl bg-[#141414] px-1 py-2">
              <span className="font-cinzel text-lg font-bold text-[#f2ca50]">{n.numero}</span>
              <span className="text-[10px] text-[#e5e2e1]/70">{n.rotulo}</span>
            </li>
          ))}
        </ul>
        <p className={`text-xs ${SINTONIA[leitura.sintonia].cor}`}>{SINTONIA[leitura.sintonia].rotulo}</p>
      </ReadingTopicCard>

      <ReadingTopicCard eyebrow={`Referência do método para a área · Expressão ${leitura.afinidade.expressao}`} title={leitura.afinidade.nivel}>
        <p className="nm-card-text text-gray-300">{leitura.afinidade.texto}</p>
      </ReadingTopicCard>

      <ReadingTopicCard eyebrow={personagem ? 'Arquétipo do personagem' : 'Arquétipo do nome'} title={leitura.arquetipo.nome}>
        <p className="nm-card-text text-gray-300">{leitura.arquetipo.essencia}</p>
        {leitura.arcano && (
          <p className="nm-caption text-[#d7c6ff]">
            Arcano regente {leitura.arcano.numero} · {leitura.arcano.nome} · {leitura.arcano.palavraChave}
          </p>
        )}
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
}: {
  mapa: MapaArtistico;
  nascimento?: NascimentoArtistico | null;
  selecionado?: LeituraNomeArtistico | null;
}) {
  return (
    <div className="flex flex-col gap-4" data-nm-artistic-map="true">
      {nascimento && <PontoDePartida nascimento={nascimento} notaEscolhida={selecionado?.nota} />}
      {selecionado && <NomeEscolhido leitura={selecionado} personagem={mapa.personagem} />}
      {mapa.linhas.length > 0 && (
        <ReadingTopicCard
          eyebrow={mapa.personagem ? 'O personagem' : 'Seu perfil artístico'}
          subtitle="A referência para escolher o nome · atualiza a cada resposta"
        >
          <div className="flex flex-col gap-2.5">
            {mapa.linhas.map((l) => (
              <Linha key={l.rotulo} rotulo={l.rotulo} valor={l.valor} />
            ))}
          </div>
        </ReadingTopicCard>
      )}
    </div>
  );
}

export default ChatArtisticPanel;
