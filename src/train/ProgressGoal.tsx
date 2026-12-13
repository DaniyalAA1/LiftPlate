import type { ProgressTip } from './progression.ts'
import type { LoggedSet, WeightUnit } from './sessions.ts'

type ProgressGoalProps = {
  tip: ProgressTip
  repMin: number
  repMax: number
  /** Today's sets, to tell when the suggested weight is already filled in. */
  sets: LoggedSet[]
  unit: WeightUnit
  onUseWeight: (weight: number) => void
}

function describeTip(
  tip: ProgressTip,
  { repMin, repMax, unit }: Pick<ProgressGoalProps, 'repMin' | 'repMax' | 'unit'>,
): string {
  switch (tip.kind) {
    case 'addWeight':
      return `try ${tip.weight} ${unit}. You hit ${repMax} reps on every set, two workouts in a row. Fewer reps at first is normal; build them back up.`
    case 'bigJump':
      return `1 or 2 more reps on each set. You’re ready for more, but adding ${tip.step} ${unit} would be a ${tip.percent}% jump. If your gym has a smaller one (10% or less), you can add that instead.`
    case 'onceMore':
      return `${repMax} reps on every set at ${tip.weight} ${unit} again. Do that and you’re ready for more weight.`
    case 'everySet':
      return `${repMax} reps on every planned set at ${tip.weight} ${unit}. You’ve hit ${repMax}, but not on all of them yet.`
    case 'buildUp':
      return tip.stuck
        ? `get to ${repMin} reps. You’ve had the same numbers 3 workouts in a row, so if you can’t get there with good form, go a little lighter and build back up.`
        : `build back up to ${repMin} reps before adding weight. Fewer reps after adding weight is normal. If your form slips, go a little lighter.`
    case 'stuck':
      return `beat last time. You’ve had the same numbers 3 workouts in a row. Stay at ${tip.weight} ${unit} and get 1 more rep on at least one set.`
    case 'addRep':
      return `1 more rep than last time on at least one set, up to ${repMax}.`
    case 'backFromBreak':
      return 'ease back in. It’s been 2 weeks or more, so going lighter is fine. Build back up over your next workouts.'
  }
}

/** One thing to aim for on an exercise today, so each workout builds on the last. */
export function ProgressGoal({ tip, repMin, repMax, sets, unit, onUseWeight }: ProgressGoalProps) {
  const pushes = tip.kind !== 'backFromBreak'
  return (
    <div className="progress-goal" role="note" aria-label="Today’s goal">
      <p>
        <strong>Today’s goal:</strong> {describeTip(tip, { repMin, repMax, unit })}
      </p>
      {pushes && <p className="hint">Only if your reps are controlled and pain-free.</p>}
      {tip.kind === 'addWeight' &&
        (sets.every((set) => set.done || set.weight === tip.weight) ? (
          <p role="status">
            {tip.weight} {unit} filled in.
          </p>
        ) : (
          <button type="button" className="small-button" onClick={() => onUseWeight(tip.weight)}>
            Use {tip.weight} {unit}
          </button>
        ))}
    </div>
  )
}
