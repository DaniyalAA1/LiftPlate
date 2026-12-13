// When to add reps and when to add weight (double progression): build reps at one weight,
// then add a little weight and build the reps up again.
//
// Waiting for two workouts in a row, and adding at most 10%, follow the American College of
// Sports Medicine's 2009 position stand. It waits for 1 or 2 reps over the target; here the
// target is the top of the rep range. The three matching workouts and 14 days are our choice.

import {
  convertWeight,
  heaviestSet,
  WEIGHT_STEP,
  workoutsWith,
  type LoggedSet,
  type WeightUnit,
  type WorkoutSession,
} from './sessions.ts'

export const MAX_JUMP_PERCENT = 10
const MATCHING_WORKOUTS = 3
const BREAK_DAYS = 14
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000

export type ProgressTip =
  /** Every set reached the top of the range twice in a row: try this weight. */
  | { kind: 'addWeight'; weight: number }
  /** Ready for more, but the usual jump is too big for this weight. */
  | { kind: 'bigJump'; step: number; percent: number }
  /** Every set reached the top once. */
  | { kind: 'onceMore'; weight: number }
  /** The heaviest sets reached the top, but not every planned set did at that weight. */
  | { kind: 'everySet'; weight: number }
  /** Below the range, as is normal after adding weight. Stuck: it has lasted a while. */
  | { kind: 'buildUp'; stuck: boolean }
  /** The same weight and reps for several workouts. */
  | { kind: 'stuck'; weight: number }
  | { kind: 'addRep' }
  | { kind: 'backFromBreak' }

type PlannedReps = { exerciseId: string; repMin: number; repMax: number }

/** The weight, when every planned set was done at it and reached the top of the range. */
function weightMastered(
  planned: PlannedReps,
  workout: WorkoutSession,
  unit: WeightUnit,
): number | null {
  const sets = setsOf(planned.exerciseId, workout)
  const weight = sets[0]?.weight
  if (!weight) return null
  const mastered = sets.every(
    (set) => set.done && set.weight === weight && (set.reps ?? 0) >= planned.repMax,
  )
  return mastered ? convertWeight(weight, workout.unit, unit) : null
}

function setsOf(exerciseId: string, workout: WorkoutSession): LoggedSet[] {
  return workout.exercises.find((each) => each.exerciseId === exerciseId)?.sets ?? []
}

/** The sets done, as text, so two workouts with the same numbers give the same text. */
function numbersDone(exerciseId: string, workout: WorkoutSession): string {
  return setsOf(exerciseId, workout)
    .filter((set) => set.done)
    .map((set) => `${set.weight}${workout.unit}x${set.reps}`)
    .join()
}

function daysBetween(earlier: string, later: string): number {
  return (Date.parse(later) - Date.parse(earlier)) / MILLISECONDS_PER_DAY
}

/**
 * What to aim for on an exercise today, going by its last workouts, or null when it has
 * none with a weight. Dates are YYYY-MM-DD.
 */
export function progressTip(
  planned: PlannedReps,
  sessions: WorkoutSession[],
  unit: WeightUnit,
  today: string,
): ProgressTip | null {
  const { exerciseId, repMin, repMax } = planned
  const recent = workoutsWith(exerciseId, sessions).slice(0, MATCHING_WORKOUTS)
  const [last, before] = recent
  const heaviest = last ? heaviestSet(exerciseId, [last], unit) : null
  if (!heaviest) return null
  if (daysBetween(last.date, today) >= BREAK_DAYS) return { kind: 'backFromBreak' }

  const mastered = weightMastered(planned, last, unit)
  if (mastered !== null) {
    if (!before || weightMastered(planned, before, unit) !== mastered)
      return { kind: 'onceMore', weight: mastered }
    const step = WEIGHT_STEP[unit]
    const percent = (step / mastered) * 100
    return percent > MAX_JUMP_PERCENT
      ? { kind: 'bigJump', step, percent: Math.round(percent) }
      : { kind: 'addWeight', weight: mastered + step }
  }

  const stuck =
    recent.length === MATCHING_WORKOUTS &&
    new Set(recent.map((workout) => numbersDone(exerciseId, workout))).size === 1
  if (heaviest.reps < repMin) return { kind: 'buildUp', stuck }
  const heaviestSetsAtTop = setsOf(exerciseId, last)
    .filter((set) => set.done && set.weight !== null)
    .filter((set) => convertWeight(set.weight ?? 0, last.unit, unit) === heaviest.weight)
    .every((set) => (set.reps ?? 0) >= repMax)
  if (heaviestSetsAtTop) return { kind: 'everySet', weight: heaviest.weight }
  return stuck ? { kind: 'stuck', weight: heaviest.weight } : { kind: 'addRep' }
}
