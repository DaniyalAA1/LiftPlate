import { useState } from 'react'
import { formatDay } from './formatDay.ts'
import type { WeightUnit } from './sessions.ts'
import { formatMetric, type HistoryMetric, type HistoryPoint } from './workoutHistory.ts'

const WIDTH = 320
const HEIGHT = 160
const LEFT = 44
const BOTTOM = 20
const TOP = 8
const GAP = 2

/** A round number at or above the largest value, so the top grid line reads cleanly. */
function niceMax(value: number): number {
  if (value <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 2.5, 5, 10].find((each) => each * power >= value) ?? 10
  return step * power
}

/** "4.3k" for the axis, where space is short. */
function shortNumber(value: number): string {
  if (value >= 10000) return `${Math.round(value / 1000)}k`
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`
  return String(value)
}

/** A bar with 4px rounded top corners, standing on the baseline. */
function barPath(x: number, width: number, top: number, base: number): string {
  const radius = Math.min(4, width / 2, base - top)
  return `M${x} ${base} V${top + radius} Q${x} ${top} ${x + radius} ${top} H${x + width - radius} Q${x + width} ${top} ${x + width} ${top + radius} V${base} Z`
}

type ChartProps = {
  points: HistoryPoint[]
  metric: HistoryMetric
  unit: WeightUnit
  /** What the graph shows, such as "Volume each time you did Arm day". */
  title: string
}

/** One bar per workout, oldest on the left; tap a bar for its date and number. */
export function ProgressChart({ points, metric, unit, title }: ChartProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [asList, setAsList] = useState(false)
  const selected = points.find((point) => point.sessionId === selectedId) ?? points.at(-1)
  const max = niceMax(Math.max(...points.map((point) => point[metric])))
  const base = HEIGHT - BOTTOM
  const plotWidth = WIDTH - LEFT
  const slot = plotWidth / Math.max(points.length, 1)
  const barWidth = Math.max(2, Math.min(28, slot - GAP))
  const y = (value: number) => base - ((base - TOP) * value) / max

  return (
    <figure className="progress-chart">
      {selected && (
        <p className="progress-readout" aria-live="polite">
          <strong>{formatMetric(selected[metric], metric, unit)}</strong>
          <span>{formatDay(selected.date)}</span>
        </p>
      )}
      {asList ? (
        <table className="progress-table">
          <caption className="visually-hidden">{title}</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Amount</th>
            </tr>
          </thead>
          <tbody>
            {[...points].reverse().map((point) => (
              <tr key={point.sessionId}>
                <td>{formatDay(point.date)}</td>
                <td>{formatMetric(point[metric], metric, unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={title}>
          {[0, 0.5, 1].map((share) => (
            <g key={share} className="progress-grid">
              <line x1={LEFT} x2={WIDTH} y1={y(max * share)} y2={y(max * share)} />
              <text x={LEFT - 6} y={y(max * share) + 4} textAnchor="end">
                {shortNumber(max * share)}
              </text>
            </g>
          ))}
          {points.map((point, index) => {
            const center = LEFT + slot * index + slot / 2
            const isSelected = point.sessionId === selected?.sessionId
            return (
              <g
                key={point.sessionId}
                className={`progress-bar${isSelected ? ' is-selected' : ''}`}
                onClick={() => setSelectedId(point.sessionId)}
                onMouseEnter={() => setSelectedId(point.sessionId)}
              >
                {/* The whole column is the target, much bigger than a thin bar. */}
                <rect
                  className="progress-hit"
                  x={LEFT + slot * index}
                  y={TOP}
                  width={slot}
                  height={base - TOP}
                />
                {point[metric] > 0 && (
                  <path d={barPath(center - barWidth / 2, barWidth, y(point[metric]), base)} />
                )}
              </g>
            )
          })}
          {points.length > 0 && (
            <g className="progress-dates">
              <text x={LEFT} y={HEIGHT - 4} textAnchor="start">
                {formatDay(points[0].date)}
              </text>
              {points.length > 1 && (
                <text x={WIDTH} y={HEIGHT - 4} textAnchor="end">
                  {formatDay(points.at(-1)!.date)}
                </text>
              )}
            </g>
          )}
        </svg>
      )}
      <button type="button" className="link-button" onClick={() => setAsList(!asList)}>
        {asList ? 'Show as a graph' : 'Show as a list'}
      </button>
    </figure>
  )
}
