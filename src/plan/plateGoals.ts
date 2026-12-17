// How a plate compares with its meal's share of the day, one bar per number, so plates can
// be compared at a glance instead of by reading.

import { plateMore, totalsOf, type MealBudget, type Plate } from './plateBuilder.ts'

export type PlateGoal = {
  label: string
  amount: number
  target: number
  unit: '' | ' g' | ' mg'
  /** Near or past a goal, short of it, or over a limit. */
  standing: 'good' | 'short' | 'over'
  /** The standing in words, so the bar's color is never the only sign of it. */
  words: string
}

// A goal this nearly reached counts as reached, and a target this close counts as hit:
// labels are rounded and servings are scooped by hand.
const NEARLY = 0.9
const CLOSE = 0.15

/** Protein and fiber: amounts to reach. */
function goal(amount: number, target: number): Pick<PlateGoal, 'standing' | 'words'> {
  return amount >= target * NEARLY
    ? { standing: 'good', words: 'goal met' }
    : { standing: 'short', words: 'low' }
}

/** Calories, carbs, and fat: amounts to land near. */
function near(amount: number, target: number): Pick<PlateGoal, 'standing' | 'words'> {
  if (amount < target * (1 - CLOSE)) return { standing: 'short', words: 'low' }
  if (amount > target * (1 + CLOSE)) return { standing: 'over', words: 'high' }
  return { standing: 'good', words: 'on target' }
}

/** Added sugar and saturated fat: amounts to stay under. */
function limit(amount: number, target: number): Pick<PlateGoal, 'standing' | 'words'> {
  // Compared as shown, so "8 of 8 g" never reads as over.
  return Math.round(amount) > Math.round(target)
    ? { standing: 'over', words: 'over limit' }
    : { standing: 'good', words: 'under limit' }
}

/**
 * Sodium's 2,000 mg aim (the firm cap is 2,300) and cholesterol, a soft aim kept low when the
 * menu allows but never at the cost of protein.
 */
function aim(amount: number, target: number): Pick<PlateGoal, 'standing' | 'words'> {
  return Math.round(amount) > Math.round(target)
    ? { standing: 'over', words: 'over aim' }
    : { standing: 'good', words: 'under aim' }
}

/** Every number of a plate against the meal's budget, most important first. */
export function plateGoals(plate: Plate, budget: MealBudget): PlateGoal[] {
  const totals = totalsOf(plate.parts)
  const cholesterol = plateMore(plate.parts).cholesterolMilligrams
  const cholesterolLimit = budget.more.cholesterolMilligrams
  const row = (
    label: string,
    unit: PlateGoal['unit'],
    judge: typeof goal,
    amount: number,
    target: number,
  ): PlateGoal => ({ label, unit, amount, target, ...judge(amount, target) })
  return [
    row('Calories', '', near, totals.calories, budget.calories),
    row('Protein', ' g', goal, totals.proteinGrams, budget.proteinGrams),
    row('Carbs', ' g', near, totals.carbGrams, budget.carbGrams),
    row('Fat', ' g', near, totals.fatGrams, budget.fatGrams),
    row('Fiber', ' g', goal, totals.fiberGrams, budget.fiberGrams),
    row('Sodium', ' mg', aim, totals.sodiumMilligrams, budget.sodiumGoalMilligrams),
    row('Sugar', ' g', limit, totals.sugarGrams, budget.sugarLimitGrams),
    row('Sat. fat', ' g', limit, totals.saturatedFatGrams, budget.saturatedFatLimitGrams),
    // Only when a dish on the plate lists it: a bar at 0 would claim there is none.
    ...(cholesterol !== undefined && cholesterolLimit !== undefined
      ? [row('Cholesterol', ' mg', aim, cholesterol, cholesterolLimit)]
      : []),
  ]
}
