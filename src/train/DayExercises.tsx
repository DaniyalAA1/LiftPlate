import { useState } from 'react'
import { findExercise, gymProblem, jointLabel, jointsStressed } from './exercises.ts'
import {
  moveExercise,
  removeExercise,
  setStartWeight,
  swapExercise,
  updateExercise,
} from './programEditing.ts'
import { markNotAtGym } from './gym.ts'
import { ExercisePicker } from './ExercisePicker.tsx'
import { HowTo } from './HowTo.tsx'
import { SwapList } from './SwapList.tsx'
import {
  MAX_EXERCISES_PER_DAY,
  type PlannedExercise,
  type Program,
  type ProgramDay,
} from './programs.ts'
import { formatWeight, lastTime, type WeightUnit, type WorkoutSession } from './sessions.ts'

/** " · 145 lb last time", or the starting weight before any workout, for the plan view. */
function weightNote(planned: PlannedExercise, unit: WeightUnit, sessions: WorkoutSession[]) {
  const previous = lastTime(planned.exerciseId, sessions)
  const heaviest = previous
    ? Math.max(...previous.sets.map((set) => set.weight ?? 0))
    : (planned.startWeight ?? 0)
  if (heaviest <= 0) return null
  const shown = previous ? formatWeight(heaviest, previous.unit, unit) : `${heaviest} ${unit}`
  return ` · ${shown}`
}

type DayExercisesProps = {
  program: Program
  sessions: WorkoutSession[]
  day: ProgramDay
  editing: boolean
  /** True when the day is one of the student's saved workouts, not part of the plan. */
  inMyWorkouts?: boolean
  onChange: (program: Program) => void
}

/** A day's or saved workout's exercises, and in edit mode the controls to change them. */
export function DayExercises({
  program,
  sessions,
  day,
  editing,
  inMyWorkouts = false,
  onChange,
}: DayExercisesProps) {
  return (
    <>
      {day.exercises.length === 0 ? (
        <p className="hint">
          No exercises yet.{' '}
          {editing
            ? 'Add one below.'
            : inMyWorkouts
              ? 'Tap Edit to add some.'
              : 'Tap Edit plan at the top to add some.'}
        </p>
      ) : (
        <ol className="exercise-list">
          {day.exercises.map((planned, index) => {
            const exercise = findExercise(planned.exerciseId, program.customExercises)
            const exerciseName = exercise?.name ?? 'Unknown exercise'
            return (
              <li key={`${planned.exerciseId}-${index}`} className="exercise-row">
                <span className="exercise-name">
                  {exerciseName}
                  {jointsStressed(planned.exerciseId)
                    .filter((joint) => program.avoidJoints.includes(joint))
                    .map((joint) => (
                      <span key={joint} className="joint-flag">
                        ⚠ {jointLabel(joint).toLowerCase()}
                      </span>
                    ))}
                  {gymProblem(planned.exerciseId, program) && (
                    <span className="joint-flag">⚠ {gymProblem(planned.exerciseId, program)}</span>
                  )}
                </span>
                {editing ? (
                  <ExerciseControls
                    key={`${planned.exerciseId}-${planned.startWeight}`}
                    program={program}
                    dayId={day.id}
                    index={index}
                    count={day.exercises.length}
                    exerciseName={exerciseName}
                    inMyWorkouts={inMyWorkouts}
                    onChange={onChange}
                  />
                ) : (
                  <span className="exercise-scheme">
                    {planned.sets} ×{' '}
                    {planned.repMin === planned.repMax
                      ? planned.repMin
                      : `${planned.repMin}–${planned.repMax}`}
                    {weightNote(planned, program.weightUnit, sessions)}
                  </span>
                )}
                <HowTo exerciseId={planned.exerciseId} name={exerciseName} />
              </li>
            )
          })}
        </ol>
      )}

      {editing &&
        (day.exercises.length < MAX_EXERCISES_PER_DAY ? (
          <ExercisePicker program={program} day={day} onChange={onChange} />
        ) : (
          <p className="hint">
            This {inMyWorkouts ? 'workout' : 'day'} has the most exercises it can hold.
          </p>
        ))}
    </>
  )
}

