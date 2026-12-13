import { useState } from 'react'
import { DayExercises } from './DayExercises.tsx'
import { muscleLabel } from './exercises.ts'
import { moveDay, removeDay, renameDay } from './programEditing.ts'
import { dayMuscles, type Program, type ProgramDay } from './programs.ts'
import type { WorkoutSession } from './sessions.ts'

type DayCardProps = {
  program: Program
  sessions: WorkoutSession[]
  day: ProgramDay
  position: number
  editing: boolean
  onChange: (program: Program) => void
  /** Opens the day's page with its progress; left out while editing. */
  onOpen?: (day: ProgramDay) => void
}

/** One day of the plan: its exercises, and in edit mode the controls to change them. */
export function DayCard({
  program,
  sessions,
  day,
  position,
  editing,
  onChange,
  onOpen,
}: DayCardProps) {
  const [name, setName] = useState(day.name)
  const muscles = dayMuscles(program, day)
  const isFirst = position === 0
  const isLast = position === program.days.length - 1

  return (
    <section className="today-card train-card day-card" aria-label={day.name}>
      <div className="plan-title-row">
        {editing ? (
          <label className="field plan-name-field">
            <span className="field-label">Day name</span>
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              onBlur={() => {
                const renamed = renameDay(program, day.id, name)
                setName(renamed.days.find((each) => each.id === day.id)?.name ?? name)
                onChange(renamed)
              }}
            />
          </label>
        ) : (
          <h2>
            <span className="day-number">{position + 1}</span>{' '}
            {onOpen ? (
              <button
                type="button"
                className="workout-name-button"
                aria-label={`Open ${day.name}`}
                onClick={() => onOpen(day)}
              >
                {day.name} <span aria-hidden="true">›</span>
              </button>
            ) : (
              day.name
            )}
          </h2>
        )}
        {editing && (
          <div className="button-row compact">
            <button
              type="button"
              className="small-button"
              aria-label={`Move ${day.name} earlier`}
              disabled={isFirst}
              onClick={() => onChange(moveDay(program, day.id, -1))}
            >
              ↑
            </button>
            <button
              type="button"
              className="small-button"
              aria-label={`Move ${day.name} later`}
              disabled={isLast}
              onClick={() => onChange(moveDay(program, day.id, 1))}
            >
              ↓
            </button>
            <button
              type="button"
              className="small-button"
              disabled={program.days.length === 1}
              onClick={() => onChange(removeDay(program, day.id))}
            >
              Remove day
            </button>
          </div>
        )}
      </div>

      {muscles.length > 0 && (
        <ul className="muscle-chips" aria-label={`${day.name} trains`}>
          {muscles.map((muscle) => (
            <li key={muscle} className={`muscle-chip muscle-${muscle}`}>
              {muscleLabel(muscle)}
            </li>
          ))}
        </ul>
      )}

      <DayExercises
        program={program}
        sessions={sessions}
        day={day}
        editing={editing}
        onChange={onChange}
      />
    </section>
  )
}
