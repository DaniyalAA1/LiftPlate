import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { MenuItem } from '../menuTypes.ts'
import type { MoreNutrients } from '../tracker/moreNutrients.ts'
import { readDatabase } from './foodDatabase.ts'
import { estimateDish, plainDishName } from './menuEstimates.ts'

const database = readDatabase({
  usda: JSON.parse(readFileSync('src/foods/data/usdaFoods.json', 'utf8')),
  restaurants: { year: 0, restaurants: [], foods: [] },
})

// Label numbers from ISR's menu on 2026-12-15.
function dish(
  name: string,
  [calories, protein, carbs, fat]: number[],
  more: MoreNutrients,
): MenuItem {
  return {
    id: 1,
    name,
    category: 'Vegetables',
    servingSize: '1/2 Cup',
    traits: [],
    nutrition: {
      calories,
      proteinGrams: protein,
      carbGrams: carbs,
      totalFatGrams: fat,
      fiberGrams: 2,
      sugarGrams: 1,
      sodiumMilligrams: 85,
      saturatedFatGrams: 0.5,
      more,
    },
  }
}

const broccoli = dish('Zesty Oven Roasted Broccoli', [60, 2, 4, 4.5], {
  cholesterolMilligrams: 0,
  potassiumMilligrams: 265,
})

describe('plainDishName', () => {
  it('drops labels and brands that say nothing about the food', () => {
    expect(plainDishName('Halal Beef Burger')).toBe('Beef Burger')
    expect(plainDishName("Brenda's Fire Roasted Salsa")).toBe('Fire Roasted Salsa')
    expect(plainDishName('Illinois-Grown Brown Rice')).toBe('Brown Rice')
  })
})

describe('estimateDish', () => {
  it("fills in a dish's vitamins from the same food, and marks them as estimates", () => {
    const nutrition = estimateDish(broccoli, database).nutrition!
    expect(nutrition.estimatedFrom).toMatch(/^Broccoli/)
    expect(nutrition.more?.vitaminCMilligrams).toBeGreaterThan(10)
    expect(nutrition.moreEstimated).toContain('vitaminCMilligrams')
  })

  it("never changes what the dining hall's label lists", () => {
    const nutrition = estimateDish(broccoli, database).nutrition!
    expect(nutrition.more?.potassiumMilligrams).toBe(265)
    expect(nutrition.moreEstimated).not.toContain('potassiumMilligrams')
    expect(nutrition.calories).toBe(60)
  })

  it('leaves a dish alone rather than guess from a different food', () => {
    // Before these checks: pumpkin seeds, real beef, Brussels sprouts, and sweet and sour pork.
    const unlike = [
      dish('Roasted Butternut Squash', [100, 1, 15, 5], {}),
      dish('Vegan Ground Beef', [90, 15, 7, 1], {}),
      dish('Fresh Bean Sprouts', [10, 0.5, 1, 0], {}),
      dish('Jain Sweet & Sour Tofu', [370, 10, 28, 23], {}),
    ]
    for (const item of unlike) {
      const from = estimateDish(item, database).nutrition?.estimatedFrom ?? ''
      expect(from, item.name).not.toMatch(/seeds|beef|brussels|pork/i)
    }
  })
})
