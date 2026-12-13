// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import {
  addFood,
  EMPTY_FOOD_FORM,
  loadFoodLog,
  readFoodForm,
  recentFoods,
  saveFoodLog,
  type NewFood,
} from './foodLog.ts'

const bowl: NewFood = {
  date: '2026-10-29',
  name: 'Chipotle bowl',
  calories: 900,
  proteinGrams: 50,
  carbGrams: null,
  fatGrams: null,
}
const now = new Date('2026-10-29T18:00:00Z')

afterEach(() => localStorage.clear())

describe('food log', () => {
  it('survives a reload', () => {
    saveFoodLog(addFood([], bowl, now))
    expect(loadFoodLog().map((entry) => entry.name)).toEqual(['Chipotle bowl'])
  })

  it('offers typed-in foods again once each, but not the quick sizes', () => {
    let entries = addFood([], bowl, now)
    entries = addFood(entries, { ...bowl, name: 'Medium snack', calories: 300 }, now)
    entries = addFood(entries, bowl, new Date('2026-10-30T18:00:00Z'))
    expect(recentFoods(entries).map((food) => food.name)).toEqual(['Chipotle bowl'])
  })
})

describe('readFoodForm', () => {
  it('needs only a name and calories', () => {
    const result = readFoodForm({ ...EMPTY_FOOD_FORM, name: 'Bagel', calories: '280' }, bowl.date)
    expect(result).toEqual({
      food: {
        date: bowl.date,
        name: 'Bagel',
        calories: 280,
        proteinGrams: null,
        carbGrams: null,
        fatGrams: null,
        fiberGrams: null,
        sugarGrams: null,
        saturatedFatGrams: null,
        sodiumMilligrams: null,
      },
    })
  })

  it('keeps sodium in milligrams and rejects an impossible amount', () => {
    const values = { ...EMPTY_FOOD_FORM, name: 'Fries', calories: '400', sodiumMilligrams: '350' }
    const result = readFoodForm(values, bowl.date)
    expect('food' in result && result.food.sodiumMilligrams).toBe(350)
    expect(readFoodForm({ ...values, sodiumMilligrams: '90000' }, bowl.date)).toHaveProperty(
      'error',
    )
  })

  it('rejects missing calories', () => {
    expect(readFoodForm({ ...EMPTY_FOOD_FORM, name: 'Bagel' }, bowl.date)).toHaveProperty('error')
  })
})
