import { describe, expect, it } from 'vitest'
import type { MenuItem } from '../menuTypes.ts'
import type { PlatePart } from './plateBuilder.ts'
import { partCalories, whereAndHowMuch } from './plateDisplay.ts'

function part(servingSize: string, servings: number): PlatePart {
  const item = {
    id: 1,
    name: 'Dish',
    category: 'Entrees',
    servingSize,
    traits: [],
    nutrition: null,
  }
  return { role: 'main', item: item as MenuItem, stationName: 'Grillworks', servings }
}

describe('whereAndHowMuch', () => {
  it('gives the size of each serving when there are several', () => {
    expect(whereAndHowMuch(part('1/2 Cup', 2))).toBe('Grillworks · 1/2 Cup each')
    expect(whereAndHowMuch(part('1/2 Cup', 1))).toBe('Grillworks · 1/2 Cup')
  })

  it('names only the station for dishes served one piece at a time', () => {
    for (const size of ['Each', '1 Each', 'piece', 'Serving', '']) {
      expect(whereAndHowMuch(part(size, 2))).toBe('Grillworks')
    }
  })

  it('does not say "each" twice', () => {
    expect(whereAndHowMuch(part('6 Each', 2))).toBe('Grillworks · 6 Each per serving')
  })
})

describe('partCalories', () => {
  it('gives the calories for all servings of a part', () => {
    const twoServings = part('1/2 Cup', 2)
    twoServings.item.nutrition = { ...emptyNutrition, calories: 120 }
    expect(partCalories(twoServings)).toBe('240 cal')
  })

  it('shows a dash when the label has no calories', () => {
    expect(partCalories(part('1/2 Cup', 1))).toBe('–')
  })
})

const emptyNutrition = {
  calories: null,
  proteinGrams: null,
  fiberGrams: null,
  sugarGrams: null,
  sodiumMilligrams: null,
  totalFatGrams: null,
  saturatedFatGrams: null,
  carbGrams: null,
}
