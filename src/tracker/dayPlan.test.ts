import { describe, expect, it } from 'vitest'
import { calculateTargets } from '../profile/targets.ts'
import { dayPlan, mealBudgetForDay, type DayLogs } from './dayPlan.ts'
import type { AdjustmentStyle } from './mealAdjustment.ts'
import type { SnackKind } from './snacks.ts'
import { food, loggedMeal, testProfile } from './testFixtures.ts'

const date = '2026-11-11'
const target = calculateTargets(testProfile).calories
const share = target / 2

function plan(style: AdjustmentStyle, logs: Partial<DayLogs>) {
  return dayPlan(
    { ...testProfile, adjustAfterEating: style },
    { date, loggedMeals: [], foods: [], workouts: [], ...logs },
  )
}

const caloriesOf = (result: ReturnType<typeof plan>, mealName: string) =>
  result.meals.find((meal) => meal.mealName === mealName)!.calories

describe('how the day splits', () => {
  it('shares the day evenly between lunch and dinner before anything is eaten', () => {
    const result = plan('partway', {})
    expect(result.meals.map((meal) => [meal.mealName, meal.status])).toEqual([
      ['Lunch', 'planned'],
      ['Dinner', 'planned'],
    ])
    expect(caloriesOf(result, 'Dinner')).toBeCloseTo(share)
    expect(result.dayTotal).toBeCloseTo(target)
  })

  it('gives dinner exactly what is left after a big lunch, when set to hit the target', () => {
    const result = plan('exact', { loggedMeals: [loggedMeal('Lunch', share + 400)] })
    expect(result.meals[0]).toMatchObject({ mealName: 'Lunch', status: 'eaten' })
    expect(caloriesOf(result, 'Dinner')).toBeCloseTo(share - 400)
    expect(result.dayTotal).toBeCloseTo(target)
  })

  it('makes up half by default, and the day adds up to half the difference over', () => {
    const result = plan('partway', { loggedMeals: [loggedMeal('Lunch', share + 400)] })
    expect(caloriesOf(result, 'Dinner')).toBeCloseTo(share - 200)
    expect(result.dayTotal).toBeCloseTo(target + 200)
  })

  it('counts snacks and takes them out of the meals still to come', () => {
    const result = plan('exact', { foods: [food(300)] })
    expect(result.foodCalories).toBe(300)
    expect(result.eaten).toBe(300)
    expect(caloriesOf(result, 'Lunch')).toBeCloseTo(share - 150)
    expect(result.dayTotal).toBeCloseTo(target)
  })

  it('shows a breakfast the student logged even though they do not usually eat it', () => {
    const result = plan('partway', { loggedMeals: [loggedMeal('Breakfast', 500)] })
    expect(result.meals.map((meal) => meal.mealName)).toEqual(['Breakfast', 'Lunch', 'Dinner'])
    expect(result.eaten).toBe(500)
  })
})

describe('protein left for meals after usual snacks', () => {
  const targets = calculateTargets(testProfile)
  const logs = { date, loggedMeals: [], foods: [], workouts: [] }
  const budgetWith = (usual: SnackKind[]) =>
    mealBudgetForDay(
      { ...testProfile, snacking: { frequency: 'once', usual, feeling: 'works' } },
      'Lunch',
      logs,
      // Room is set aside only when a day's plan asks for a snack (see plannedSnacksPerDay).
      1,
    ).regular

  it('is unchanged with no snacks', () => {
    const budget = mealBudgetForDay(testProfile, 'Lunch', logs).regular
    expect(budget.proteinGrams).toBeCloseTo(targets.proteinGrams / 2)
    expect(budget.calories).toBeCloseTo(targets.calories / 2)
  })

  it('takes out the snack’s own protein: more left after chips, less after Greek yogurt', () => {
    // A daily Greek yogurt (140 calories, 13 g) or chips (160 calories, 2 g).
    expect(budgetWith(['greekYogurt']).proteinGrams).toBeCloseTo((targets.proteinGrams - 13) / 2)
    expect(budgetWith(['chips']).proteinGrams).toBeCloseTo((targets.proteinGrams - 2) / 2)
  })

  it('leaves calories, fiber, and every limit at the even share', () => {
    const yogurt = budgetWith(['greekYogurt'])
    const factor = (targets.calories - 140) / targets.calories
    expect(yogurt.calories).toBeCloseTo((targets.calories - 140) / 2)
    expect(yogurt.fiberGrams).toBeCloseTo((targets.fiberGrams / 2) * factor)
    expect(yogurt.sugarLimitGrams).toBeCloseTo((targets.addedSugarLimitGrams / 2) * factor)
    expect(yogurt.saturatedFatLimitGrams).toBeCloseTo((targets.saturatedFatLimitGrams / 2) * factor)
    expect(yogurt.sodiumGoalMilligrams).toBeCloseTo((targets.sodiumGoalMilligrams / 2) * factor)
  })

  it('keeps the even share when a usual snack’s protein is unknown', () => {
    const factor = (targets.calories - 200) / targets.calories
    expect(budgetWith(['other']).proteinGrams).toBeCloseTo((targets.proteinGrams / 2) * factor)
  })
})
