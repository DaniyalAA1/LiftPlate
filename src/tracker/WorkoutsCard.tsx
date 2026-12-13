import { useState, type FormEvent } from 'react'
import { weekStart } from '../plan/redMeat.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { useWorkoutLog } from './workoutLogContext.ts'
import {
  ACTIVITIES,
  activityKind,
  EMPTY_WORKOUT_FORM,
  INTENSITIES,
  readWorkoutForm,
  recentWorkouts,
  weekSummary,
  workoutsOn,
  type ActivityKind,
  type NewWorkout,
  type WorkoutEntry,
  type WorkoutFormValues,
} from './workouts.ts'

const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')

function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

/** "Running, 30 min, moderate", as a workout reads in lists and buttons. */
function describeWorkout(workout: NewWorkout): string {
  return `${activityKind(workout.activity).label}, ${formatMinutes(workout.minutes)}, ${workout.intensity}`
}

/** Logs workouts, shows today's and the week's, and says how they change the day. */
export function WorkoutsCard({ profile, today }: { profile: Profile | null; today: string }) {
  const workoutLog = useWorkoutLog()
  const [values, setValues] = useState<WorkoutFormValues>(EMPTY_WORKOUT_FORM)
  const [error, setError] = useState<string | null>(null)
  const [justAdded, setJustAdded] = useState<WorkoutEntry | null>(null)

  if (profile === null) {
    return (
      <section className="today-card" aria-labelledby="workouts-heading">
        <h2 id="workouts-heading">Workouts</h2>
        <p className="hint">Set up your profile first: calories burned depend on your weight.</p>
      </section>
    )
  }

  const todays = workoutsOn(workoutLog.entries, today)
  const week = weekSummary(workoutLog.entries, weekStart(today), weekStart)
  const recent = recentWorkouts(workoutLog.entries)

  function add(workout: NewWorkout) {
    setJustAdded(workoutLog.add({ ...workout, date: today }))
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const result = readWorkoutForm(values, today, profile!.weightKg)
    if ('error' in result) {
      setError(result.error)
      return
    }
    setError(null)
    setValues({ ...EMPTY_WORKOUT_FORM, activity: values.activity, intensity: values.intensity })
    add(result.workout)
  }

  return (
    <section className="today-card" aria-labelledby="workouts-heading">
      <h2 id="workouts-heading">Workouts</h2>
      <p className="week-summary">
        This week:{' '}
        {week.workouts === 0
          ? 'no workouts yet'
          : `${week.workouts} ${week.workouts === 1 ? 'workout' : 'workouts'} · ${formatMinutes(week.minutes)} · about ${formatNumber(week.calories)} calories burned`}
      </p>

      {justAdded && (
        <div className="logged-note" role="status">
          <p>
            Added {describeWorkout(justAdded).toLowerCase()}: about{' '}
            {formatNumber(justAdded.calories)} calories burned.{' '}
            {profile.workoutCalories === 'trackOnly'
              ? 'Your targets stay the same, as set in your profile.'
              : 'Your next plates have room for it.'}
          </p>
          <button
            type="button"
            className="small-button"
            onClick={() => {
              workoutLog.remove(justAdded.id)
              setJustAdded(null)
            }}
          >
            Undo
          </button>
        </div>
      )}

      {todays.length > 0 && (
        <ul className="eaten-list" aria-label="Today's workouts">
          {todays.map((workout) => (
            <li key={workout.id}>
              <span className="eaten-name">{describeWorkout(workout)}</span>
              <span className="eaten-calories">
                {formatNumber(workout.calories)} cal{workout.caloriesFromDevice ? ' (watch)' : ''}
              </span>
              <button
                type="button"
                className="small-button"
                aria-label={`Remove ${describeWorkout(workout)}`}
                onClick={() => workoutLog.remove(workout.id)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      {recent.length > 0 && (
        <div className="field">
          <span className="field-label">Again today</span>
          <div className="recent-foods">
            {recent.map((workout) => (
              <button
                key={workout.id}
                type="button"
                className="small-button"
                onClick={() => add(workout)}
              >
                {describeWorkout(workout)} · {formatNumber(workout.calories)} cal
              </button>
            ))}
          </div>
        </div>
      )}

      <form className="profile-form workout-form" onSubmit={handleSubmit} noValidate>
        <label className="field">
          <span className="field-label">What did you do?</span>
          <select
            value={values.activity}
            onChange={(event) =>
              setValues({ ...values, activity: event.target.value as ActivityKind })
            }
          >
            {ACTIVITIES.map((activity) => (
              <option key={activity.value} value={activity.value}>
                {activity.label}
              </option>
            ))}
          </select>
        </label>
        <div className="field">
          <span className="field-label" id="effort-label">
            How hard?
          </span>
          <div className="segmented" role="group" aria-labelledby="effort-label">
            {INTENSITIES.map((intensity) => (
              <button
                key={intensity.value}
                type="button"
                aria-pressed={values.intensity === intensity.value}
                onClick={() => setValues({ ...values, intensity: intensity.value })}
              >
                {intensity.label}
              </button>
            ))}
          </div>
        </div>
        <div className="macro-row workout-numbers">
          <label className="field">
            <span className="field-label">Minutes</span>
            <input
              type="number"
              inputMode="numeric"
              value={values.minutes}
              onChange={(event) => setValues({ ...values, minutes: event.target.value })}
            />
          </label>
          <label className="field">
            <span className="field-label">Active calories (optional)</span>
            <input
              type="number"
              inputMode="numeric"
              value={values.deviceCalories}
              placeholder="From a watch"
              onChange={(event) => setValues({ ...values, deviceCalories: event.target.value })}
            />
          </label>
        </div>
        <span className="field-hint">
          Leave calories blank and the app estimates them from your weight and the Compendium of
          Physical Activities.
        </span>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="primary-button">
          Add workout
        </button>
      </form>
    </section>
  )
}
