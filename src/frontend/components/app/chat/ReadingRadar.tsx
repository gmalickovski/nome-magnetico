import { RADAR_SERIES_FILL_OPACITY } from '../../../../shared/interactive-engine/radar-visual';
import { getCanonicalGlossaryBySlug, GLOSSARY_CATEGORY_LABELS } from '../../../../shared/glossary/canonical-terms';
import React, { useId } from 'react';
import type { RadarAxesData } from './chat-types.js';
import { getScoreTierVisual } from '../../landing/score-tier-visual.js';

export interface ReadingRadarProps {
  axes: RadarAxesData;
  overlayAxes?: RadarAxesData | null;
  /** Score do nome de nascimento (define a cor da linha e preenchimento base) */
  birthScore?: number;
  /** Score da sugestão selecionada (define a cor da linha e preenchimento de sobreposição) */
  overlayScore?: number | null;
  /** Rótulos dinâmicos dos eixos (ex.: Foco: Carreira) */
  labels?: Record<string, string>;
  /** Desabilita artigos do radar Social quando o caminho usa linguagem própria. */
  glossaryLinks?: boolean;
  /** Exibe deltas numéricos (+30, etc.) nas pontas quando há sobreposição */
  showNumericLabels?: boolean;
  /** Variante de escala: 'panel' (padrão lateral/drawer) ou 'dashboard' (pentágono ampliado no card) */
  variant?: 'panel' | 'dashboard';
  className?: string;
}

/**
 * DEV-265: mesma escala e proporção da Estrela de Harmonização
 * (viewBox largo, raio ~190, rótulo 21px, número 24px, max-width 580px).
 * Rótulo + valor ficam empilhados FORA do pentágono; o valor fica sempre
 * do lado mais próximo do vértice, então nunca cruza linha nem texto.
 */
const VB_X = -44;
const VB_Y = 10;
const VB_W = 888;
const VB_H = 580;
const CX = 400;
const CY = 305;
const RADIUS = 168;
const LINE_GAP = 42;
const LABEL_LINE_HEIGHT = 36;

type Placement = 'top' | 'side' | 'bottom';

const AXIS_SLUGS: Record<string, string> = { expressao: 'foco-do-momento', motivacao: 'equilibrio-da-alma', destino: 'sintonia-de-destino', harmonia_triangulo: 'magnetismo-social', sequencias: 'fluidez' };

const AXIS_CONFIG: ReadonlyArray<{
  key: string;
  label: string;
  angle: number;
  anchor: 'middle' | 'start' | 'end';
  placement: Placement;
  offset: number;
  dx: number;
}> = [
  { key: 'expressao', label: 'Foco do Momento', angle: -Math.PI / 2, anchor: 'middle', placement: 'top', offset: 30, dx: 0 },
  { key: 'motivacao', label: 'Equilíbrio da Alma', angle: -Math.PI / 2 + (2 * Math.PI) / 5, anchor: 'start', placement: 'side', offset: 22, dx: 6 },
  { key: 'destino', label: 'Sintonia de Destino', angle: -Math.PI / 2 + (4 * Math.PI) / 5, anchor: 'start', placement: 'bottom', offset: 28, dx: 4 },
  { key: 'harmonia_triangulo', label: 'Magnetismo Social', angle: -Math.PI / 2 + (6 * Math.PI) / 5, anchor: 'end', placement: 'bottom', offset: 28, dx: -4 },
  { key: 'sequencias', label: 'Fluidez', angle: -Math.PI / 2 + (8 * Math.PI) / 5, anchor: 'end', placement: 'side', offset: 22, dx: -6 },
];

