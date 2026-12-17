import { describe, expect, it } from 'vitest'
import type { HallDayMenu, MenuItem } from '../menuTypes.ts'
import { sugarIsNatural, sugarTowardLimit, withAddedSugarEstimates } from './addedSugar.ts'

function dish(name: string, category: string, sugarGrams: number): MenuItem {
  return {
    id: 1,
    name,
    category,
    servingSize: '1/2 Cup',
    traits: [],
    nutrition: {
      calories: 100,
      proteinGrams: 1,
      fiberGrams: 2,
      sugarGrams,
      sodiumMilligrams: 10,
      totalFatGrams: 0,
      saturatedFatGrams: 0,
      carbGrams: 25,
    },
  }
}

describe('which sugar counts against the added-sugar limit', () => {
  it('counts fruit, vegetables, and plain yogurt and milk as natural', () => {
    expect(sugarIsNatural(dish('Fresh Pineapple', 'Fruits', 10))).toBe(true)
    expect(sugarIsNatural(dish('Roasted Sweet Potatoes', 'Vegetables', 6))).toBe(true)
    expect(sugarIsNatural(dish('Plain Greek Yogurt', 'Desserts', 4))).toBe(true)
    expect(sugarIsNatural(dish('2% Milk', 'Beverages', 12))).toBe(true)
  })

  it('counts sweetened and baked dishes as added, even among vegetables', () => {
    expect(sugarIsNatural(dish('Maple Glazed Carrots', 'Vegetables', 12))).toBe(false)
    expect(sugarIsNatural(dish('Blueberry Muffins', 'Breads', 20))).toBe(false)
    expect(sugarIsNatural(dish('Chocolate Milk', 'Beverages', 24))).toBe(false)
    expect(sugarIsNatural(dish('Vanilla Yogurt', 'Desserts', 18))).toBe(false)
  })

  it('fills in 0 g added sugar for natural dishes only, as an estimate', () => {
    const menu: HallDayMenu = {
      hall: 'ISR',
      date: '2026-12-16',
      gatheredAt: '2026-12-16T06:00:00Z',
      meals: [
        {
          name: 'Lunch',
          stations: [
            {
              name: 'Fruit',
              items: [dish('Fresh Pineapple', 'Fruits', 10), dish('Brookies', 'Desserts', 28)],
            },
          ],
        },
      ],
      selfServeBars: [],
    }
    const [pineapple, brookies] = withAddedSugarEstimates(menu).meals[0].stations[0].items
    expect(sugarTowardLimit(pineapple.nutrition!)).toBe(0)
    expect(pineapple.nutrition!.sugarGrams).toBe(10)
    expect(pineapple.nutrition!.moreEstimated).toContain('addedSugarGrams')
    expect(sugarTowardLimit(brookies.nutrition!)).toBe(28)
  })
})
