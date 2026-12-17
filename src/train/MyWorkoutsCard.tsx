import { useState, type FormEvent } from 'react'
import { DayExercises } from './DayExercises.tsx'
import { formatDay } from './formatDay.ts'
import { createWorkout, deleteWorkout, lastDone } from './myWorkouts.ts'
import { MAX_NAME_LENGTH, renameDay } from './programEditing.ts'
import type { Program, ProgramDay } from './programs.ts'
import type { WorkoutSession } from './sessions.ts'

type MyWorkoutsCardProps = {
  /** The saved workouts in the shape of a plan (see myWorkouts.ts). */
  program: Program
  sessions: WorkoutSession[]
  saveFailed: boolean
  onChange: (program: Program) => void
  onStart: (workout: ProgramDay) => void
  /** Opens the workout's page: its progress and exercises. */
  onOpen: (workout: ProgramDay) => void
}

/** The workouts the student built: start one, change one, or build another. */
export function MyWorkoutsCard({
  program,
  sessions,
  saveFailed,
  onChange,
  onStart,
  onOpen,
}: MyWorkoutsCardProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [naming, setNaming] = useState(false)
  const [savedId, setSavedId] = useState<string | null>(null)
  const editing = program.days.find((workout) => workout.id === editingId)
  const saved = program.days.find((workout) => workout.id === savedId)

  if (editing)
    return (
      <WorkoutEditor
        key={editing.id}
        program={program}
        workout={editing}
        sessions={sessions}
        saveFailed={saveFailed}
        onChange={onChange}
        onDone={() => {
          // Leaving the box being typed in saves it; some phones don't when a button is tapped.
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
          setEditingId(null)
          setSavedId(editing.id)
        }}
        onDelete={() => {
          setEditingId(null)
          onChange(deleteWorkout(program, editing.id))
        }}
      />
    )

  return (
    <section
      className="today-card train-card bold-card my-workouts"
      aria-labelledby="my-workouts-heading"
    >
      <h2 id="my-workouts-heading">My workouts</h2>
      {saveFailed && <SaveProblem />}
      {saved && !saveFailed && (
        <p className="save-confirmation" role="status">
          Saved {saved.name}. Start it whenever you like.
        </p>
      )}
      {program.days.length === 0 ? (
        <p className="hint">
          Build a workout once, then start it whenever you like. Your training plan stays the same.
        </p>
      ) : (
        <ul className="my-workout-list">
          {program.days.map((workout) => {
            const done = lastDone(workout.id, sessions)
            const count = workout.exercises.length
            return (
              <li key={workout.id}>
                <button
                  type="button"
                  className="workout-name-button"
                  aria-label={`Open ${workout.name}`}
                  onClick={() => onOpen(workout)}
                >
                  {workout.name} <span aria-hidden="true">›</span>
                </button>
                <p className="hint">
                  {count === 0
                    ? 'No exercises yet. Tap Edit to add some.'
                    : `${count} ${count === 1 ? 'exercise' : 'exercises'} · ${done ? `last done ${formatDay(done)}` : 'not done yet'}`}
                </p>
                <div className="button-row compact">
                  <button
                    type="button"
                    className="small-button start-workout"
                    aria-label={`Start ${workout.name}`}
                    disabled={count === 0}
                    onClick={() => onStart(workout)}
                  >
                    Start
                  </button>
                  <button
                    type="button"
                    className="small-button"
                    aria-label={`Edit ${workout.name}`}
                    onClick={() => {
                      setSavedId(null)
                      setEditingId(workout.id)
                    }}
                  >
                    Edit
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {naming ? (
        <NewWorkoutForm
          program={program}
          onCreate={(created, workoutId) => {
            setNaming(false)
            setSavedId(null)
            setEditingId(workoutId)
            onChange(created)
          }}
          onCancel={() => setNaming(false)}
        />
      ) : (
        <button type="button" className="primary-button" onClick={() => setNaming(true)}>
          New workout
        </button>
      )}
    </section>
  )
}

function SaveProblem() {
  return (
    <p className="field-error" role="alert">
      This browser could not save your workouts. Its storage may be full, so changes may be lost
      when you close the app.
    </p>
  )
}

function NewWorkoutForm({
  program,
  onCreate,
  onCancel,
}: {
  program: Program
  onCreate: (program: Program, workoutId: string) => void
  onCancel: () => void
}) {
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  function create(event: FormEvent) {
    event.preventDefault()
    const result = createWorkout(program, name, new Date())
    if ('error' in result) setError(result.error)
    else onCreate(result.program, result.workoutId)
  }

  return (
    <form onSubmit={create} noValidate>
      <label className="field">
        <span className="field-label">Workout name</span>
        <input
          type="text"
          value={name}
          maxLength={MAX_NAME_LENGTH}
          placeholder="For example: Arm day"
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row">
        <button type="submit" className="small-button">
          Create and add exercises
        </button>
        <button type="button" className="small-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

function WorkoutEditor({
  program,
  workout,
  sessions,
  saveFailed,
  onChange,
  onDone,
  onDelete,
}: {
  program: Program
  workout: ProgramDay
  sessions: WorkoutSession[]
  saveFailed: boolean
  onChange: (program: Program) => void
  onDone: () => void
  onDelete: () => void
}) {
  const [name, setName] = useState(workout.name)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  return (
    <section className="today-card train-card my-workouts" aria-label={`Editing ${workout.name}`}>
      <div className="plan-title-row">
        <label className="field plan-name-field">
          <span className="field-label">Workout name</span>
          <input
            type="text"
            value={name}
            maxLength={MAX_NAME_LENGTH}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => {
              const renamed = renameDay(program, workout.id, name)
              setName(renamed.days.find((each) => each.id === workout.id)?.name ?? name)
              onChange(renamed)
            }}
          />
        </label>
      </div>
      {saveFailed ? <SaveProblem /> : <p className="hint">Changes save as you make them.</p>}
      <DayExercises
        program={program}
        sessions={sessions}
        day={workout}
        editing
        inMyWorkouts
        onChange={onChange}
      />
      <button type="button" className="primary-button" onClick={onDone}>
        Done
      </button>
      {confirmingDelete ? (
        <div className="logged-note" role="alert">
          <p>Delete {workout.name}? The times you did it stay in Past workouts.</p>
          <div className="button-row">
            <button type="button" className="small-button" onClick={onDelete}>
              Yes, delete it
            </button>
            <button
              type="button"
              className="small-button"
              onClick={() => setConfirmingDelete(false)}
            >
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="link-button" onClick={() => setConfirmingDelete(true)}>
          Delete this workout
        </button>
      )}
    </section>
  )
}
