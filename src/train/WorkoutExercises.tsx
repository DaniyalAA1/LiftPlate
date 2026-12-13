import { findExercise, restSeconds } from './exercises.ts'
import type { Program, ProgramDay } from './programs.ts'

/** "1:30" for a rest in seconds. */
function formatRest(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** A workout's exercises, numbered, each with its sets × reps and rest, before starting. */
export function WorkoutExercises({ day, source }: { day: ProgramDay; source: Program }) {
  return (
    <ol className="up-next-exercises" aria-label={`${day.name} exercises`}>
      {day.exercises.map((planned, index) => {
        const exercise = findExercise(planned.exerciseId, source.customExercises)
        const reps =
          planned.repMin === planned.repMax
            ? `${planned.repMin}`
            : `${planned.repMin}–${planned.repMax}`
        return (
          <li key={`${planned.exerciseId}-${index}`}>
            <span className="up-next-name">{exercise?.name ?? 'Exercise'}</span>
            <span className="up-next-detail">
              {planned.sets} × {reps} · rest {formatRest(restSeconds(exercise))}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
