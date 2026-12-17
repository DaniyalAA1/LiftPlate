import { describe, expect, it } from 'vitest'
import type { LoggedMeal } from '../likes/likesStorage.ts'
import type { MealBudget } from '../plan/plateBuilder.ts'
import type { FoodEntry } from './foodLog.ts'
import { adjustedMealBudget, MIN_MEAL_CALORIES, type AdjustmentStyle } from './mealAdjustment.ts'

// Lunch and dinner from a 2,400-calorie day.
const regular: MealBudget = {
  calories: 1200,
  proteinGrams: 90,
  carbGrams: 120,
  fatGrams: 33,
  fiberGrams: 15,
  sodiumGoalMilligrams: 1150,
  sugarLimitGrams: 25,
  saturatedFatLimitGrams: 12,
  more: {},
}
const date = '2026-10-29'

function lunch(calories: number): LoggedMeal {
  return {
    id: 'lunch',
    date,
    mealName: 'Lunch',
    loggedAt: '2026-10-29T17:00:00Z',
    dishes: [{ name: 'Beef Bulgogi', stationName: 'Fusion 48' }],
    calories,
    status: 'rated',
  }
}

function snack(calories: number): FoodEntry {
  return {
    id: `snack-${calories}`,
    date,
    name: 'Medium snack',
    calories,
    proteinGrams: null,
    carbGrams: null,
    fatGrams: null,
    loggedAt: '2026-10-29T20:00:00Z',
  }
}

function dinner(
  style: AdjustmentStyle,
  loggedMeals: LoggedMeal[],
  foods: FoodEntry[],
  snackAllowance = 0,
) {
  return adjustedMealBudget({
    // With snacks set aside, each meal's regular share is smaller.
    regular: { ...regular, calories: regular.calories - snackAllowance / 2 },
    dailyCalories: 2400,
    mealsEaten: ['Lunch', 'Dinner'],
    mealName: 'Dinner',
    date,
    loggedMeals,
    foods,
    style,
    snackAllowance,
  })
}

describe('adjustedMealBudget', () => {
  it('leaves dinner alone when the day went as planned', () => {
    const result = dinner('exact', [lunch(1200)], [])
    expect(result.budget.calories).toBe(1200)
    expect(result.note).toBeNull()
  })

  it('takes a whole snack out of dinner for a student who wants to hit the target exactly', () => {
    const result = dinner('exact', [lunch(1200)], [snack(300)])
    expect(result.budget.calories).toBe(900)
    // Carbs follow the calories; the snack's protein was not given, so dinner keeps its own.
    expect(result.budget.carbGrams).toBeCloseTo(90)
    expect(result.budget.proteinGrams).toBe(90)
    expect(result.note).toContain('about 300 more calories than planned')
  })

  it('aims dinner at the cholesterol and calcium left after lunch, and says so for cholesterol', () => {
    const withShares = { ...regular, more: { cholesterolMilligrams: 150, calciumMilligrams: 650 } }
    const eggLunch = {
      ...lunch(1200),
      more: { cholesterolMilligrams: 250, calciumMilligrams: 650 },
    }
    const result = adjustedMealBudget({
      regular: withShares,
      dailyCalories: 2400,
      mealsEaten: ['Lunch', 'Dinner'],
      mealName: 'Dinner',
      date,
      loggedMeals: [eggLunch],
      foods: [],
      style: 'exact',
      snackAllowance: 0,
    })
    // 300 mg a day less the 250 at lunch is 50, but never below half the usual 150.
    expect(result.budget.more.cholesterolMilligrams).toBe(75)
    expect(result.budget.more.calciumMilligrams).toBe(650)
    expect(result.note).toContain('at most 75 mg cholesterol instead of 150 mg')
  })

  it('aims dinner at the sodium left after a salty lunch, by the share the profile sets', () => {
    const saltyLunch = {
      ...lunch(1200),
      nutrients: {
        proteinGrams: 90,
        carbGrams: 120,
        fatGrams: 33,
        fiberGrams: 15,
        sugarGrams: 10,
        saturatedFatGrams: 12,
        sodiumMilligrams: 1500,
      },
    }
    expect(dinner('exact', [saltyLunch], []).budget.sodiumGoalMilligrams).toBe(800)
    const partway = dinner('partway', [saltyLunch], [])
    expect(partway.budget.sodiumGoalMilligrams).toBe(975)
    expect(partway.budget.proteinGrams).toBe(90)
    expect(partway.note).toContain('at most 975 mg sodium instead of 1,150 mg')
    expect(dinner('regular', [saltyLunch], []).budget.sodiumGoalMilligrams).toBe(1150)
  })

  it('never cuts a limit below half its share, so a plate can still be built', () => {
    const verySaltyLunch = {
      ...lunch(1200),
      nutrients: {
        proteinGrams: 90,
        carbGrams: 120,
        fatGrams: 33,
        fiberGrams: 15,
        sugarGrams: 10,
        saturatedFatGrams: 12,
        sodiumMilligrams: 4000,
      },
    }
    expect(dinner('exact', [verySaltyLunch], []).budget.sodiumGoalMilligrams).toBe(575)
  })

  it('asks dinner for less protein after a logged protein shake', () => {
    const shake = { ...snack(150), name: 'Fairlife shake', proteinGrams: 30 }
    expect(dinner('exact', [lunch(1200)], [shake]).budget.proteinGrams).toBe(60)
  })

  it('takes half of it out when adjusting partway', () => {
    expect(dinner('partway', [lunch(1200)], [snack(300)]).budget.calories).toBe(1050)
  })

  it('keeps dinner regular for a student who chose that, and says why', () => {
    const result = dinner('regular', [lunch(1200)], [snack(300)])
    expect(result.budget.calories).toBe(1200)
    expect(result.note).toContain('stays regular')
  })

  it('never suggests a meal below the minimum, even after a big day', () => {
    const result = dinner('exact', [lunch(1800)], [snack(800)])
    expect(result.budget.calories).toBe(MIN_MEAL_CALORIES)
    expect(result.note).toContain('the smallest meal the app suggests')
  })

  it('spreads a morning snack over both meals still to come', () => {
    expect(dinner('exact', [], [snack(300)]).budget.calories).toBe(1050)
  })

  it('ignores food from other days', () => {
    const yesterday = { ...snack(500), date: '2026-10-28' }
    expect(dinner('exact', [lunch(1200)], [yesterday]).budget.calories).toBe(1200)
  })
})

