import { useState } from 'react'
import { alternatives, gearLabel, muscleLabel } from './exercises.ts'
import type { Program } from './programs.ts'

const SWAPS_SHOWN = 6

type SwapListProps = {
  program: Program
  exerciseId: string
  exerciseName: string
  /** What the swap changes, such as "for today" or "in your plan". */
  scope: string
  /** Swaps in the student's own workouts leave the plan and its gym settings alone. */
  inMyWorkouts?: boolean
  /** notAtGym: the student said their gym does not have the exercise being swapped out. */
  onPick: (exerciseId: string, notAtGym: boolean) => void
  onCancel: () => void
}

/** Exercises that train the same muscle, to put in this one's place. */
export function SwapList({
  program,
  exerciseId,
  exerciseName,
  scope,
  inMyWorkouts = false,
  onPick,
  onCancel,
}: SwapListProps) {
  const [notAtGym, setNotAtGym] = useState(false)
  const options = alternatives(exerciseId, program.customExercises, program).slice(0, SWAPS_SHOWN)
  const limited =
    program.avoidJoints.length > 0 ||
    program.missingEquipment.length > 0 ||
    program.notAtGym.length > 0
  return (
    <div className="swap-list">
      <span className="field-label">
        Swap {exerciseName} {scope} for
      </span>
      {!inMyWorkouts && (
        <label className="choice">
          <input
            type="checkbox"
            checked={notAtGym}
            onChange={(event) => setNotAtGym(event.target.checked)}
          />
          <span>My gym doesn’t have {exerciseName}: swap it everywhere in my plan</span>
        </label>
      )}
      {options.length === 0 ? (
        <p className="hint">
          No other exercise in the list trains the same muscle
          {limited ? ' with what your gym has and the joints you are working around' : ''}. Add your
          own with {inMyWorkouts ? 'Edit' : 'Edit plan'}.
        </p>
      ) : (
        <ul className="own-plate-results" aria-label={`Swaps for ${exerciseName}`}>
          {options.map((exercise) => (
            <li key={exercise.id}>
              <button
                type="button"
                className="own-plate-add"
                onClick={() => onPick(exercise.id, notAtGym)}
              >
                <span className="own-plate-name">{exercise.name}</span>
                <span className="own-plate-detail">
                  {exercise.primary.map(muscleLabel).join(', ')} ·{' '}
                  {gearLabel(exercise).toLowerCase()}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="link-button" onClick={onCancel}>
        Cancel
      </button>
    </div>
  )
}
