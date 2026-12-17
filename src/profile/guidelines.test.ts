import { describe, expect, it } from 'vitest'
import { goalGuidelines, limitGuidelines, rangePosition } from './guidelines.ts'
import type { Profile } from './profileTypes.ts'
import { NO_RESTRICTIONS } from './restrictions.ts'
import { calculateTargets } from './targets.ts'
import { NO_TREATS } from '../plan/treats.ts'
import { NO_FOOD_KINDS } from '../likes/foodKinds.ts'

// A made-up student: lifting while losing fat slowly, moderately active.
const student: Profile = {
  units: 'imperial',
  age: 20,
  sex: 'male',
  heightCm: 185,
  weightKg: 93.5,
  bodyFatPercent: null,
  activityLevel: 'moderate',
  ownMaintenance: null,
  bodyGoal: 'recomp',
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

function goalsFor(profile: Profile) {
  return goalGuidelines(profile, calculateTargets(profile))
}

describe('goalGuidelines', () => {
  it('shows every goal with a range and a source, and the targets fall within them', () => {
    const goals = goalsFor(student)
    expect(goals.map((goal) => goal.label)).toEqual([
      'Calories',
      'Protein',
      'Carbs',
      'Fat',
      'Fiber',
    ])
    for (const goal of goals) {
      expect(rangePosition(goal)).toBe('within')
      expect(goal.source.length).toBeGreaterThan(20)
    }
  })

  it('gives fat as 20 to 35% of calories, in grams', () => {
    const targets = calculateTargets(student)
    const fat = goalGuidelines(student, targets).find((goal) => goal.label === 'Fat')
    expect(fat?.range).toEqual({
      low: Math.round((targets.calories * 0.2) / 9),
      high: Math.round((targets.calories * 0.35) / 9),
    })
  })

  it('sets the calorie range from the safe deficit when losing, and none when maintaining', () => {
    const targets = calculateTargets(student)
    const calories = goalGuidelines(student, targets)[0]
    expect(calories.range).toEqual({
      low: targets.maintenanceCalories - 1000,
      high: targets.maintenanceCalories,
    })
    const maintaining = goalsFor({ ...student, bodyGoal: 'maintain', paceKgPerWeek: 0 })[0]
    expect(maintaining.range).toBeNull()
    expect(rangePosition(maintaining)).toBeNull()
  })

  it('marks a target outside its range', () => {
    // 3 lb a week is past the 1,000-calorie safe deficit
    const fast = goalsFor({ ...student, bodyGoal: 'loseFat', paceKgPerWeek: 1.36 })[0]
    expect(rangePosition(fast)).toBe('below')
  })

  it('names the protein research that fits the goal', () => {
    expect(goalsFor(student)[1].source).toMatch(/Helms et al\. 2014/)
    const bulking = goalsFor({ ...student, bodyGoal: 'buildMuscle' })[1]
    expect(bulking.source).toMatch(/Morton et al\. 2018/)
  })

  it('treats fiber as at least a minimum, with no upper end', () => {
    const fiber = goalsFor(student)[4]
    expect(fiber.range).toEqual({ low: 30, high: null })
  })
})

describe('limitGuidelines', () => {
  it('sets the limits by the American Heart Association, with the looser guidelines beside them', () => {
    const limits = limitGuidelines(student, calculateTargets(student))
    expect(limits.map((limit) => limit.label)).toEqual(['Sodium', 'Added sugar', 'Saturated fat'])
    expect(limits[0].guidance).toBe('Aim for 2,000 mg or less.')
    expect(limits[1].limitText).toBe('36 g')
    expect(limits[1].source).toMatch(/at most 36 g a day for men/)
    expect(limits[1].guidance).toMatch(/Dietary Guidelines allow up to \d+ g/)
    expect(limits[2].source).toMatch(/6% of calories/)
  })
})
