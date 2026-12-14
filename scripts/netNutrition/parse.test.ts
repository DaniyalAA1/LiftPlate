import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  parseLongDate,
  parseMenuItems,
  parseMenuList,
  parseNutritionLabel,
  parseStations,
} from './parse.js'

// The fixtures are real responses saved from the NetNutrition site on 2026-10-06.
function fixture(name: string): string {
  return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')
}

describe('parseStations', () => {
  it('finds the stations inside ISR and none from other halls', () => {
    const stations = parseStations(
      fixture('homeSidebar.html'),
      'Illinois Street Dining Center (ISR)',
    )
    const names = stations.map((station) => station.name)
    expect(names).toContain('Grillworks')
    expect(names).toContain('Fusion 48')
    expect(names).not.toContain('Penne Lane')
    expect(stations.find((station) => station.name === 'Grillworks')?.unitId).toBe(15)
  })

  it('returns nothing for a hall that is not listed', () => {
    expect(parseStations(fixture('homeSidebar.html'), 'No Such Hall')).toEqual([])
  })
})

describe('parseLongDate', () => {
  it('converts the site date format to YYYY-MM-DD', () => {
    expect(parseLongDate('Tuesday, October 6, 2026')).toBe('2026-10-06')
  })

  it('rejects text that is not a date', () => {
    expect(parseLongDate('Menu List For Grillworks')).toBeNull()
  })
})

describe('parseMenuList', () => {
  it('finds the lunch menu for a given day', () => {
    const menus = parseMenuList(fixture('grillworksMenuList.html'))
    const lunch = menus.find((menu) => menu.date === '2026-10-06' && menu.meal === 'Lunch')
    expect(lunch?.menuId).toBe(1448119)
  })
})

describe('parseMenuItems', () => {
  const items = parseMenuItems(fixture('grillworksLunchItems.html'))

  it('lists every item on the menu', () => {
    expect(items).toHaveLength(13)
    expect(items.map((item) => item.name)).toContain('Halal Beef Burger')
  })

  it('reads an item with its category, serving size, and traits', () => {
    expect(items[0]).toEqual({
      id: 122639782,
      name: 'Cornbread',
      category: 'Breads',
      servingSize: '1/96 Slice',
      traits: ['Corn', 'Eggs', 'Gluten', 'Milk', 'Soy', 'Wheat', 'Vegetarian'],
    })
  })
})

describe('parseNutritionLabel', () => {
  it('reads the amounts off a real label', () => {
    expect(parseNutritionLabel(fixture('cornbreadLabel.html'))).toEqual({
      calories: 60,
      // The label says "< 1g".
      proteinGrams: 0.5,
      fiberGrams: 0,
      sugarGrams: 3,
      sodiumMilligrams: 125,
      totalFatGrams: 1,
      saturatedFatGrams: 0.5,
      carbGrams: 11,
      servingGrams: 31,
      // Calcium and iron are printed as 2% each. Potassium is "NA", so it is left out.
      more: {
        transFatGrams: 0,
        cholesterolMilligrams: 0,
        calciumMilligrams: 20,
        ironMilligrams: 0.36,
      },
    })
  })

  it('returns null when the response is not a label', () => {
    expect(parseNutritionLabel('<p>Session expired</p>')).toBeNull()
  })
})
