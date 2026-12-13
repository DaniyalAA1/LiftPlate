import { describe, expect, it } from 'vitest'
import type { MealHours } from '../menuTypes.ts'
import { dayKind, formatClock, hoursForMeal, mealByHours, mealTiming } from './mealTiming.ts'

// ISR on Saturday, 2026-12-05, as the university's hours page lists it.
const weekendHours: MealHours[] = [
  { meal: 'Continental Breakfast', start: '09:00', end: '10:00' },
  { meal: 'Lunch', start: '10:00', end: '14:00' },
  { meal: 'Dinner', start: '16:30', end: '20:00' },
]
const at = (hours: number, minutes = 0) => hours * 60 + minutes

describe('meal timing', () => {
  it('tells weekends from weekdays', () => {
    expect(dayKind('2026-12-05')).toBe('weekend')
    expect(dayKind('2026-12-06')).toBe('weekend')
    expect(dayKind('2026-12-07')).toBe('weekday')
  })

  it('finds a meal the hours page names differently', () => {
    expect(hoursForMeal(weekendHours, 'Breakfast')?.meal).toBe('Continental Breakfast')
    expect(hoursForMeal(weekendHours, 'Light Lunch')).toBeNull()
    expect(hoursForMeal(undefined, 'Lunch')).toBeNull()
  })

  it('at 1:40 on a Saturday, gives ISR lunch 20 minutes and the 2:20 clear-out', () => {
    expect(mealTiming(weekendHours, 'ISR', 'Lunch', at(13, 40))).toEqual({
      status: 'open',
      endsAt: at(14),
      minutesLeft: 20,
      clearOutAt: at(14, 20),
    })
    expect(formatClock(at(14, 20))).toBe('2:20 PM')
  })

  it('knows no clear-out time for halls Daniyal has not described', () => {
    const timing = mealTiming(weekendHours, 'PAR', 'Lunch', at(13, 40))
    expect(timing).toMatchObject({ status: 'open', clearOutAt: null })
  })

  it('says when a meal has not started or has ended', () => {
    expect(mealTiming(weekendHours, 'ISR', 'Dinner', at(15))).toEqual({
      status: 'before',
      opensAt: at(16, 30),
      endsAt: at(20),
      minutesUntilOpen: 90,
    })
    expect(mealTiming(weekendHours, 'ISR', 'Lunch', at(14))).toEqual({
      status: 'ended',
      endsAt: at(14),
    })
    expect(mealTiming(undefined, 'ISR', 'Lunch', at(12))).toEqual({ status: 'unknown' })
  })

  it('opens on the meal being served, else the next, else the last', () => {
    const names = ['Breakfast', 'Lunch', 'Dinner']
    expect(mealByHours(weekendHours, names, at(12))).toBe('Lunch')
    expect(mealByHours(weekendHours, names, at(15))).toBe('Dinner')
    expect(mealByHours(weekendHours, names, at(8))).toBe('Breakfast')
    expect(mealByHours(weekendHours, names, at(21))).toBe('Dinner')
    expect(mealByHours(undefined, names, at(12))).toBeNull()
  })
})
