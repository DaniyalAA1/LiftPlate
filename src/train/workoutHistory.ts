// Each time a workout was done, for the graph on its page: volume, reps, and minutes.

import {
  convertWeight,
  finishedSessions,
  sessionMinutes,
  sessionVolume,
  type WeightUnit,
  type WorkoutSession,
} from './sessions.ts'

export type HistoryMetric = 'volume' | 'reps' | 'minutes'
export type HistoryRange = 'month' | 'quarter' | 'year' | 'all'

export const HISTORY_METRICS: { value: HistoryMetric; label: string }[] = [
  { value: 'volume', label: 'Volume' },
  { value: 'reps', label: 'Reps' },
  { value: 'minutes', label: 'Duration' },
]

export const HISTORY_RANGES: { value: HistoryRange; label: string; days: number | null }[] = [
  { value: 'month', label: 'Last month', days: 30 },
  { value: 'quarter', label: '3 months', days: 91 },
  { value: 'year', label: 'Year', days: 365 },
  { value: 'all', label: 'All', days: null },
]

export type HistoryPoint = {
  sessionId: string
  date: string
  /** Weight × reps over the sets done, in the unit asked for. */
  volume: number
  reps: number
  minutes: number
}

/** The date `days` before a YYYY-MM-DD date. */
function daysBefore(date: string, days: number): string {
  const moment = new Date(`${date}T12:00:00Z`)
  moment.setUTCDate(moment.getUTCDate() - days)
  return moment.toISOString().slice(0, 10)
}

/** Every finished session of this workout in the range, oldest first. */
export function workoutHistory(
  dayId: string,
  sessions: WorkoutSession[],
  unit: WeightUnit,
  range: HistoryRange,
  today: string,
): HistoryPoint[] {
  const days = HISTORY_RANGES.find((option) => option.value === range)?.days ?? null
  const from = days === null ? '' : daysBefore(today, days)
  return finishedSessions(sessions)
    .filter((session) => session.dayId === dayId && session.date >= from)
    .reverse()
    .map((session) => ({
      sessionId: session.id,
      date: session.date,
      volume: Math.round(convertWeight(sessionVolume(session), session.unit, unit)),
      reps: session.exercises.reduce(
        (sum, exercise) =>
          sum +
          exercise.sets.filter((set) => set.done).reduce((each, set) => each + (set.reps ?? 0), 0),
        0,
      ),
      minutes: sessionMinutes(session, new Date(session.finishedAt!)),
    }))
}

/** "4,250 lb", "36 reps", or "52 min". */
export function formatMetric(value: number, metric: HistoryMetric, unit: WeightUnit): string {
  const number = value.toLocaleString('en-US')
  if (metric === 'volume') return `${number} ${unit}`
  if (metric === 'reps') return `${number} ${value === 1 ? 'rep' : 'reps'}`
  return `${number} min`
}
