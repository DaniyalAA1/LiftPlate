import { useState } from 'react'
import { formatDay } from './formatDay.ts'
import { weekdayOf, type Program, type ProgramDay } from './programs.ts'
import type { WorkoutSession } from './sessions.ts'
import { lastWorkout, upNext, workoutChoices } from './upNext.ts'
import { WorkoutExercises } from './WorkoutExercises.tsx'

type UpNextProps = {
  program: Program | null
  myWorkouts: Program
  sessions: WorkoutSession[]
  today: string
  onStart: (from: Program, day: ProgramDay) => void
}

/**
 * The first thing on Train: the last workout done, and what follows it, open and ready to
 * start, with any plan day or saved workout one choice away.
 */
export function UpNextCard({ program, myWorkouts, sessions, today, onStart }: UpNextProps) {
  const next = upNext(program, myWorkouts, sessions)
  const choices = workoutChoices(program, myWorkouts)
  const [chosenId, setChosenId] = useState<string | null>(null)
  if (!next) return null
  const chosen = choices.find((choice) => choice.day.id === chosenId) ?? next
  const last = lastWorkout(sessions)
  const doneToday = last !== null && last.date === today
  const restDay =
    program !== null && !next.mine && !program.trainingWeekdays.includes(weekdayOf(today))

  let lead = `Next up: ${next.day.name}.`
  if (doneToday) lead = `You trained today. Next time: ${next.day.name}.`
  else if (restDay) lead = `Rest day in your plan. Next up: ${next.day.name}, whenever you train.`

  const planChoices = choices.filter((choice) => !choice.mine)
  const myChoices = choices.filter((choice) => choice.mine)
  const label = (choice: (typeof choices)[number]) =>
    `${choice.day.name}${choice.day.id === next.day.id ? ' (next up)' : ''}`

  return (
    <section
      className="today-card train-card bold-card next-workout"
      aria-labelledby="next-workout-heading"
    >
      <h2 id="next-workout-heading">Today’s workout</h2>
      <p className="last-workout">
        {last
          ? `Last workout: ${last.dayName}, ${formatDay(last.date)}`
          : 'No workouts logged yet.'}
      </p>
      <p>{lead}</p>
      {choices.length > 1 && (
        <label className="field">
          <span className="field-label">Day to do</span>
          <select value={chosen.day.id} onChange={(event) => setChosenId(event.target.value)}>
            {planChoices.length > 0 && myChoices.length > 0 ? (
              <>
                <optgroup label="Your plan">
                  {planChoices.map((choice) => (
                    <option key={choice.day.id} value={choice.day.id}>
                      {label(choice)}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="My workouts">
                  {myChoices.map((choice) => (
                    <option key={choice.day.id} value={choice.day.id}>
                      {label(choice)}
                    </option>
                  ))}
                </optgroup>
              </>
            ) : (
              choices.map((choice) => (
                <option key={choice.day.id} value={choice.day.id}>
                  {label(choice)}
                </option>
              ))
            )}
          </select>
        </label>
      )}
      {chosen.day.exercises.length === 0 ? (
        <p className="hint">
          {chosen.day.name} has no exercises yet. Tap Edit plan below to add some.
        </p>
      ) : (
        <>
          <WorkoutExercises day={chosen.day} source={chosen.source} />
          <button
            type="button"
            className="primary-button up-next-start"
            onClick={() => onStart(chosen.source, chosen.day)}
          >
            Start {chosen.day.name}
          </button>
        </>
      )}
    </section>
  )
}
