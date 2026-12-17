import { describe, expect, it } from 'vitest'
import { calorieEquation, calorieSteps, calorieSummary } from './calorieSteps.ts'
import type { Profile } from './profileTypes.ts'
import { NO_RESTRICTIONS } from './restrictions.ts'
import { calculateTargets } from './targets.ts'
import { NO_TREATS } from '../plan/treats.ts'
import { NO_FOOD_KINDS } from '../likes/foodKinds.ts'

const student: Profile = {
  units: 'imperial',
  age: 20,
  sex: 'male',
  heightCm: 180,
  weightKg: 80,
  bodyFatPercent: null,
  activityLevel: 'moderate',
  ownMaintenance: null,
  bodyGoal: 'recomp',
  // 0.5 lb a week
  paceKgPerWeek: 0.22679619,
  trainingFocus: 'strength',
  eventDate: null,
  goalInOwnWords: '',
  restrictions: NO_RESTRICTIONS,
  conditions: [],
  mealsEaten: ['Lunch', 'Dinner'],
  toGoMeals: [],
  enjoymentBalance: 'balanced',
  redMeatLimit: 'guideline',
  sweetTreats: NO_TREATS,
  adjustAfterEating: 'partway',
  fiberPriority: 'standard',
  foodKinds: NO_FOOD_KINDS,
  workoutCalories: 'half',
  snacking: { frequency: 'rarely', usual: [], feeling: 'works' },
}

function stepsFor(profile: Profile) {
  const targets = calculateTargets(profile)
  return { targets, steps: calorieSteps(profile, targets) }
}

describe('calorieSteps', () => {
  it('goes from resting calories to the target, and each step adds up', () => {
    const { targets, steps } = stepsFor(student)
    expect(steps.map((step) => [step.change, step.label, step.total])).toEqual([
      ['', 'Burned at rest', 1830],
      ['× 1.55', 'With your exercise', 2840],
      ['− 250', 'Lose 0.5 lb a week', 2590],
    ])
    expect(steps.at(-1)?.total).toBe(targets.calories)
    expect(steps[1].source).toMatch(/moderate exercise 3–5 days a week/)
  })

  it('sums it up in one plain sentence', () => {
    const { targets } = stepsFor(student)
    expect(calorieSummary(student, targets)).toBe(
      'You burn about 2,840 calories a day. Eating 250 fewer loses about 0.5 lb a week, so your target is 2,590.',
    )
    const maintaining = { ...student, bodyGoal: 'maintain' as const, paceKgPerWeek: 0 }
    expect(calorieSummary(maintaining, calculateTargets(maintaining))).toBe(
      'You burn about 2,840 calories a day, so eating that much keeps your weight steady.',
    )
  })

  it('shows no change when maintaining', () => {
    const { targets, steps } = stepsFor({ ...student, bodyGoal: 'maintain', paceKgPerWeek: 0 })
    expect(steps[2].change).toBe('+ 0')
    expect(steps.at(-1)?.total).toBe(targets.calories)
  })

  it('adds a step when the target is raised to the calorie floor', () => {
    const { targets, steps } = stepsFor({
      ...student,
      activityLevel: 'sedentary',
      bodyGoal: 'loseFat',
      // 3 lb a week
      paceKgPerWeek: 1.36,
    })
    expect(steps.at(-1)?.label).toBe('Raised to the minimum')
    expect(steps.at(-1)?.total).toBe(targets.calories)
  })

  it('puts the steps together in one equation that ends at the target', () => {
    expect(calorieEquation(calculateTargets(student))).toBe('1,830 × 1.55 − 250 = 2,590')
    const maintaining = calculateTargets({ ...student, bodyGoal: 'maintain', paceKgPerWeek: 0 })
    expect(calorieEquation(maintaining)).toBe('1,830 × 1.55 = 2,840')
    const floored = calculateTargets({
      ...student,
      activityLevel: 'sedentary',
      bodyGoal: 'loseFat',
      paceKgPerWeek: 1.36,
    })
    expect(calorieEquation(floored)).toBe('1,830 × 1.2 − 1,500 = 700, raised to 1,500')
  })

  it('gives every step a source', () => {
    for (const step of stepsFor(student).steps) expect(step.source.length).toBeGreaterThan(10)
  })
})

describe('own maintenance', () => {
  const withOwn: Profile = {
    ...student,
    ownMaintenance: { calories: 3000, source: 'weightTracking' },
  }

  it('starts the steps, summary, and equation from the student’s number', () => {
    const { targets, steps } = stepsFor(withOwn)
    expect(steps.map((step) => [step.change, step.label, step.total])).toEqual([
      ['', 'Your maintenance', 3000],
      ['− 250', 'Lose 0.5 lb a week', 2750],
    ])
    expect(targets.calories).toBe(2750)
    expect(steps[0].source).toMatch(/from tracking your weight and food/)
    expect(steps[0].source).toMatch(/formula's estimate for you is 2,840/)
    expect(calorieSummary(withOwn, targets)).toMatch(
      /^By your own number, you burn about 3,000 calories a day\. .* your target is 2,750\.$/,
    )
    expect(calorieEquation(targets)).toBe('3,000 − 250 = 2,750')
  })

  it('goes back to the formula when the number is cleared', () => {
    const { targets } = stepsFor({ ...withOwn, ownMaintenance: null })
    expect(targets.maintenanceIsOwn).toBe(false)
    expect(targets.maintenanceCalories).toBe(2840)
  })
})
