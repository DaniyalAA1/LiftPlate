import { alternatives, findExercise } from './exercises.ts'
import { removeExercise, swapExercise } from './programEditing.ts'
import type { PlannedExercise, Program, ProgramDay } from './programs.ts'

const QUICK_SWAPS = 2

export type FlaggedExercise = {
  day: ProgramDay
  index: number
  planned: PlannedExercise
  /** Why it is flagged, such as "shoulder" or "needs weight machines". */
  flag: string
}

/** Plan exercises that need changing, each with two quick swaps and Remove. */
export function FlaggedList({
  program,
  flagged,
  label,
  onChange,
}: {
  program: Program
  flagged: FlaggedExercise[]
  label: string
  onChange: (program: Program) => void
}) {
  return (
    <ul className="flagged-list" aria-label={label}>
      {flagged.map(({ day, index, planned, flag }) => {
        const name = findExercise(planned.exerciseId, program.customExercises)?.name
        const swaps = alternatives(planned.exerciseId, program.customExercises, program).slice(
          0,
          QUICK_SWAPS,
        )
        return (
          <li key={`${day.id}-${index}-${planned.exerciseId}`}>
            <span className="flagged-name">
              {day.name}: <strong>{name}</strong> <span className="joint-flag">⚠ {flag}</span>
            </span>
            <span className="button-row compact">
              {swaps.map((swap) => (
                <button
                  key={swap.id}
                  type="button"
                  className="small-button"
                  onClick={() => onChange(swapExercise(program, day.id, index, swap.id))}
                >
                  Swap for {swap.name}
                </button>
              ))}
              <button
                type="button"
                className="small-button"
                onClick={() => onChange(removeExercise(program, day.id, index))}
              >
                Remove
              </button>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
