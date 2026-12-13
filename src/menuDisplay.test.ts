import { describe, expect, it } from 'vitest'
import {
  campusClock,
  formatAmount,
  formatGatheredAt,
  formatMenuDate,
  pickDefaultMealName,
} from './menuDisplay.ts'
import type { Meal } from './menuTypes.ts'

function meals(...names: string[]): Meal[] {
  return names.map((name) => ({ name, stations: [] }))
}

describe('pickDefaultMealName', () => {
  const fullDay = meals('Breakfast', 'Lunch', 'Dinner')

  it('shows lunch around midday', () => {
    expect(pickDefaultMealName(fullDay, 12)).toBe('Lunch')
  })

  it('shows dinner in the evening', () => {
    expect(pickDefaultMealName(fullDay, 18)).toBe('Dinner')
  })

  it('shows breakfast early in the morning', () => {
    expect(pickDefaultMealName(fullDay, 7)).toBe('Breakfast')
  })

  it('falls back to the first meal when the expected one is not served', () => {
    expect(pickDefaultMealName(meals('Brunch', 'Dinner'), 12)).toBe('Brunch')
  })

  it('returns null when no meals are posted', () => {
    expect(pickDefaultMealName([], 12)).toBeNull()
  })
})

describe('formatAmount', () => {
  it('rounds to a whole number with the unit', () => {
    expect(formatAmount(21.6, 'g')).toBe('22g')
  })

  it('shows a dash when the label has no value', () => {
    expect(formatAmount(null, 'mg')).toBe('–')
  })

  it('shows trace amounts as less than one instead of rounding them', () => {
    expect(formatAmount(0.5, 'g')).toBe('<1g')
  })

  it('shows a real zero as zero', () => {
    expect(formatAmount(0, 'g')).toBe('0g')
  })
})

describe('formatMenuDate', () => {
  it('writes the date out with its weekday', () => {
    expect(formatMenuDate('2026-10-06')).toBe('Tuesday, October 6')
  })
})

describe('campusClock', () => {
  it('uses Central time, even when it is already the next day in UTC', () => {
    // 3:30 in the morning UTC on October 7 is 10:30 at night on October 6 on campus.
    expect(campusClock(new Date('2026-10-07T03:30:00Z'))).toEqual({
      date: '2026-10-06',
      hour: 22,
      minutes: 22 * 60 + 30,
    })
  })
})

describe('formatGatheredAt', () => {
  it('gives the time for a menu gathered on its own day, and the weekday for one gathered ahead', () => {
    expect(formatGatheredAt('2026-11-03T11:02:00.000Z', '2026-11-03')).toBe('Updated 5:02 AM')
    expect(formatGatheredAt('2026-11-01T12:05:00.000Z', '2026-11-03')).toBe(
      'Updated Sunday, 6:05 AM',
    )
  })
})
