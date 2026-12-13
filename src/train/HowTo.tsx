import { useId, useState } from 'react'
import { ExerciseDemo } from './ExerciseDemo.tsx'
import { howToFor } from './exerciseHowTo.ts'

type HowToProps = { exerciseId: string; name: string }

/** A button that opens an exercise's moving figure and its steps. */
export function HowTo({ exerciseId, name }: HowToProps) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  return (
    <div className="how-to">
      <button
        type="button"
        className="small-button"
        aria-label={`How to do ${name}`}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(!open)}
      >
        {open ? 'Hide how to' : 'How to'}
      </button>
      {open && (
        <div id={panelId} className="how-to-panel">
          <HowToSteps exerciseId={exerciseId} name={name} />
        </div>
      )}
    </div>
  )
}

/** An exercise's figure, what it is for, its steps, and the mistake to avoid. */
export function HowToSteps({ exerciseId, name }: HowToProps) {
  const howTo = howToFor(exerciseId)
  if (!howTo)
    return (
      <p className="hint">
        You added this exercise yourself, so the app has no guide for it. Exercises from the app’s
        list have one.
      </p>
    )
  const { guide, demo, similarTo } = howTo
  return (
    <>
      {guide.about && <p className="how-to-about">{guide.about}</p>}
      <ExerciseDemo demo={demo} name={similarTo ?? name} />
      {similarTo && (
        <p className="hint how-to-similar">The figure shows a similar movement: {similarTo}.</p>
      )}
      <ol>
        {guide.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p>
        <strong>Avoid:</strong> {guide.avoid}
      </p>
      <p className="hint">Stop if something hurts, and ask gym staff if you’re unsure.</p>
    </>
  )
}
