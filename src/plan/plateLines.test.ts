import { describe, expect, it } from 'vitest'
import { learnLikes } from '../likes/learning.ts'
import type { Meal, MenuItem } from '../menuTypes.ts'
import { NO_RESTRICTIONS } from '../profile/restrictions.ts'
import { lineMinutes, suggestPlates, type MealBudget } from './plateBuilder.ts'
import { redMeatAllowance } from './redMeat.ts'

function dish(id: number, name: string, category: string, calories: number, protein: number) {
  const item: MenuItem = {
    id,
    name,
    category,
    servingSize: 'Serving',
    traits: [],
    nutrition: {
      calories,
      proteinGrams: protein,
      fiberGrams: 3,
      sugarGrams: 1,
      sodiumMilligrams: 150,
      totalFatGrams: 5,
      saturatedFatGrams: 1,
      carbGrams: 20,
    },
  }
  return item
}

const lunch: Meal = {
  name: 'Lunch',
  stations: [
    // The best main is at the station with the long line.
    { name: 'Grillworks', items: [dish(1, 'Grilled Chicken Breast', 'Proteins', 160, 35)] },
    {
      name: 'Saporito Pasta',
      items: [
        dish(2, 'Turkey Meatballs', 'Entrees', 220, 20),
        dish(3, 'Steamed Broccoli', 'Vegetables', 40, 3),
        dish(4, 'Whole Wheat Penne', 'Starches', 180, 6),
      ],
    },
  ],
}

const budget: MealBudget = {
  calories: 700,
  proteinGrams: 60,
  carbGrams: 70,
  fatGrams: 20,
  fiberGrams: 12,
  sodiumGoalMilligrams: 1000,
  sugarLimitGrams: 25,
  saturatedFatLimitGrams: 12,
  more: {},
}

const LINES: Record<string, number> = { Grillworks: 20, 'Saporito Pasta': 5 }

function stationsUsed(minutesLeft: number | null) {
  return suggestPlates(lunch, budget, {
    restrictions: NO_RESTRICTIONS,
    likes: { model: learnLikes([]), enjoymentWeight: 1 },
    redMeat: redMeatAllowance('noLimit', 0),
    lines: { minutesAt: (station) => LINES[station], minutesLeft },
  }).map((plate) => [...new Set(plate.parts.map((part) => part.stationName))])
}

describe('plates and lines', () => {
  it('counts one wait per station, however many dishes come from it', () => {
    const parts = lunch.stations[1].items.map((item) => ({
      role: 'side' as const,
      item,
      stationName: 'Saporito Pasta',
      servings: 1,
    }))
    expect(lineMinutes(parts, (station) => LINES[station])).toBe(5)
  })

  it('uses the long-line station when there is time', () => {
    expect(stationsUsed(null).flat()).toContain('Grillworks')
  })

  it('leaves out stations whose lines do not fit in the time left', () => {
    const plates = stationsUsed(15)
    expect(plates.length).toBeGreaterThan(0)
    for (const stations of plates) expect(stations).toEqual(['Saporito Pasta'])
  })
})
