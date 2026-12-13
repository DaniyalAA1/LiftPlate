import { useState } from 'react'
import { findExercise, GYM_EQUIPMENT } from './exercises.ts'
import { FlaggedList } from './FlaggedList.tsx'
import {
  adaptToGym,
  GYM_PRESETS,
  gymIssues,
  matchingPreset,
  rebuiltForGym,
  restoreForGym,
  restoreAtGym,
  setMissingEquipment,
  toggleEquipment,
  type GymChange,
} from './gym.ts'
import { droppedByRefresh, type Program } from './programs.ts'

/**
 * "What does your gym have?": the student marks their equipment, sees the exercises their
 * gym cannot do, and swaps them all at once for the closest ones it can.
 */
export function GymCard({
  program,
  onChange,
}: {
  program: Program
  onChange: (program: Program) => void
}) {
  const [changes, setChanges] = useState<GymChange[] | null>(null)
  const issues = gymIssues(program)
  const preset = matchingPreset(program.missingEquipment)
  const limited = program.missingEquipment.length > 0 || program.notAtGym.length > 0
  const swappable = adaptToGym(program).changes.filter((each) => each.to !== null).length
  const restorable = restoreForGym(program).changes.length
  const rebuilt = issues.length === 0 && restorable === 0 ? rebuiltForGym(program) : null
  const dropped = rebuilt ? droppedByRefresh(program, rebuilt.template) : []

  function change(updated: Program) {
    setChanges(null)
    onChange(updated)
  }

  return (
    <details className="today-card train-card injury-card gym-card" open={limited}>
      <summary>
        <h2>What does your gym have?</h2>
      </summary>
      <p className="hint">
        Mark what your gym has, and the app swaps anything it can’t do for an exercise that trains
        the same part of the muscle. The ARC and CRCE have everything.
      </p>
      <div className="joint-choices" role="group" aria-label="Gym setups">
        {GYM_PRESETS.map((option) => (
          <button
            key={option.id}
            type="button"
            className="small-button"
            aria-pressed={preset?.id === option.id}
            onClick={() => change(setMissingEquipment(program, option.missing))}
          >
            {option.label}
          </button>
        ))}
      </div>
      <span className="field-label">Or tap what it has</span>
      <div className="joint-choices" role="group" aria-label="Equipment at your gym">
        {GYM_EQUIPMENT.map((equipment) => (
          <button
            key={equipment.value}
            type="button"
            className="small-button"
            aria-pressed={!program.missingEquipment.includes(equipment.value)}
            onClick={() => change(toggleEquipment(program, equipment.value))}
          >
            {equipment.label}
          </button>
        ))}
      </div>

      {program.notAtGym.length > 0 && (
        <ul className="not-at-gym" aria-label="Exercises you said your gym doesn’t have">
          {program.notAtGym.map((id) => {
            const name = findExercise(id, program.customExercises)?.name ?? 'Exercise'
            return (
              <li key={id}>
                <span>Not at your gym: {name}</span>
                <button
                  type="button"
                  className="link-button"
                  aria-label={`My gym has ${name} after all`}
                  onClick={() => change(restoreAtGym(program, id))}
                >
                  It has it
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {changes && (
        <div className="save-confirmation" role="status">
          <p>Changed {changes.filter((each) => each.to !== null).length} for your gym:</p>
          <ul>
            {changes
              .filter((each) => each.to !== null)
              .map((each) => (
                <li key={`${each.dayName}-${each.from}`}>
                  {each.dayName}: {each.from} → {each.to}
                </li>
              ))}
          </ul>
        </div>
      )}

      {issues.length > 0 && (
        <>
          <p className="notice">
            {issues.length} {issues.length === 1 ? 'exercise' : 'exercises'} in your plan{' '}
            {issues.length === 1 ? 'needs' : 'need'} something your gym doesn’t have.
          </p>
          {swappable > 0 ? (
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                const result = adaptToGym(program)
                onChange(result.program)
                setChanges(result.changes)
              }}
            >
              Swap {swappable === 1 ? '1 exercise' : `${swappable} exercises`} for the closest match
            </button>
          ) : (
            <p className="hint">
              Nothing else your gym has trains the same muscle
              {program.avoidJoints.length > 0 ? ' without the joints you are working around' : ''}.
              Remove it, or add your own exercise with Edit plan.
            </p>
          )}
          <FlaggedList
            program={program}
            label="Exercises your gym can’t do"
            flagged={issues.map(({ problem, ...rest }) => ({ ...rest, flag: problem }))}
            onChange={change}
          />
        </>
      )}
      {restorable > 0 && (
        <>
          <p className="notice">
            Your gym has what {restorable === 1 ? 'an exercise' : `${restorable} exercises`} you
            swapped out {restorable === 1 ? 'needs' : 'need'} again.
          </p>
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              const result = restoreForGym(program)
              onChange(result.program)
              setChanges(result.changes)
            }}
          >
            Switch back to the original exercises
          </button>
        </>
      )}

      {rebuilt && (
        <div className="rebuild-offer">
          <p className="hint">
            Want {rebuilt.template.name} as the app builds it for this gym?
            {dropped.length > 0 ? ` Leaving your plan: ${dropped.join(', ')}.` : ''} Your training
            days, weights, and settings stay.
          </p>
          <button
            type="button"
            className="small-button"
            onClick={() => {
              change(rebuilt.program)
            }}
          >
            Rebuild {rebuilt.template.name} for this gym
          </button>
        </div>
      )}

      {limited && issues.length === 0 && !changes && (
        <p className="save-confirmation" role="status">
          ✓ Everything in your plan works at your gym.
        </p>
      )}
    </details>
  )
}
