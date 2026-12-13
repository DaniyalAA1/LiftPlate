// The daily calorie target as a few steps a student can follow and check by hand, from
// resting calories to the final number, with where each step comes from.

import { ACTIVITY_LEVELS, type MaintenanceSource, type Profile } from './profileTypes.ts'
import type { Targets } from './targets.ts'

export type CalorieStep = {
  /** What this step does, such as "× 1.55" or "− 250"; empty for the first step. */
  change: string
  /** What the step is, in a few plain words. */
  label: string
  /** Where the number comes from. */
  source: string
  /** The running total after this step. */
  total: number
}

const POUNDS_PER_KG = 2.20462

function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('en-US')
}

function weeklyAmount(profile: Profile): string {
  if (profile.units === 'metric') return `${Math.round(profile.paceKgPerWeek * 100) / 100} kg`
  return `${Math.round(profile.paceKgPerWeek * POUNDS_PER_KG * 100) / 100} lb`
}

function goalStep(profile: Profile, targets: Targets): Omit<CalorieStep, 'total'> {
  const change = targets.goalCalorieChange
  if (change === 0) {
    return {
      change: '+ 0',
      label: profile.bodyGoal === 'maintain' ? 'Keep your weight' : 'No change',
      source:
        profile.bodyGoal === 'maintain'
          ? 'Your goal is to maintain.'
          : 'The app does not set a deficit for your profile; see the note above.',
    }
  }
  const losing = change < 0
  // Profiles saved before the muscle goals asked for an amount keep 250 a day, with no amount.
  const amount = profile.paceKgPerWeek > 0 ? `${weeklyAmount(profile)} ` : 'a little '
  return {
    change: `${losing ? '−' : '+'} ${formatNumber(Math.abs(change))}`,
    label: `${losing ? 'Lose' : 'Gain'} ${amount}a week`,
    source: 'About 3,500 calories per pound of body weight (7,700 per kg), spread over 7 days.',
  }
}

/** The whole calculation in one or two plain sentences, for the top of the section. */
export function calorieSummary(profile: Profile, targets: Targets): string {
  const burned = targets.maintenanceIsOwn
    ? `By your own number, you burn about ${formatNumber(targets.maintenanceCalories)} calories a day`
    : `You burn about ${formatNumber(targets.maintenanceCalories)} calories a day`
  const change = targets.goalCalorieChange
  let summary: string
  if (change === 0) {
    summary =
      profile.bodyGoal === 'maintain'
        ? `${burned}, so eating that much keeps your weight steady.`
        : `${burned}. The app does not set a deficit for you (see the note above), so your target is the same.`
  } else {
    const losing = change < 0
    const amount = profile.paceKgPerWeek > 0 ? `about ${weeklyAmount(profile)}` : 'a little'
    summary = `${burned}. Eating ${formatNumber(Math.abs(change))} ${losing ? 'fewer' : 'more'} ${losing ? 'loses' : 'gains'} ${amount} a week, so your target is ${formatNumber(targets.maintenanceCalories + change)}.`
  }
  if (targets.raisedToCalorieFloor) {
    summary += ` It is raised to ${formatNumber(targets.calories)}, the lowest the app goes without medical supervision.`
  }
  return summary
}

/**
 * The steps as one equation that ends at the target, such as "2,051 × 1.55 − 250 = 2,930"
 * (or "3,000 − 250 = 2,750" from the student's own maintenance), with "raised to 1,500"
 * when the calorie floor applies.
 */
export function calorieEquation(targets: Targets): string {
  const change = targets.goalCalorieChange
  const changePart =
    change === 0 ? '' : ` ${change < 0 ? '−' : '+'} ${formatNumber(Math.abs(change))}`
  const start = targets.maintenanceIsOwn
    ? formatNumber(targets.maintenanceCalories)
    : `${formatNumber(targets.restingCalories)} × ${targets.activityMultiplier}`
  const equation = `${start}${changePart} = ${formatNumber(targets.maintenanceCalories + change)}`
  return targets.raisedToCalorieFloor
    ? `${equation}, raised to ${formatNumber(targets.calories)}`
    : equation
}

const SOURCE_PHRASES: Record<MaintenanceSource, string> = {
  weightTracking: ', from tracking your weight and food',
  watch: ', from a fitness watch or app',
  other: '',
}

/** The first steps: the formula's resting calories and exercise, or the student's own number. */
function maintenanceSteps(profile: Profile, targets: Targets): CalorieStep[] {
  if (profile.ownMaintenance) {
    return [
      {
        change: '',
        label: 'Your maintenance',
        source: `The number you entered${SOURCE_PHRASES[profile.ownMaintenance.source]}, in place of the formula. The formula's estimate for you is ${formatNumber(targets.formulaMaintenanceCalories)}.`,
        total: targets.maintenanceCalories,
      },
    ]
  }
  const activity = ACTIVITY_LEVELS.find((level) => level.value === profile.activityLevel)
  return [
    {
      change: '',
      label: 'Burned at rest',
      source:
        'What your body burns at complete rest, from the Mifflin-St Jeor equation with your height, weight, age, and sex.',
      total: targets.restingCalories,
    },
    {
      change: `× ${targets.activityMultiplier}`,
      label: 'With your exercise',
      source: `The standard multiplier for ${activity ? activity.label.toLowerCase() : 'your activity level'}, giving the calories that keep your weight steady.`,
      total: targets.maintenanceCalories,
    },
  ]
}

/** The steps from maintenance to the daily target. The last total is the target. */
export function calorieSteps(profile: Profile, targets: Targets): CalorieStep[] {
  const steps: CalorieStep[] = [
    ...maintenanceSteps(profile, targets),
    {
      ...goalStep(profile, targets),
      total: targets.maintenanceCalories + targets.goalCalorieChange,
    },
  ]
  if (targets.raisedToCalorieFloor) {
    steps.push({
      change: '↑',
      label: 'Raised to the minimum',
      source: 'The usual floor for eating without medical supervision.',
      total: targets.calories,
    })
  }
  return steps
}
