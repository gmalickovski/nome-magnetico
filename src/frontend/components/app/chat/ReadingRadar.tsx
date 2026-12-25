import { RADAR_SERIES_FILL_OPACITY } from '../../../../shared/interactive-engine/radar-visual';
import { getCanonicalGlossaryBySlug, GLOSSARY_CATEGORY_LABELS } from '../../../../shared/glossary/canonical-terms';
import React, { useId } from 'react';
import type { RadarAxesData } from './chat-types.js';
import { getScoreTierVisual } from '../../landing/score-tier-visual.js';

export interface ReadingRadarProps {
  axes: RadarAxesData;
  overlayAxes?: RadarAxesData | null;
  /** Eixos sem dado exibem a dependência da data, sem pontos ou sobreposição no gráfico. */
  unavailableAxes?: readonly (keyof RadarAxesData)[];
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

// Preserve the five-axis geometry; crop only the empty SVG space now that full
// labels live in the table rather than outside the pentagon.
const RADAR_VIEW_BOX = '112 42 576 487';
const CX = 400;
const CY = 305;
const RADIUS = 168;

type Placement = 'top' | 'side' | 'bottom';

const AXIS_SLUGS: Record<string, string> = { expressao: 'foco-do-momento', motivacao: 'equilibrio-da-alma', destino: 'sintonia-de-destino', harmonia_triangulo: 'magnetismo-social', sequencias: 'fluidez' };

const AXIS_CONFIG: ReadonlyArray<{
  key: keyof RadarAxesData;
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

function getVal(axes: RadarAxesData, key: keyof RadarAxesData): number {
  return axes[key] ?? 0.35;
}

function getCoords(val: number, angle: number, radius = RADIUS) {
  const safeVal = Math.max(0.08, Math.min(1.0, val));
  const r = radius * safeVal;
  return { x: CX + r * Math.cos(angle), y: CY + r * Math.sin(angle) };
}

export function ReadingRadar({
  axes,
  overlayAxes = null,
  unavailableAxes = [],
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
  const activeRadius = isDashboard ? 212 : RADIUS;

  const birthVisual = getScoreTierVisual(birthScore);
  const isPartial = unavailableAxes.length > 0;
  const overlayVisual = !isPartial && overlayAxes && overlayScore != null
    ? getScoreTierVisual(overlayScore)
    : null;
  const comparisonAxes = overlayVisual ? overlayAxes : null;
  const showDelta = Boolean(showNumericLabels && comparisonAxes);
  const axisRows = AXIS_CONFIG.map(axis => {
    const before = unavailableAxes.includes(axis.key) ? null : Math.round(getVal(axes, axis.key) * 100);
    const after = comparisonAxes ? Math.round(getVal(comparisonAxes, axis.key) * 100) : null;
    const delta = before === null || after === null ? 0 : after - before;
    return {
      axis,
      label: labels?.[axis.key] ?? axis.label,
      before,
      after,
      delta,
      deltaText: delta > 0 ? `+${delta}` : delta < 0 ? `−${Math.abs(delta)}` : '0',
    };
  });

  const polygonPoints = (data: RadarAxesData) =>
    AXIS_CONFIG.map((axis) => {
      const { x, y } = getCoords(getVal(data, axis.key), axis.angle, activeRadius);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');

  const basePoints = isPartial ? null : polygonPoints(axes);
  const overlayPoints = comparisonAxes ? polygonPoints(comparisonAxes) : null;

  return (
    <div className={`w-full min-w-0 flex flex-col items-center select-none ${className}`}>
      <svg
        viewBox={RADAR_VIEW_BOX}
        className={`nm-radar-svg ${
          isDashboard ? 'nm-radar-svg--dashboard w-full max-w-[620px]' : 'w-full max-w-[560px]'
        } h-auto block`}
        role="img"
        aria-label="Mapa de alinhamento vibracional cabalístico"
        focusable="false"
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

        {basePoints && (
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
        )}

        {axisRows.map(({ axis, before }) => {
          if (before === null) return null;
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

        {comparisonAxes && overlayVisual &&
          AXIS_CONFIG.map((axis) => {
            const { x, y } = getCoords(getVal(comparisonAxes, axis.key), axis.angle, activeRadius);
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

        {axisRows.map(({ axis, before, delta, deltaText }) => {
          if (before === null) return null;
          const offset = isDashboard ? (axis.placement === 'side' ? 22 : 24) : axis.offset;
          const r = activeRadius + offset;
          const x = CX + r * Math.cos(axis.angle) + axis.dx;
          const y = CY + r * Math.sin(axis.angle);
          const color = showDelta && delta < 0
            ? '#ef4444'
            : showDelta && delta > 0 && overlayVisual ? overlayVisual.text : '#f2ca50';

          return (
            <text
              key={axis.key}
              x={x}
              y={y}
              textAnchor={axis.anchor}
              dominantBaseline="central"
              fill={color}
              fontFamily="Inter, sans-serif"
              className="nm-radar-value"
              style={{ fontSize: 'max(27px, var(--nm-type-chart-label, 27px))' }}
              fontWeight={800}
            >
              {showDelta ? deltaText : before}
            </text>
          );
        })}
      </svg>

      <table className="w-full max-w-[480px] table-fixed border-collapse text-left text-xs leading-4 text-[#e5e2e1]">
        <caption className="sr-only">Valores dos eixos do Mapa Vibracional</caption>
        <thead className="border-b border-white/15 text-[#d0d5de]">
          <tr>
            <th scope="col" className="py-1.5 pr-1 font-semibold">Eixo</th>
            {comparisonAxes ? (
              <>
                <th scope="col" className="w-[15%] py-1.5 text-right font-semibold">Antes</th>
                <th scope="col" className="w-[17%] py-1.5 text-right font-semibold">Depois</th>
                <th scope="col" className="w-[22%] py-1.5 text-right font-semibold">Variação</th>
              </>
            ) : (
              <th scope="col" className={`${isPartial ? 'w-[36%]' : 'w-[26%]'} py-1.5 text-right font-semibold`}>Valor</th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/10">
          {axisRows.map(({ axis, label, before, after, deltaText }) => {
            const term = glossaryLinks ? getCanonicalGlossaryBySlug(AXIS_SLUGS[axis.key]) : null;
            return (
              <tr key={axis.key}>
                <th scope="row" className="py-1.5 pr-1.5 font-medium [overflow-wrap:anywhere]">
                  {term ? (
                    <a
                      href={`/app/glossario/${term.slug}`}
                      data-glossary-slug={term.slug}
                      data-glossary-term={term.term}
                      data-glossary-summary={term.shortSummary}
                      data-glossary-category={GLOSSARY_CATEGORY_LABELS[term.category]}
                      className="nm-glossary-link underline decoration-dotted underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#bea5ff]"
                    >
                      {label}
                    </a>
                  ) : label}
                </th>
                <td className="py-1.5 text-right tabular-nums">
                  {before ?? 'Depende da data'}
                </td>
                {after !== null && (
                  <>
                    <td className="py-1.5 text-right tabular-nums">{after}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{deltaText}</td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default ReadingRadar;