function ExerciseControls({
  program,
  dayId,
  index,
  count,
  exerciseName,
  inMyWorkouts,
  onChange,
}: {
  program: Program
  dayId: string
  index: number
  count: number
  exerciseName: string
  inMyWorkouts: boolean
  onChange: (program: Program) => void
}) {
  const planned = program.days.find((day) => day.id === dayId)!.exercises[index]
  const [repMin, setRepMin] = useState(String(planned.repMin))
  const [repMax, setRepMax] = useState(String(planned.repMax))
  const [startWeight, setStartWeightText] = useState(
    planned.startWeight === null ? '' : String(planned.startWeight),
  )

  const [swapping, setSwapping] = useState(false)

  function commitStartWeight() {
    const updated = setStartWeight(
      program,
      planned.exerciseId,
      startWeight.trim() === '' ? null : Number(startWeight),
    )
    const saved = updated.days.find((day) => day.id === dayId)!.exercises[index].startWeight
    setStartWeightText(saved === null ? '' : String(saved))
    onChange(updated)
  }

  function commitReps() {
    const updated = updateExercise(program, dayId, index, {
      repMin: repMin.trim() === '' ? undefined : Number(repMin),
      repMax: repMax.trim() === '' ? undefined : Number(repMax),
    })
    const saved = updated.days.find((day) => day.id === dayId)!.exercises[index]
    setRepMin(String(saved.repMin))
    setRepMax(String(saved.repMax))
    onChange(updated)
  }

  return (
    <div className="exercise-controls">
      <span className="servings-stepper" role="group" aria-label={`${exerciseName} sets`}>
        <button
          type="button"
          className="small-button"
          aria-label={`Fewer sets of ${exerciseName}`}
          onClick={() =>
            onChange(updateExercise(program, dayId, index, { sets: planned.sets - 1 }))
          }
        >
          −
        </button>
        <span className="stepper-value">{planned.sets} sets</span>
        <button
          type="button"
          className="small-button"
          aria-label={`More sets of ${exerciseName}`}
          onClick={() =>
            onChange(updateExercise(program, dayId, index, { sets: planned.sets + 1 }))
          }
        >
          +
        </button>
      </span>
      <span className="rep-range">
        <input
          type="number"
          inputMode="numeric"
          aria-label={`${exerciseName} fewest reps`}
          value={repMin}
          onChange={(event) => setRepMin(event.target.value)}
          onBlur={commitReps}
        />
        <span aria-hidden="true">to</span>
        <input
          type="number"
          inputMode="numeric"
          aria-label={`${exerciseName} most reps`}
          value={repMax}
          onChange={(event) => setRepMax(event.target.value)}
          onBlur={commitReps}
        />
        <span>reps</span>
      </span>
      <label className="start-weight">
        <span>Starting weight</span>
        <input
          type="number"
          inputMode="decimal"
          aria-label={`${exerciseName} starting weight in ${program.weightUnit}`}
          value={startWeight}
          placeholder="—"
          onChange={(event) => setStartWeightText(event.target.value)}
          onBlur={commitStartWeight}
        />
        <span>{program.weightUnit}</span>
      </label>
      <span className="button-row compact">
        <button
          type="button"
          className="small-button"
          aria-label={`Move ${exerciseName} up`}
          disabled={index === 0}
          onClick={() => onChange(moveExercise(program, dayId, index, -1))}
        >
          ↑
        </button>
        <button
          type="button"
          className="small-button"
          aria-label={`Move ${exerciseName} down`}
          disabled={index === count - 1}
          onClick={() => onChange(moveExercise(program, dayId, index, 1))}
        >
          ↓
        </button>
        <button
          type="button"
          className="small-button"
          aria-label={`Swap ${exerciseName}`}
          aria-expanded={swapping}
          onClick={() => setSwapping(!swapping)}
        >
          Swap
        </button>
        <button
          type="button"
          className="small-button"
          aria-label={`Remove ${exerciseName}`}
          onClick={() => onChange(removeExercise(program, dayId, index))}
        >
          Remove
        </button>
      </span>
      {swapping && (
        <SwapList
          program={program}
          exerciseId={planned.exerciseId}
          exerciseName={exerciseName}
          scope={inMyWorkouts ? 'in this workout' : 'in your plan'}
          inMyWorkouts={inMyWorkouts}
          onPick={(exerciseId, notAtGym) => {
            setSwapping(false)
            onChange(
              notAtGym
                ? markNotAtGym(program, planned.exerciseId, exerciseId)
                : swapExercise(program, dayId, index, exerciseId),
            )
          }}
          onCancel={() => setSwapping(false)}
        />
      )}
    </div>
  )
}