describe('adjustedMealBudget with a usual snack set aside', () => {
  const yogurt = { ...snack(140), name: 'Greek yogurt', usualSnack: true }

  it('keeps dinner the same when the usual snack is eaten', () => {
    const result = dinner('exact', [lunch(1130)], [yogurt], 140)
    expect(result.budget.calories).toBe(1130)
    expect(result.note).toBeNull()
  })

  it('still adjusts for food beyond the usual snack', () => {
    const result = dinner('exact', [lunch(1130)], [yogurt, snack(300)], 140)
    expect(result.budget.calories).toBe(830)
  })

  it('counts a usual snack beyond the amount set aside like any other food', () => {
    const secondYogurt = { ...yogurt, id: 'second-yogurt' }
    const result = dinner('exact', [lunch(1130)], [yogurt, secondYogurt], 140)
    expect(result.budget.calories).toBe(990)
  })
})

describe('workout calories', () => {
  function withWorkout(style: AdjustmentStyle, loggedMeals: LoggedMeal[], workoutCalories: number) {
    return adjustedMealBudget({
      regular,
      dailyCalories: 2400,
      mealsEaten: ['Lunch', 'Dinner'],
      mealName: 'Dinner',
      date,
      loggedMeals,
      foods: [],
      style,
      snackAllowance: 0,
      workoutCalories,
    })
  }

  it('splits a morning workout between lunch and dinner, as carbs', () => {
    const result = withWorkout('regular', [], 400)
    expect(result.workoutCalories).toBe(200)
    expect(result.budget.calories).toBe(1400)
    // 200 calories of carbs is 50 g.
    expect(result.budget.carbGrams).toBe(170)
    expect(result.budget.proteinGrams).toBe(90)
  })

  it('gives all of it to dinner when lunch was already eaten as planned', () => {
    for (const style of ['regular', 'partway', 'exact'] as const) {
      expect(withWorkout(style, [lunch(1200)], 400).budget.calories).toBe(1600)
    }
  })

  it('does not give the calories twice when a bigger lunch already used them', () => {
    // Lunch took its 200-calorie share of the workout.
    const result = withWorkout('partway', [lunch(1400)], 400)
    expect(result.budget.calories).toBe(1400)
    expect(result.note).toBeNull()
    // Eating 600 over uses all 400 of the workout; the other 200 adjusts as usual.
    const overate = withWorkout('exact', [lunch(1800)], 400)
    expect(overate.workoutCalories).toBe(0)
    expect(overate.budget.calories).toBe(1000)
  })
})
