import React from 'react';
import type { ResultPanelData } from './chat-types.js';
import {
  ProductHarmonyStar,
  harmonyStarNumsFromPanel,
} from '../../landing/ProductResultFrame.js';
import { getScoreTierVisual } from '../../landing/score-tier-visual.js';
import ReadingTopicCard from './ReadingTopicCard.js';
import { useLeituraTelas } from '../../../lib/useLeituraTelas.js';

type StarTipKey = 'destino' | 'expressao' | 'motivacao' | 'missao' | 'impressao';

const STAR_DIMENSION_META: ReadonlyArray<{
  key: StarTipKey;
  label: string;
  fallback: string;
}> = [
  {
    key: 'destino',
    label: 'Destino',
    fallback:
      'Calculado pela data de nascimento (imutável). Representa sua estrada evolutiva e os aprendizados centrais da jornada.',
  },
  {
    key: 'expressao',
    label: 'Expressão',
    fallback:
      'Soma das letras do nome em uso. Revela como você manifesta seus talentos e projeta sua força no mundo.',
  },
  {
    key: 'motivacao',
    label: 'Motivação',
    fallback:
      'Vibração das vogais do nome. Traduz o impulso íntimo da alma e o que nutre suas escolhas.',
  },
  {
    key: 'missao',
    label: 'Missão',
    fallback:
      'Síntese entre Destino e Expressão. Aponta sua vocação prática e o propósito maior de realização.',
  },
  {
    key: 'impressao',
    label: 'Impressão',
    fallback:
      'Vibração das consoantes do nome. Reflete a primeira impressão que sua assinatura transmite ao mundo.',
  },
];

export interface ChatHarmonyStarPanelProps {
  birthPanel: ResultPanelData;
  harmonizedPanel?: ResultPanelData | null;
  isSuggestion: boolean;
  onResetToBase?: () => void;
  className?: string;
}

/** Estrela cabalística do painel lateral — mesmo componente da landing. */
export function ChatHarmonyStarPanel({
  birthPanel,
  harmonizedPanel = null,
  isSuggestion,
  onResetToBase,
  className = '',
}: ChatHarmonyStarPanelProps) {
  const leitura = useLeituraTelas();
  const dual = isSuggestion && Boolean(harmonizedPanel);
  const activePanel = dual && harmonizedPanel ? harmonizedPanel : birthPanel;
  const birthVisual = getScoreTierVisual(birthPanel.score);
  const activeVisual = getScoreTierVisual(activePanel.score);

  return (
    <ReadingTopicCard
      eyebrow="Estrela Cabalística"
      subtitle="Os 5 números essenciais do seu campo vibracional"
      className={className}
    >
      {dual && harmonizedPanel ? (
        <ProductHarmonyStar
          play
          variant="dual"
          birthName={birthPanel.nome}
          birthScore={birthPanel.score}
          birthNums={harmonyStarNumsFromPanel(birthPanel)}
          harmonizedName={harmonizedPanel.nome}
          harmonizedScore={harmonizedPanel.score}
          harmonizedNums={harmonyStarNumsFromPanel(harmonizedPanel)}
        />
      ) : (
        <ProductHarmonyStar
          play
          variant="birth-only"
          birthName={birthPanel.nome}
          birthScore={birthPanel.score}
          birthNums={harmonyStarNumsFromPanel(birthPanel)}
        />
      )}

      <div className="w-full pt-3.5 border-t border-white/[0.06] space-y-3.5 text-left">
        {STAR_DIMENSION_META.map((item) => {
          const activeVal = activePanel[item.key];
          const birthVal = birthPanel[item.key];
          const archetipo = leitura.rotuloEstrela[activeVal];
          const changed = dual && birthVal !== activeVal;
          const meaning =
            leitura.significadoEstrela[item.key][activeVal] ?? item.fallback;

          return (
            <div key={item.key} className="space-y-1 text-left">
              <p className="nm-reading-item-title font-inter font-semibold text-[#f2ca50] text-base leading-snug">
                {item.label}{' '}
                <span className="font-bold" style={{ color: activeVisual.text }}>
                  = {activeVal}
                </span>
                {changed && (
                  <span className="text-xs font-normal text-gray-400 ml-1.5">
                    (antes:{' '}
                    <span className="font-semibold" style={{ color: birthVisual.text }}>
                      {birthVal}
                    </span>
                    )
                  </span>
                )}
                {archetipo && (
                  <span className="text-xs font-normal text-[#bea5ff] ml-1.5">
                    · {archetipo}
                  </span>
                )}
              </p>
              <p className="nm-card-text text-gray-300">{meaning}</p>
            </div>
          );
        })}
      </div>
    </ReadingTopicCard>
  );
}

export default ChatHarmonyStarPanel;
