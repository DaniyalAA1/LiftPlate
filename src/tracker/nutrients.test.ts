import { describe, expect, it } from 'vitest'
import { readLikes, type LikesData } from '../likes/likesStorage.ts'
import type { HallDayMenu, MenuItem } from '../menuTypes.ts'
import { dayPlan } from './dayPlan.ts'
import { fillMealNutrients, nutrientLine, nutritionFromMenu, type Nutrients } from './nutrients.ts'
import { food, loggedMeal, testProfile } from './testFixtures.ts'

const date = '2026-11-11'

function item(name: string, protein: number, sodium: number): MenuItem {
  return {
    id: name.length,
    name,
    category: 'Entrees',
    servingSize: '1 serving',
    traits: [],
    nutrition: {
      calories: 300,
      proteinGrams: protein,
      fiberGrams: 2,
      sugarGrams: 1,
      sodiumMilligrams: sodium,
      totalFatGrams: 10,
      saturatedFatGrams: 2,
      carbGrams: 20,
    },
  }
}

const menu: HallDayMenu = {
  hall: 'ISR',
  date,
  gatheredAt: `${date}T10:00:00Z`,
  meals: [
    {
      name: 'Lunch',
      stations: [{ name: 'Grillworks', items: [item('Grilled Salmon', 34, 400)] }],
    },
  ],
  selfServeBars: [{ name: 'Salad Bar', items: [item('Steamed Broccoli', 3, 30)] }],
}

const salmonLunch = {
  ...loggedMeal('Lunch', 830),
  dishes: [
    { name: 'Grilled Salmon', stationName: 'Grillworks', servings: 1.5 },
    { name: 'Steamed Broccoli', stationName: 'Salad Bar' },
  ],
}

describe('nutrients of logged plates', () => {
  it('works out a plate from the menu, counting servings', () => {
    const nutrients = nutritionFromMenu(salmonLunch.dishes, menu)?.nutrients
    expect(nutrients?.proteinGrams).toBe(34 * 1.5 + 3)
    expect(nutrients?.sodiumMilligrams).toBe(400 * 1.5 + 30)
    expect(nutrients?.saturatedFatGrams).toBe(2 * 1.5 + 2)
  })

  it('gives up when a dish is not on the menu, rather than counting it as nothing', () => {
    const typedIn = [{ name: 'Chipotle bowl', stationName: 'Not from the menu' }]
    expect(nutritionFromMenu(typedIn, menu)).toBeNull()
  })

  it("fills in the menu day's older plates once, and leaves other days alone", () => {
    const otherDay = loggedMeal('Lunch', 700, '2026-11-10')
    const likes: LikesData = { meals: [salmonLunch, otherDay], ratings: [], blocked: [] }
    const filled = fillMealNutrients(likes, menu)
    expect(filled.meals[0].nutrients?.proteinGrams).toBe(54)
    expect(filled.meals[1].nutrients).toBeUndefined()
    // Nothing left to fill: the same data comes back, so nothing is saved again.
    expect(fillMealNutrients(filled, menu)).toBe(filled)
  })

  it('keeps a meal whose saved nutrients are damaged, without them', () => {
    const damaged = { ...salmonLunch, nutrients: { proteinGrams: -5 } }
    const [meal] = readLikes({ meals: [damaged], ratings: [] }).meals
    expect(meal.mealName).toBe('Lunch')
    expect(meal.nutrients).toBeUndefined()
  })
})

describe("the day's nutrients on the Today tab", () => {
  const lunchNutrients: Nutrients = {
    proteinGrams: 54,
    carbGrams: 60,
    fatGrams: 25,
    fiberGrams: 9,
    sugarGrams: 4,
    saturatedFatGrams: 5,
    sodiumMilligrams: 630,
  }

  it('adds up meals and foods, and names what was logged as calories only', () => {
    const yogurt = {
      ...food(90),
      name: 'Chobani Zero Sugar',
      proteinGrams: 11,
      carbGrams: 6,
      fatGrams: 0,
      fiberGrams: 0,
      sugarGrams: 0,
      saturatedFatGrams: 0,
      sodiumMilligrams: 55,
    }
    const result = dayPlan(testProfile, {
      date,
      loggedMeals: [{ ...salmonLunch, nutrients: lunchNutrients }],
      foods: [yogurt, food(300)],
      workouts: [],
    })
    expect(result.eatenNutrients.proteinGrams).toBe(65)
    expect(result.eatenNutrients.sodiumMilligrams).toBe(685)
    expect(result.missingDetails).toEqual(['Medium snack'])
  })

  it('shows a meal saved before nutrients were kept as calories only', () => {
    const result = dayPlan(testProfile, {
      date,
      loggedMeals: [loggedMeal('Lunch', 830)],
      foods: [],
      workouts: [],
    })
    expect(result.missingDetails).toEqual(['Lunch'])
    expect(result.eatenNutrients.proteinGrams).toBe(0)
  })

  it('writes one line per meal, leaving out what is unknown', () => {
    expect(nutrientLine({ proteinGrams: 54.4, sodiumMilligrams: 1630, fiberGrams: null })).toBe(
      '54 g protein · 1,630 mg sodium',
    )
  })
})
