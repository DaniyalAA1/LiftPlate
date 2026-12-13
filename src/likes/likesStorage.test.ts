// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import {
  loadLikes,
  logMeal,
  markLongLine,
  mealsToRate,
  NO_LIKES,
  rateMeal,
  saveLikes,
  skipMeal,
  waitingMealFor,
} from './likesStorage.ts'

const lunch = {
  date: '2026-10-19',
  mealName: 'Lunch',
  dishes: [
    { name: 'Beef Bulgogi', stationName: 'Fusion 48' },
    { name: 'Pita Bread', stationName: 'Grains & Greens' },
  ],
}
const atNoon = new Date('2026-10-19T17:00:00Z')
const later = new Date('2026-10-19T19:00:00Z')

/** The app opened, and last checked, at this time. */
function openedAt(time: Date) {
  return { openedAt: time, checkedAt: time, rateNowIds: new Set<string>() }
}

afterEach(() => localStorage.clear())

describe('logging and rating a meal', () => {
  it('asks about a logged meal once the app is opened again', () => {
    const likes = logMeal(NO_LIKES, lunch, atNoon)
    expect(mealsToRate(likes, openedAt(atNoon))).toEqual([])
    expect(mealsToRate(likes, openedAt(later))).toHaveLength(1)
  })

  it('asks when the app comes back on screen 20 minutes after logging, without reopening', () => {
    const likes = logMeal(NO_LIKES, lunch, atNoon)
    const tenMinutes = new Date(atNoon.getTime() + 10 * 60_000)
    const twentyMinutes = new Date(atNoon.getTime() + 20 * 60_000)
    const opened = new Date(atNoon.getTime() - 60_000)
    const moment = (checkedAt: Date) => ({
      openedAt: opened,
      checkedAt,
      rateNowIds: new Set<string>(),
    })
    expect(mealsToRate(likes, moment(tenMinutes))).toEqual([])
    expect(mealsToRate(likes, moment(twentyMinutes))).toHaveLength(1)
  })

  it('asks right away when the student taps "Rate it now"', () => {
    const likes = logMeal(NO_LIKES, lunch, atNoon)
    const opened = new Date(atNoon.getTime() - 60_000)
    const moment = { openedAt: opened, checkedAt: atNoon, rateNowIds: new Set([likes.meals[0].id]) }
    expect(mealsToRate(likes, moment)).toHaveLength(1)
  })

  it('saves ratings for the dishes eaten and skips the ones that were not', () => {
    const logged = logMeal(NO_LIKES, lunch, atNoon)
    const meal = waitingMealFor(logged, '2026-10-19', 'Lunch')!
    const rated = rateMeal(logged, meal.id, { 'Beef Bulgogi': 9, 'Pita Bread': null })

    expect(rated.ratings).toEqual([{ dishName: 'Beef Bulgogi', rating: 9, date: '2026-10-19' }])
    expect(mealsToRate(rated, openedAt(later))).toEqual([])
  })

  it('stops asking about a meal the student chose to skip', () => {
    const logged = logMeal(NO_LIKES, lunch, atNoon)
    const skipped = skipMeal(logged, logged.meals[0].id)
    expect(mealsToRate(skipped, openedAt(later))).toEqual([])
    expect(skipped.ratings).toEqual([])
  })

  it('replaces an earlier choice when the same meal is logged again', () => {
    const first = logMeal(NO_LIKES, lunch, atNoon)
    const second = logMeal(first, { ...lunch, dishes: [lunch.dishes[0]] }, later)
    expect(second.meals).toHaveLength(1)
    expect(second.meals[0].dishes).toHaveLength(1)
  })
})

describe('long lines', () => {
  it('marks and unmarks a long line, and keeps it when the meal is edited', () => {
    const logged = logMeal(NO_LIKES, lunch, atNoon)
    const id = logged.meals[0].id
    const marked = markLongLine(logged, id, 'Fusion 48', true)
    expect(marked.meals[0].longLines).toEqual(['Fusion 48'])
    expect(markLongLine(marked, id, 'Fusion 48', false).meals[0].longLines).toEqual([])

    // Editing keeps the mark for a station still on the plate, and drops it otherwise.
    const edited = logMeal(marked, { ...lunch, dishes: [lunch.dishes[0]] }, later)
    expect(edited.meals).toHaveLength(1)
    expect(edited.meals[0].longLines).toEqual(['Fusion 48'])
    const moved = logMeal(marked, { ...lunch, dishes: [lunch.dishes[1]] }, later)
    expect(moved.meals[0].longLines).toBeUndefined()
  })
})

describe('storage', () => {
  it('keeps meals and ratings after the app is closed and reopened', () => {
    const logged = logMeal(NO_LIKES, lunch, atNoon)
    const rated = rateMeal(logged, logged.meals[0].id, { 'Beef Bulgogi': 9, 'Pita Bread': 7 })
    saveLikes(rated)
    expect(loadLikes()).toEqual(rated)
  })

  it('drops damaged entries instead of failing', () => {
    localStorage.setItem(
      'likes-v1',
      JSON.stringify({
        meals: [{ id: 3 }],
        ratings: [{ dishName: 'Beef', rating: 42, date: 'x' }],
      }),
    )
    expect(loadLikes()).toEqual(NO_LIKES)
  })
})
