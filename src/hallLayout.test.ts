import { describe, expect, it } from 'vitest'
import { arrangeStations } from './hallLayout.ts'
import type { HallDayMenu, MenuItem } from './menuTypes.ts'

function item(id: number, name: string): MenuItem {
  return { id, name, category: 'Vegetables', servingSize: 'Cup', traits: [], nutrition: null }
}

function menuAt(hall: string): HallDayMenu {
  return {
    hall,
    date: '2026-12-05',
    gatheredAt: '2026-12-05T10:00:00.000Z',
    meals: [
      { name: 'Breakfast', stations: [{ name: 'Grillworks', items: [item(1, 'Eggs')] }] },
      { name: 'Lunch', stations: [{ name: 'Grains & Greens', items: [item(2, 'Quinoa')] }] },
      { name: 'Dinner', stations: [{ name: 'Grains & Greens', items: [item(3, 'Hummus')] }] },
    ],
    selfServeBars: [
      { name: 'Salad Bar', items: [item(10, 'Lettuce'), item(11, 'Cucumbers')] },
      { name: 'Ice Cream', items: [item(12, 'Soft Serve')] },
    ],
  }
}

describe('arrangeStations', () => {
  it("shows ISR's salad bar inside Grains & Greens at every meal that has it", () => {
    const shown = arrangeStations(menuAt('ISR'))
    const names = (mealIndex: number) =>
      shown.meals[mealIndex].stations.flatMap((station) => station.items.map((dish) => dish.name))
    expect(names(1)).toEqual(['Quinoa', 'Lettuce', 'Cucumbers'])
    expect(names(2)).toEqual(['Hummus', 'Lettuce', 'Cucumbers'])
    expect(names(0)).toEqual(['Eggs'])
    expect(shown.selfServeBars.map((bar) => bar.name)).toEqual(['Ice Cream'])
  })

  it('leaves other halls as the university lists them', () => {
    const menu = menuAt('PAR')
    expect(arrangeStations(menu)).toBe(menu)
  })
})
