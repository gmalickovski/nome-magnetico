import React from 'react';
import ReadingTopicCard from './ReadingTopicCard.js';
import type { LeituraNomeArtistico, MapaArtistico } from '../../../../shared/interactive-engine/ramos/artistico-mapa.js';

/**
 * Painel lateral do nome artístico (DEV-359). Não compara com o nome civil: mostra o perfil
 * artístico conforme a entrevista avança e, ao escolher um nome, a leitura dele para o palco.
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

      <ReadingTopicCard eyebrow={`Para a sua área · Expressão ${leitura.afinidade.expressao}`} title={leitura.afinidade.nivel}>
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

export function ChatArtisticPanel({
  mapa,
  selecionado = null,
}: {
  mapa: MapaArtistico;
  selecionado?: LeituraNomeArtistico | null;
}) {
  return (
    <div className="flex flex-col gap-4" data-nm-artistic-map="true">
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
