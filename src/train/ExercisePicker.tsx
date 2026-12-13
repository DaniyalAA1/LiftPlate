import { useId, useState, type FormEvent } from 'react'
import {
  browseExercises,
  EQUIPMENT_FILTERS,
  gearLabel,
  gymProblem,
  isOwnExercise,
  muscleLabel,
  MUSCLES,
  type Equipment,
  type Exercise,
  type Gear,
  type Muscle,
} from './exercises.ts'
import { HowToSteps } from './HowTo.tsx'
import { addCustomExercise, addExercise } from './programEditing.ts'
import type { Program, ProgramDay } from './programs.ts'

/** How many exercises show at first, and how many more each "Show more" adds. */
const PAGE = 25

type PickerProps = {
  program: Program
  day: ProgramDay
  onChange: (program: Program) => void
}

/**
 * Finding an exercise to add, like a gym app's library: type part of a name, or narrow by
 * the muscle it mainly trains and what it is done with, and read how to do it before adding.
 */
export function ExercisePicker(props: PickerProps) {
  const [open, setOpen] = useState(props.day.exercises.length === 0)
  if (!open)
    return (
      <button
        type="button"
        className="primary-button picker-open"
        aria-label={`Add an exercise to ${props.day.name}`}
        onClick={() => setOpen(true)}
      >
        + Add exercise
      </button>
    )
  return <ExerciseLibrary {...props} onClose={() => setOpen(false)} />
}

function ExerciseLibrary({
  program,
  day,
  onChange,
  onClose,
}: PickerProps & { onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState<Muscle | null>(null)
  const [equipment, setEquipment] = useState<Equipment | Gear | null>(null)
  const [shown, setShown] = useState(PAGE)
  const [justAdded, setJustAdded] = useState<string | null>(null)
  const results = browseExercises(query, program.customExercises, { muscle, equipment })
  const inDay = new Set(day.exercises.map((each) => each.exerciseId))
  const filtered = query.trim() !== '' || muscle !== null || equipment !== null

  function add(exercise: Exercise) {
    onChange(addExercise(program, day.id, exercise.id))
    setJustAdded(exercise.name)
  }

  function clearFilters() {
    setQuery('')
    setMuscle(null)
    setEquipment(null)
    setShown(PAGE)
  }

  return (
    <div className="exercise-picker">
      <div className="picker-top">
        <h3 className="picker-heading">Exercise library</h3>
        <button type="button" className="small-button" onClick={onClose}>
          Close
        </button>
      </div>
      <label className="field">
        <span className="field-label">Search exercises for {day.name}</span>
        <input
          type="search"
          value={query}
          placeholder="Search: incline, smith, curl…"
          onChange={(event) => {
            setQuery(event.target.value)
            setShown(PAGE)
          }}
        />
      </label>
      <div className="picker-filters">
        <label className="field">
          <span className="field-label">Muscle</span>
          <select
            value={muscle ?? ''}
            onChange={(event) => {
              setMuscle((event.target.value || null) as Muscle | null)
              setShown(PAGE)
            }}
          >
            <option value="">All muscles</option>
            {MUSCLES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Equipment</span>
          <select
            value={equipment ?? ''}
            onChange={(event) => {
              setEquipment((event.target.value || null) as Equipment | Gear | null)
              setShown(PAGE)
            }}
          >
            <option value="">All equipment</option>
            {EQUIPMENT_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="picker-count">
        <p role="status">
          {justAdded ? (
            <span className="save-confirmation">
              Added {justAdded} to {day.name}.
            </span>
          ) : (
            `${results.length} ${results.length === 1 ? 'exercise' : 'exercises'}`
          )}
        </p>
        {filtered && (
          <button type="button" className="link-button" onClick={clearFilters}>
            Clear search
          </button>
        )}
      </div>
      {results.length === 0 ? (
        <p className="hint">
          Nothing matches. Try fewer words or another filter, or add it as your own below.
        </p>
      ) : (
        <ul className="picker-results" aria-label="Matching exercises">
          {results.slice(0, shown).map((exercise) => (
            <PickerRow
              key={exercise.id}
              exercise={exercise}
              problem={gymProblem(exercise.id, program)}
              inDay={inDay.has(exercise.id)}
              onAdd={() => add(exercise)}
            />
          ))}
        </ul>
      )}
      {results.length > shown && (
        <button
          type="button"
          className="small-button picker-more"
          onClick={() => setShown(shown + PAGE)}
        >
          Show more ({results.length - shown} left)
        </button>
      )}
      <OwnExerciseForm program={program} day={day} onChange={onChange} onAdded={setJustAdded} />
    </div>
  )
}

function PickerRow({
  exercise,
  problem,
  inDay,
  onAdd,
}: {
  exercise: Exercise
  problem: string | null
  inDay: boolean
  onAdd: () => void
}) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const own = isOwnExercise(exercise.id)
  return (
    <li className="picker-row">
      <div className="picker-row-text">
        <span className="picker-name">{exercise.name}</span>
        <span className="picker-detail">
          {exercise.primary.map(muscleLabel).join(', ')} ·{' '}
          {own ? 'your own exercise' : gearLabel(exercise)}
          {problem && <span className="picker-problem"> · {problem}</span>}
          {inDay && <span className="picker-in-day"> · in this workout</span>}
        </span>
      </div>
      {!own && (
        <button
          type="button"
          className="small-button picker-how"
          aria-label={`How to do ${exercise.name}`}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Hide' : 'How to'}
        </button>
      )}
      <button
        type="button"
        className="small-button picker-add"
        aria-label={`Add ${exercise.name}`}
        onClick={onAdd}
      >
        + Add
      </button>
      {open && (
        <div id={panelId} className="how-to-panel picker-how-to">
          <HowToSteps exerciseId={exercise.id} name={exercise.name} />
        </div>
      )}
    </li>
  )
}

function OwnExerciseForm({
  program,
  day,
  onChange,
  onAdded,
}: PickerProps & { onAdded: (name: string) => void }) {
  const [name, setName] = useState('')
  const [muscle, setMuscle] = useState<Muscle>('chest')
  const [error, setError] = useState<string | null>(null)

  function addOwn(event: FormEvent) {
    event.preventDefault()
    const result = addCustomExercise(program, name, muscle)
    if ('error' in result) {
      setError(result.error)
      return
    }
    setError(null)
    setName('')
    onAdded(name.trim())
    onChange(addExercise(result.program, day.id, result.exerciseId))
  }

  return (
    <form className="own-exercise" onSubmit={addOwn} noValidate>
      <span className="field-label">Still not in the list? Add your own</span>
      <div className="macro-row">
        <label className="field">
          <span className="field-label">Name</span>
          <input
            type="text"
            value={name}
            placeholder="Cable kickback"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="field">
          <span className="field-label">Main muscle</span>
          <select value={muscle} onChange={(event) => setMuscle(event.target.value as Muscle)}>
            {MUSCLES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="small-button">
        Add my exercise
      </button>
    </form>
  )
}