function splitRadarLabelLines(label: string, placement: Placement): string[] {
  if (placement === 'top' || label.length <= 12 || !label.includes(' ')) {
    return [label];
  }
  const mid = label.length / 2;
  let bestIdx = -1;
  let bestDist = Infinity;
  for (let i = 0; i < label.length; i++) {
    if (label[i] === ' ') {
      const dist = Math.abs(i - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
  }
  if (bestIdx <= 0 || bestIdx >= label.length - 1) return [label];
  return [label.slice(0, bestIdx), label.slice(bestIdx + 1)];
}

function getVal(axes: RadarAxesData, key: string): number {
  return axes[key as keyof RadarAxesData] ?? 0.35;
}

function getCoords(val: number, angle: number, radius = RADIUS) {
  const safeVal = Math.max(0.08, Math.min(1.0, val));
  const r = radius * safeVal;
  return { x: CX + r * Math.cos(angle), y: CY + r * Math.sin(angle) };
}

export function ReadingRadar({
  axes,
  overlayAxes = null,
  birthScore = 60,
  overlayScore = null,
  labels,
  glossaryLinks = true,
  showNumericLabels = false,
  variant = 'panel',
  className = '',
}: ReadingRadarProps) {
  const glowId = `radar-glow-${useId().replace(/:/g, '')}`;
  const rings = [0.25, 0.5, 0.75, 1.0];

  const isDashboard = variant === 'dashboard';
  const vbX = isDashboard ? -24 : VB_X;
  const vbY = isDashboard ? -4 : VB_Y;
  const vbW = isDashboard ? 848 : VB_W;
  const vbH = isDashboard ? 596 : VB_H;
  const activeRadius = isDashboard ? 212 : RADIUS;
  const lineGap = isDashboard ? 36 : LINE_GAP;
  const labelLineHeight = isDashboard ? 30 : LABEL_LINE_HEIGHT;

  const birthVisual = getScoreTierVisual(birthScore);
  const overlayVisual = overlayAxes && overlayScore != null ? getScoreTierVisual(overlayScore) : null;
  const showDelta = Boolean(showNumericLabels && overlayAxes && overlayVisual);

  const polygonPoints = (data: RadarAxesData) =>
    AXIS_CONFIG.map((axis) => {
      const { x, y } = getCoords(getVal(data, axis.key), axis.angle, activeRadius);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');

  const basePoints = polygonPoints(axes);
  const overlayPoints = overlayAxes ? polygonPoints(overlayAxes) : null;

  return (
    <div className={`w-full min-w-0 flex flex-col items-center select-none ${className}`}>
      <svg
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        className={`nm-radar-svg ${
          isDashboard ? 'nm-radar-svg--dashboard w-full max-w-[620px]' : 'w-full max-w-[560px]'
        } h-auto block`}
        role="group"
        aria-label="Mapa de alinhamento vibracional cabalístico"
      >
        <defs>
          <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {rings.map((ringVal) => (
          <polygon
            key={`ring-${ringVal}`}
            points={AXIS_CONFIG.map((axis) => {
              const { x, y } = getCoords(ringVal, axis.angle, activeRadius);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            }).join(' ')}
            fill="none"
            stroke="rgba(255, 255, 255, 0.08)"
            strokeWidth="1.6"
          />
        ))}

        {AXIS_CONFIG.map((axis) => {
          const { x, y } = getCoords(1.0, axis.angle, activeRadius);
          return (
            <line key={`axis-${axis.key}`} x1={CX} y1={CY} x2={x} y2={y} stroke="rgba(255, 255, 255, 0.12)" strokeWidth="1.6" />
          );
        })}

        <polygon
          points={basePoints}
          className="transition-all duration-700 ease-out"
          fill={birthVisual.stroke}
          fillOpacity={RADAR_SERIES_FILL_OPACITY}
          stroke={birthVisual.stroke}
          strokeWidth="1.8"
          strokeDasharray="2 5"
          strokeLinejoin="round"
          strokeOpacity="1"
        />

        {AXIS_CONFIG.map((axis) => {
          const { x, y } = getCoords(getVal(axes, axis.key), axis.angle, activeRadius);
          return (
            <circle
              key={`dot-b-${axis.key}`}
              cx={x}
              cy={y}
              r="5"
              fill={birthVisual.stroke}
              opacity="1"
              className="transition-all duration-700 ease-out"
            />
          );
        })}

        {overlayPoints && overlayVisual && (
          <polygon
            points={overlayPoints}
            className="transition-all duration-700 ease-out"
            fill={overlayVisual.stroke}
            fillOpacity={RADAR_SERIES_FILL_OPACITY}
            stroke={overlayVisual.stroke}
            strokeWidth="3.4"
            strokeLinejoin="round"
            filter={`url(#${glowId})`}
          />
        )}

        {overlayAxes && overlayVisual &&
          AXIS_CONFIG.map((axis) => {
            const { x, y } = getCoords(getVal(overlayAxes, axis.key), axis.angle, activeRadius);
            return (
              <circle
                key={`dot-o-${axis.key}`}
                cx={x}
                cy={y}
                r="7"
                fill={overlayVisual.stroke}
                className="transition-all duration-700 ease-out"
              />
            );
          })}

        {/* Rótulo + valor empilhados fora do pentágono (valor sempre visível nas 5 pontas) */}
        {AXIS_CONFIG.map((axis) => {
          const axisOffset = isDashboard ? (axis.placement === 'side' ? 22 : 24) : axis.offset;
          const r = activeRadius + axisOffset;
          const gx = CX + r * Math.cos(axis.angle) + axis.dx;
          const gy = CY + r * Math.sin(axis.angle);
          const labelText = labels?.[axis.key] ?? axis.label;
          const term = getCanonicalGlossaryBySlug(AXIS_SLUGS[axis.key])!;

          const base = Math.round(getVal(axes, axis.key) * 100);
          let valueText: string;
          let valueColor: string;
          if (showDelta && overlayAxes && overlayVisual) {
            const delta = Math.round(getVal(overlayAxes, axis.key) * 100) - base;
            if (delta > 0) {
              valueText = `+${delta} pts`;
              valueColor = overlayVisual.text;
            } else if (delta < 0) {
              valueText = `${delta} pts`;
              valueColor = '#ef4444'; // Vermelho para variação negativa
            } else {
              valueText = '0 pts';
              valueColor = '#f2ca50'; // Dourado quando não mudar (0%)
            }
          } else {
            valueText = `${base}`;
            valueColor = '#f2ca50'; // Dourado para valores base
          }

          // Valor do lado do vértice; rótulo quebrado com folga para nunca encostar na borda.
          const lines = splitRadarLabelLines(labelText, axis.placement);
          let valueY = gy;
          let labelY = gy;
          if (axis.placement === 'top') {
            valueY = gy;
            labelY = gy - lineGap - (lines.length - 1) * labelLineHeight;
          } else if (axis.placement === 'bottom') {
            valueY = gy;
            labelY = gy + lineGap;
          } else {
            labelY = gy - (lines.length > 1 ? Math.round(lineGap * 0.9) : Math.round(lineGap * 0.52));
            valueY = labelY + (lines.length - 1) * labelLineHeight + lineGap;
          }

          const label = (
            <text
              x={gx}
              y={labelY}
              textAnchor={axis.anchor}
              dominantBaseline="central"
              fill="#d0d5de"
              fontFamily="Inter, sans-serif"
              className={`nm-radar-label${glossaryLinks ? ' underline decoration-dotted underline-offset-4' : ''}`}
              fontWeight={700}
            >
              {lines.map((line, idx) => (
                <tspan key={idx} x={gx} y={labelY + idx * labelLineHeight}>
                  {line}
                </tspan>
              ))}
            </text>
          );
          return (
            <g key={`lbl-${axis.key}`}>
              {glossaryLinks ? (
                <a href={`/app/glossario/${term.slug}`} data-glossary-slug={term.slug} data-glossary-term={term.term} data-glossary-summary={term.shortSummary} data-glossary-category={GLOSSARY_CATEGORY_LABELS[term.category]} aria-label={`Significado de ${labelText}`} className="nm-glossary-link focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#bea5ff]">
                  {label}
                </a>
              ) : label}
              <text
                x={gx}
                y={valueY}
                textAnchor={axis.anchor}
                dominantBaseline="central"
                fill={valueColor}
                fontFamily="Inter, sans-serif"
                className="nm-radar-value"
                fontWeight={800}
              >
                {valueText}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default ReadingRadar;
