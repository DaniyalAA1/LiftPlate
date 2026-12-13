import { describe, expect, it } from 'vitest'
import type { LoggedMeal } from '../likes/likesStorage.ts'
import { lineEstimate } from './lineTimes.ts'

const SATURDAY = '2026-12-05'
const MONDAY = '2026-12-07'

function visit(date: string, longLines: string[] = [], index = 0): LoggedMeal {
  return {
    id: `${date}-Lunch-${index}`,
    date,
    mealName: 'Lunch',
    loggedAt: `${date}T18:${String(index).padStart(2, '0')}:00.000Z`,
    dishes: [{ name: 'Grilled Chicken', stationName: 'Grillworks' }],
    status: 'rated',
    longLines,
  }
}

describe('line estimates', () => {
  it("starts from Daniyal's weekend lunch numbers and guesses elsewhere", () => {
    expect(lineEstimate('Grillworks', 'Lunch', SATURDAY, [])).toEqual({
      minutes: 20,
      basis: 'Daniyal',
      visits: 0,
    })
    expect(lineEstimate('Fusion 48', 'Lunch', SATURDAY, []).minutes).toBe(12)
    expect(lineEstimate('Grillworks', 'Lunch', MONDAY, [])).toMatchObject({
      minutes: 10,
      basis: 'guess',
    })
    expect(lineEstimate('Saporito Pizza', 'Dinner', MONDAY, []).minutes).toBe(3)
    expect(lineEstimate('Some New Station', 'Dinner', MONDAY, []).minutes).toBe(5)
  })

  it('learns longer lines from "long line" taps, and shorter ones from visits without', () => {
    const long = [1, 2, 3].map((index) => visit(MONDAY, ['Grillworks'], index))
    const fine = [1, 2, 3].map((index) => visit(MONDAY, [], index))
    const longer = lineEstimate('Grillworks', 'Lunch', MONDAY, long)
    const shorter = lineEstimate('Grillworks', 'Lunch', MONDAY, fine)
    expect(longer).toMatchObject({ basis: 'learned', visits: 3 })
    expect(longer.minutes).toBeGreaterThan(10)
    expect(shorter.minutes).toBeLessThan(10)
  })

  it('keeps weekend and weekday lines apart', () => {
    const weekdayLong = [1, 2, 3].map((index) => visit(MONDAY, ['Grillworks'], index))
    expect(lineEstimate('Grillworks', 'Lunch', SATURDAY, weekdayLong)).toMatchObject({
      minutes: 20,
      basis: 'Daniyal',
    })
  })
})
