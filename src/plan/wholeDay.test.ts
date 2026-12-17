import { describe, expect, it } from 'vitest'
import { learnLikes } from '../likes/learning.ts'
import { NO_LIKES } from '../likes/likesStorage.ts'
import type { HallDayMenu, Meal, MenuItem } from '../menuTypes.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { food, loggedMeal, testProfile } from '../tracker/testFixtures.ts'
import { planWholeDay } from './wholeDay.ts'

const date = '2026-11-11'

function dish(id: number, name: string, category: string, calories: number, protein: number) {
  const item: MenuItem = {
    id,
    name,
    category,
    servingSize: 'Piece',
    traits: [],
    nutrition: {
      calories,
      proteinGrams: protein,
      fiberGrams: 3,
      sugarGrams: 2,
      sodiumMilligrams: 200,
      totalFatGrams: 6,
      saturatedFatGrams: 2,
      carbGrams: 20,
    },
  }
  return item
}

function meal(name: string, firstId: number): Meal {
  return {
    name,
    stations: [
      {
        name: 'Grillworks',
        items: [
          dish(firstId, `${name} Grilled Chicken`, 'Entrees', 200, 30),
          dish(firstId + 1, `${name} Turkey Burger`, 'Entrees', 250, 24),
          dish(firstId + 2, `${name} Broccoli`, 'Vegetables', 40, 3),
          dish(firstId + 3, `${name} Brown Rice`, 'Starches', 160, 4),
        ],
      },
    ],
  }
}

const menu: HallDayMenu = {
  hall: 'ISR',
  date,
  gatheredAt: `${date}T10:00:00.000Z`,
  meals: [meal('Lunch', 1), meal('Dinner', 11)],
  selfServeBars: [],
}

const plan = (snacksPerDay: number, profile: Profile = testProfile, extra = {}) =>
  planWholeDay({
    menu,
    profile,
    likesData: NO_LIKES,
    likesModel: learnLikes([]),
    foods: [],
    workouts: [],
    snacksPerDay,
    ...extra,
  })

describe('the whole day plan', () => {
  it('plans a plate for lunch and for dinner and adds them up', () => {
    const day = plan(0)
    expect(day.meals.map((meal) => [meal.mealName, meal.status])).toEqual([
      ['Lunch', 'planned'],
      ['Dinner', 'planned'],
    ])
    const plates = day.meals.flatMap((meal) => (meal.status === 'planned' ? [meal.plate] : []))
    expect(day.totals.calories).toBeCloseTo(plates[0].totals.calories + plates[1].totals.calories)
    expect(day.totals.proteinGrams).toBeCloseTo(
      plates[0].totals.proteinGrams + plates[1].totals.proteinGrams,
    )
    expect(day.snacks).toMatchObject({ count: 0, calories: 0 })
    expect(day.everyNutrientCounted).toBe(true)
  })

  it('makes room for more snacks by shrinking the plates', () => {
    const none = plan(0)
    const three = plan(3)
    // "Something else" snacks are planned at 200 calories each.
    expect(three.snacks).toMatchObject({ count: 3, calories: 600, caloriesEach: 200 })
    const plateCalories = (day: typeof none) => day.totals.calories - day.snacks.calories
    expect(plateCalories(three)).toBeLessThan(plateCalories(none))
    expect(three.everyNutrientCounted).toBe(false)
  })

  it('never plans fewer than zero snacks', () => {
    expect(plan(-2).snacks.count).toBe(0)
  })

  it('counts a meal already eaten instead of planning it again', () => {
    const day = plan(0, testProfile, {
      likesData: { ...NO_LIKES, meals: [loggedMeal('Lunch', 900)] },
    })
    expect(day.meals[0]).toMatchObject({ mealName: 'Lunch', status: 'eaten', calories: 900 })
    expect(day.meals[1].status).toBe('planned')
    const dinner = day.meals[1]
    if (dinner.status !== 'planned') throw new Error('dinner should be planned')
    expect(day.totals.calories).toBeCloseTo(900 + dinner.plate.totals.calories)
    expect(day.everyNutrientCounted).toBe(false)
  })

  it("adds a logged meal's saved nutrients to the day, not just its calories", () => {
    const nutrients = {
      proteinGrams: 60,
      carbGrams: 70,
      fatGrams: 25,
      fiberGrams: 12,
      sugarGrams: 9,
      saturatedFatGrams: 6,
      sodiumMilligrams: 700,
    }
    const day = plan(0, testProfile, {
      likesData: { ...NO_LIKES, meals: [{ ...loggedMeal('Lunch', 900), nutrients }] },
    })
    const dinner = day.meals[1]
    if (dinner.status !== 'planned') throw new Error('dinner should be planned')
    expect(day.totals.fiberGrams).toBeCloseTo(12 + dinner.plate.totals.fiberGrams, 0)
    expect(day.totals.sodiumMilligrams).toBeCloseTo(700 + dinner.plate.totals.sodiumMilligrams, -1)
    expect(day.everyNutrientCounted).toBe(true)
  })

  it("adds up the day's cholesterol and vitamins from lunch eaten and dinner planned", () => {
    const eggLunch = {
      ...loggedMeal('Lunch', 900),
      more: { cholesterolMilligrams: 250, vitaminCMilligrams: 20 },
      moreEstimated: ['vitaminCMilligrams' as const],
    }
    const day = plan(0, testProfile, { likesData: { ...NO_LIKES, meals: [eggLunch] } })
    // Dinner's dishes list neither, so the day is at least lunch's, and says so.
    expect(day.more.more).toEqual({ cholesterolMilligrams: 250, vitaminCMilligrams: 20 })
    expect(day.more.moreMissing).toEqual(['cholesterolMilligrams', 'vitaminCMilligrams'])
    expect(day.more.moreEstimated).toEqual(['vitaminCMilligrams'])
  })

  it('counts logged foods and usual snacks already eaten', () => {
    const snack = { ...food(200), usualSnack: true }
    const day = plan(2, testProfile, { foods: [snack] })
    // Two 200 calorie snacks are planned and one is logged, so one is left.
    expect(day.snacks.calories).toBe(200)
    expect(day.loggedFoodCalories).toBe(200)
  })

  it('says when the hall is not serving one of the usual meals', () => {
    const day = plan(0, { ...testProfile, mealsEaten: ['Breakfast', 'Lunch'] })
    expect(day.meals.map((meal) => meal.status)).toEqual(['notServed', 'planned'])
  })
})
