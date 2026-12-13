import { describeSet, type LighterLastTime, type LoggedSet, type WeightUnit } from './sessions.ts'

type LighterNoteProps = {
  drop: LighterLastTime
  /** Today's sets, to tell when the heavier weights are already filled in. */
  sets: LoggedSet[]
  /** True when the student said going lighter is on purpose. */
  onPurpose: boolean
  unit: WeightUnit
  onUseHeavier: () => void
  onChangePurpose: (onPurpose: boolean) => void
}

/** Points out that last time was lighter, without assuming that was a mistake. */
export function LighterNote({
  drop,
  sets,
  onPurpose,
  unit,
  onUseHeavier,
  onChangePurpose,
}: LighterNoteProps) {
  if (onPurpose)
    return (
      <div className="lighter-note" role="note">
        <p role="status">
          Got it: lighter on purpose. Finish this workout with at least one set of this exercise and
          this note stays away unless you go lighter again.
        </p>
        <button type="button" className="small-button" onClick={() => onChangePurpose(false)}>
          Undo
        </button>
      </div>
    )

  const filledIn = sets.every((set, index) => set.done || set.weight === drop.weights[index])
  return (
    <div className="lighter-note" role="note">
      <p>
        <strong>
          Last time was lighter: {describeSet(drop.last, unit, unit)}. Before, you did{' '}
          {describeSet(drop.before, unit, unit)}.
        </strong>{' '}
        If your reps feel controlled and pain-free, try going back up. Working on form, sore, or
        back from a break? Staying lighter is a good choice.
      </p>
      {filledIn && <p role="status">Heavier weights filled in.</p>}
      <div className="button-row compact">
        {!filledIn && (
          <button type="button" className="small-button" onClick={onUseHeavier}>
            Use the heavier weights
          </button>
        )}
        <button type="button" className="small-button" onClick={() => onChangePurpose(true)}>
          I’m lighter on purpose
        </button>
      </div>
    </div>
  )
}
