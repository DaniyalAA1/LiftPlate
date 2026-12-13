import { useState } from 'react'
import { formatDay } from './formatDay.ts'
import { ProgressChart } from './ProgressChart.tsx'
import type { Program, ProgramDay } from './programs.ts'
import type { WorkoutSession } from './sessions.ts'
import { lastWorkout } from './upNext.ts'
import { WorkoutExercises } from './WorkoutExercises.tsx'
import {
  HISTORY_METRICS,
  HISTORY_RANGES,
  workoutHistory,
  type HistoryMetric,
  type HistoryRange,
} from './workoutHistory.ts'

type WorkoutPageProps = {
  day: ProgramDay
  source: Program
  sessions: WorkoutSession[]
  today: string
  onStart: () => void
  onBack: () => void
}

/** One workout, like a routine in a gym app: Start, how it has gone over time, its exercises. */
export function WorkoutPage({ day, source, sessions, today, onStart, onBack }: WorkoutPageProps) {
  const [metric, setMetric] = useState<HistoryMetric>('volume')
  const [range, setRange] = useState<HistoryRange>('quarter')
  const unit = source.weightUnit
  const points = workoutHistory(day.id, sessions, unit, range, today)
  const everDone = workoutHistory(day.id, sessions, unit, 'all', today)
  const last = lastWorkout(sessions.filter((session) => session.dayId === day.id))
  const metricLabel = HISTORY_METRICS.find((option) => option.value === metric)!.label

  return (
    <section className="today-card train-card workout-page" aria-labelledby="workout-page-heading">
      <button type="button" className="link-button workout-page-back" onClick={onBack}>
        ← Back to Train
      </button>
      <h2 id="workout-page-heading">{day.name}</h2>
      <p className="last-workout">
        {last ? `Last done ${formatDay(last.date)}` : 'Not done yet'} · {everDone.length}{' '}
        {everDone.length === 1 ? 'workout' : 'workouts'} logged
      </p>
      {day.exercises.length === 0 ? (
        <p className="hint">No exercises yet. Add some with Edit before starting.</p>
      ) : (
        <button type="button" className="primary-button up-next-start" onClick={onStart}>
          Start {day.name}
        </button>
      )}

      <h3 className="workout-page-subheading">Progress</h3>
      <div className="segmented progress-choices" role="group" aria-label="What to show">
        {HISTORY_METRICS.map((option) => (
          <button
            key={option.value}
            type="button"
            className="small-button"
            aria-pressed={metric === option.value}
            onClick={() => setMetric(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="segmented progress-choices" role="group" aria-label="Time range">
        {HISTORY_RANGES.map((option) => (
          <button
            key={option.value}
            type="button"
            className="small-button"
            aria-pressed={range === option.value}
            onClick={() => setRange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {points.length === 0 ? (
        <p className="hint progress-empty">
          {everDone.length === 0
            ? `Finish ${day.name} once and each workout will show here as a bar.`
            : 'No workouts in this range. Try a longer one.'}
        </p>
      ) : (
        <ProgressChart
          points={points}
          metric={metric}
          unit={unit}
          title={`${metricLabel} each time you did ${day.name}`}
        />
      )}

      <h3 className="workout-page-subheading">Exercises</h3>
      {day.exercises.length > 0 && <WorkoutExercises day={day} source={source} />}
    </section>
  )
}
