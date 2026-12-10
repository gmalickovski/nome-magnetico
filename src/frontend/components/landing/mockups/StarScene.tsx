import { AnalysisPanelContent } from './AnalysisPanelMock.js';
import { MockupSceneShell } from './MockupSceneShell.js';
import {
  RESULT_SCRIPTS,
  STAR_SCENE_STEPS,
  type StarSceneAction,
} from './result-scripts.js';
import type { MockupDevice, MockupTheme } from './types.js';
import { useMockupTimeline } from './useMockupTimeline.js';
import './mockup-animations.css';

export interface StarSceneProps {
  device?: MockupDevice;
  theme?: MockupTheme;
  srSummary?: string;
  forceReducedMotion?: boolean;
  showStatusPill?: boolean;
  className?: string;
}

/**
 * Cena da Estrela Cabalística usando `ProductHarmonyStar` + `ChatScorePanelCard` reais.
 * Evolui da estrela do nascimento (cor da faixa) -> números trocando -> dupla estrela comparativa.
 */
export function StarScene({
  device = 'both',
  theme = 'social',
  srSummary,
  forceReducedMotion = false,
  showStatusPill = false,
  className = '',
}: StarSceneProps) {
  const data = RESULT_SCRIPTS[theme];
  const timeline = useMockupTimeline<StarSceneAction>({
    steps: STAR_SCENE_STEPS,
    loopPauseMs: 3000,
    forceReducedMotion,
  });

  const action = timeline.currentAction ?? 'birth_only';
  const showDual = action !== 'birth_only';

  const stepLabel =
    action === 'birth_only'
      ? 'Estrela do nascimento · passo 1/3'
      : action === 'morph_numbers'
        ? 'Números harmonizados · passo 2/3'
        : 'Comparativo completo · passo 3/3';

  const framelessContent = (
    <div className="mx-auto w-full max-w-[min(100%,24rem)]">
      <AnalysisPanelContent theme={theme} dual={showDual} showArchetype={false} />
    </div>
  );

  return (
    <MockupSceneShell
      sceneName="star"
      theme={theme}
      device={device}
      timeline={timeline}
      framelessContent={framelessContent}
      statusLabel={stepLabel}
      showStatusPill={showStatusPill}
      className={className}
      srSummary={
        srSummary ??
        `Comparação da Estrela Cabalística: ${data.birth.nome} (nota ${data.birth.nota}) evoluindo para ${data.harmonized.nome} (nota ${data.harmonized.nota}) com os 5 números destacados.`
      }
    />
  );
}

export default StarScene;
