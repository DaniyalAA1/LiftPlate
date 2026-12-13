import { jointLabel, JOINTS } from './exercises.ts'
import { FlaggedList } from './FlaggedList.tsx'
import { toggleAvoidJoint } from './programEditing.ts'
import { flaggedExercises, type Program } from './programs.ts'

/**
 * "Working around an injury?": the student marks a sore joint, sees the exercises in
 * their plan that load it, and swaps each for a gentler one that trains the same muscle.
 */
export function InjuryCard({
  program,
  onChange,
}: {
  program: Program
  onChange: (program: Program) => void
}) {
  const flagged = flaggedExercises(program)
  return (
    <details className="today-card train-card injury-card" open={program.avoidJoints.length > 0}>
      <summary>
        <h2>Working around an injury?</h2>
      </summary>
      <p className="hint">
        Mark a sore joint and the app points out exercises in your plan that load it, with gentler
        swaps for the same muscle. Swaps stay away from it too. Sharp or lasting pain is worth a
        visit to McKinley Health Center or a physical therapist; this only helps pick exercises.
      </p>
      <div className="joint-choices" role="group" aria-label="Joints to work around">
        {JOINTS.map((joint) => (
          <button
            key={joint.value}
            type="button"
            className="small-button"
            aria-pressed={program.avoidJoints.includes(joint.value)}
            onClick={() => onChange(toggleAvoidJoint(program, joint.value))}
          >
            {joint.label}
          </button>
        ))}
      </div>
      {program.avoidJoints.length > 0 &&
        (flagged.length === 0 ? (
          <p className="save-confirmation" role="status">
            Nothing in your plan loads your{' '}
            {program.avoidJoints.map((joint) => jointLabel(joint).toLowerCase()).join(' or ')} much.
            Train as planned.
          </p>
        ) : (
          <FlaggedList
            program={program}
            label="Exercises to change"
            flagged={flagged.map(({ joints, ...rest }) => ({
              ...rest,
              flag: joints.map((joint) => jointLabel(joint).toLowerCase()).join(', '),
            }))}
            onChange={onChange}
          />
        ))}
    </details>
  )
}
