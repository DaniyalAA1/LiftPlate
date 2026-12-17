import { useState } from 'react'
import { kgToPounds } from '../profile/profileForm.ts'
import type { Units } from '../profile/profileTypes.ts'
import { formatDay } from '../train/formatDay.ts'
import type { CalorieDay } from './calorieHistory.ts'
import { describeWeighIn, formatWeight, type TrendPoint } from './weightLog.ts'

const WIDTH = 320
const HEIGHT = 170
const LEFT = 44
const RIGHT = 6
const TOP = 10
const BOTTOM = 20
const BASE = HEIGHT - BOTTOM
const DAY_MS = 86400000

const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')

function dayNumber(date: string): number {
  return Date.parse(`${date}T00:00:00Z`) / DAY_MS
}

/** Places dates across the plot, from the range's first day to its last. */
function dateScale(from: string, to: string) {
  const start = dayNumber(from)
  const days = Math.max(1, dayNumber(to) - start)
  const plotWidth = WIDTH - LEFT - RIGHT
  return {
    x: (date: string) => LEFT + (plotWidth * (dayNumber(date) - start)) / days,
    dayWidth: plotWidth / (days + 1),
  }
}

/** Evenly spaced round values covering low to high, such as 205, 207.5, 210. */
function gridValues(low: number, high: number): number[] {
  const rough = (high - low) / 2
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = ([1, 2, 2.5, 5, 10].find((each) => each * power >= rough) ?? 10) * power
  const first = Math.floor(low / step) * step
  const values: number[] = []
  for (let value = first; value < high + step; value += step) values.push(value)
  return values
}

function shortNumber(value: number): string {
  return Number.isInteger(value) ? value.toLocaleString('en-US') : value.toFixed(1)
}

function DateLabels({ from, to }: { from: string; to: string }) {
  return (
    <g className="progress-dates">
      <text x={LEFT} y={HEIGHT - 4} textAnchor="start">
        {formatDay(from)}
      </text>
      <text x={WIDTH - RIGHT} y={HEIGHT - 4} textAnchor="end">
        {formatDay(to)}
      </text>
    </g>
  )
}

/** Hit areas reaching halfway to each neighbor, so a tap anywhere near a day picks it. */
function hitSlices(xs: number[]): { left: number; width: number }[] {
  return xs.map((x, index) => {
    const left = index === 0 ? LEFT : (xs[index - 1] + x) / 2
    const right = index === xs.length - 1 ? WIDTH - RIGHT : (x + xs[index + 1]) / 2
    return { left, width: Math.max(1, right - left) }
  })
}

type WeightChartProps = {
  points: TrendPoint[]
  from: string
  to: string
  units: Units
  onRemove: (date: string) => void
}

/** Each weigh-in as a dot and the smoothed trend as a line; tap for a day's numbers. */
export function WeightChart({ points, from, to, units, onRemove }: WeightChartProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [asList, setAsList] = useState(false)
  const selected = points.find((point) => point.date === selectedDate) ?? points.at(-1)
  const shown = (kg: number) => (units === 'imperial' ? kgToPounds(kg) : kg)
  const values = points.flatMap((point) =>
    point.trendKg === null ? [shown(point.kg)] : [shown(point.kg), shown(point.trendKg)],
  )
  const anyAfterEating = points.some((point) => !point.counted)
  // At least a couple of pounds (or a kilogram) of height, so small wiggles look small.
  const minimumSpan = units === 'imperial' ? 4 : 2
  const middle = (Math.min(...values) + Math.max(...values)) / 2
  const span = Math.max(minimumSpan, Math.max(...values) - Math.min(...values))
  const grid = gridValues(middle - span / 2, middle + span / 2)
  const low = grid[0]
  const high = grid.at(-1)!
  const y = (value: number) => BASE - ((BASE - TOP) * (value - low)) / (high - low)
  const { x } = dateScale(from, to)
  const xs = points.map((point) => x(point.date))
  // The line runs through the weigh-ins that count; one after eating leaves it alone.
  const trendPath = points
    .flatMap((point, index) =>
      point.counted && point.trendKg !== null ? [`${xs[index]} ${y(shown(point.trendKg))}`] : [],
    )
    .map((spot, index) => `${index === 0 ? 'M' : 'L'}${spot}`)
    .join(' ')

  return (
    <figure className="progress-chart trend-chart">
      {selected && (
        <p className="progress-readout" aria-live="polite">
          <strong>{formatWeight(selected.kg, units)}</strong>
          <span>
            {selected.trendKg !== null && `trend ${formatWeight(selected.trendKg, units)} · `}
            {formatDay(selected.date)}
            {describeWeighIn(selected) && `, ${describeWeighIn(selected)}`}
            {!selected.counted && ' (not in the trend)'}
          </span>
        </p>
      )}
      <p className="trend-legend" aria-hidden="true">
        <span className="trend-key-dot" /> Weigh-in <span className="trend-key-line" /> Trend
        {anyAfterEating && (
          <>
            <span className="trend-key-dot is-after-eating" /> After eating, left out
          </>
        )}
      </p>
      {asList ? (
        <table className="progress-table">
          <caption className="visually-hidden">Your weigh-ins</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Weight</th>
              <th scope="col">Trend</th>
              <th scope="col">
                <span className="visually-hidden">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {[...points].reverse().map((point) => (
              <tr key={point.date}>
                <td>
                  {formatDay(point.date)}
                  {describeWeighIn(point) && (
                    <span className="weigh-in-details">{describeWeighIn(point)}</span>
                  )}
                </td>
                <td>{formatWeight(point.kg, units)}</td>
                <td>
                  {!point.counted
                    ? 'Left out'
                    : point.trendKg === null
                      ? ''
                      : formatWeight(point.trendKg, units)}
                </td>
                <td>
                  <button
                    type="button"
                    className="small-button"
                    aria-label={`Remove the weigh-in on ${formatDay(point.date)}`}
                    onClick={() => onRemove(point.date)}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={`Your weight from ${formatDay(from)} to ${formatDay(to)}, with its trend`}
        >
          {grid.map((value) => (
            <g key={value} className="progress-grid">
              <line x1={LEFT} x2={WIDTH - RIGHT} y1={y(value)} y2={y(value)} />
              <text x={LEFT - 6} y={y(value) + 4} textAnchor="end">
                {shortNumber(value)}
              </text>
            </g>
          ))}
          <path className="trend-line" d={trendPath} />
          {points.map((point, index) => (
            <circle
              key={point.date}
              className={`trend-dot${point.counted ? '' : ' is-after-eating'}${point.date === selected?.date ? ' is-selected' : ''}`}
              cx={xs[index]}
              cy={y(shown(point.kg))}
              r={point.date === selected?.date ? 5 : 4}
            />
          ))}
          {hitSlices(xs).map((slice, index) => (
            <rect
              key={points[index].date}
              className="progress-hit"
              x={slice.left}
              y={TOP}
              width={slice.width}
              height={BASE - TOP}
              onClick={() => setSelectedDate(points[index].date)}
              onMouseEnter={() => setSelectedDate(points[index].date)}
            />
          ))}
          <DateLabels from={from} to={to} />
        </svg>
      )}
      <button type="button" className="link-button" onClick={() => setAsList(!asList)}>
        {asList ? 'Show as a graph' : 'Show as a list, to fix or remove a weigh-in'}
      </button>
    </figure>
  )
}

/** A bar with 4px rounded top corners, standing on the baseline. */
function barPath(left: number, width: number, top: number): string {
  const radius = Math.min(4, width / 2, BASE - top)
  return `M${left} ${BASE} V${top + radius} Q${left} ${top} ${left + radius} ${top} H${left + width - radius} Q${left + width} ${top} ${left + width} ${top + radius} V${BASE} Z`
}

type CaloriesChartProps = {
  days: CalorieDay[]
  from: string
  to: string
  target: number
}

/** A bar for each day with food logged, and a dashed line at the daily target. */
export function CaloriesChart({ days, from, to, target }: CaloriesChartProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [asList, setAsList] = useState(false)
  const selected = days.find((day) => day.date === selectedDate) ?? days.at(-1)
  const grid = gridValues(0, Math.max(target, ...days.map((day) => day.eaten)) * 1.05)
  const high = grid.at(-1)!
  const y = (value: number) => BASE - ((BASE - TOP) * value) / high
  const { x, dayWidth } = dateScale(from, to)
  const barWidth = Math.max(2, Math.min(24, dayWidth - 2))
  const xs = days.map((day) => x(day.date))

  return (
    <figure className="progress-chart trend-chart">
      {selected && (
        <p className="progress-readout" aria-live="polite">
          <strong>{formatNumber(selected.eaten)} cal</strong>
          <span>
            target {formatNumber(selected.target)} · {formatDay(selected.date)}
            {selected.isToday ? ' (so far)' : ''}
          </span>
        </p>
      )}
      {asList ? (
        <table className="progress-table">
          <caption className="visually-hidden">Calories logged each day</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Eaten</th>
              <th scope="col">Target</th>
            </tr>
          </thead>
          <tbody>
            {[...days].reverse().map((day) => (
              <tr key={day.date}>
                <td>
                  {formatDay(day.date)}
                  {day.isToday ? ' (so far)' : ''}
                </td>
                <td>{formatNumber(day.eaten)}</td>
                <td>{formatNumber(day.target)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={`Calories logged each day from ${formatDay(from)} to ${formatDay(to)}, against a target of ${formatNumber(target)}`}
        >
          {grid.map((value) => (
            <g key={value} className="progress-grid">
              <line x1={LEFT} x2={WIDTH - RIGHT} y1={y(value)} y2={y(value)} />
              <text x={LEFT - 6} y={y(value) + 4} textAnchor="end">
                {value >= 1000 ? `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k` : value}
              </text>
            </g>
          ))}
          {days.map((day, index) => (
            <path
              key={day.date}
              className={`calorie-bar${day.isToday ? ' is-today' : ''}${day.date === selected?.date ? ' is-selected' : ''}`}
              d={barPath(xs[index] - barWidth / 2, barWidth, y(day.eaten))}
            />
          ))}
          <line
            className="target-line"
            x1={LEFT}
            x2={WIDTH - RIGHT}
            y1={y(target)}
            y2={y(target)}
          />
          {hitSlices(xs).map((slice, index) => (
            <rect
              key={days[index].date}
              className="progress-hit"
              x={slice.left}
              y={TOP}
              width={slice.width}
              height={BASE - TOP}
              onClick={() => setSelectedDate(days[index].date)}
              onMouseEnter={() => setSelectedDate(days[index].date)}
            />
          ))}
          <DateLabels from={from} to={to} />
        </svg>
      )}
      <p className="trend-legend" aria-hidden="true">
        <span className="trend-key-target" /> Your target, {formatNumber(target)} cal
      </p>
      <button type="button" className="link-button" onClick={() => setAsList(!asList)}>
        {asList ? 'Show as a graph' : 'Show as a list'}
      </button>
    </figure>
  )
}
