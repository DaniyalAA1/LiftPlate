// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { addFood, type NewFood } from './foodLog.ts'
import {
  loadSavedFoods,
  matchSavedFoods,
  MAX_SAVED_FOODS,
  mergeSavedFoods,
  readSavedFoods,
  saveFood,
  savedFoodEntry,
  savedFoodsByUse,
  saveSavedFoods,
  unsaveFood,
} from './savedFoods.ts'
import { snackToClose } from './snacks.ts'

// Made-up numbers for a shake like the one Daniyal has often.
const shake: NewFood = {
  date: '2026-12-17',
  name: 'Protein shake',
  calories: 170,
  proteinGrams: 26,
  carbGrams: 8,
  fatGrams: 4.5,
  fiberGrams: 1,
  sugarGrams: 6,
  saturatedFatGrams: 2.5,
  sodiumMilligrams: 250,
  more: { calciumMilligrams: 700 },
}
const apple: NewFood = { ...shake, name: 'Apple', calories: 95, proteinGrams: 0.5 }
const now = new Date('2026-12-17T15:00:00Z')

afterEach(() => localStorage.clear())

describe('My snacks', () => {
  it('keeps every number, and logs it again on any day', () => {
    const [saved] = saveFood([], shake, now)
    expect(saved).toMatchObject({ name: 'Protein shake', calories: 170, proteinGrams: 26 })
    expect(saved.more?.calciumMilligrams).toBe(700)
    expect(savedFoodEntry(saved, '2026-12-20')).toEqual({ ...shake, date: '2026-12-20' })
  })

  it('survives a reload, and drops damaged entries', () => {
    saveSavedFoods(saveFood([], shake, now))
    expect(loadSavedFoods().map((food) => food.name)).toEqual(['Protein shake'])
    localStorage.setItem('saved-foods-v1', JSON.stringify([{ name: '', calories: -5 }, 7]))
    expect(loadSavedFoods()).toEqual([])
    localStorage.setItem('saved-foods-v1', '{not json')
    expect(loadSavedFoods()).toEqual([])
  })

  it('saving the same name again replaces it, so numbers can be corrected', () => {
    let foods = saveFood([], shake, now)
    foods = saveFood(foods, { ...shake, name: ' protein SHAKE ', calories: 160 }, now)
    expect(foods).toHaveLength(1)
    expect(foods[0]).toMatchObject({ name: 'protein SHAKE', calories: 160 })
  })

  it('gives two foods saved in the same millisecond different ids', () => {
    const foods = saveFood(saveFood([], shake, now), apple, now)
    expect(new Set(foods.map((food) => food.id)).size).toBe(2)
    expect(unsaveFood(foods, foods[0].id).map((food) => food.name)).toEqual(['Apple'])
  })

  it(`keeps at most ${MAX_SAVED_FOODS}, dropping the oldest`, () => {
    let foods = saveFood([], shake, now)
    for (let count = 0; count < MAX_SAVED_FOODS; count++)
      foods = saveFood(foods, { ...apple, name: `Snack ${count}` }, now)
    expect(foods).toHaveLength(MAX_SAVED_FOODS)
    expect(foods.some((food) => food.name === 'Protein shake')).toBe(false)
  })

  it('matches every typed word, from two letters', () => {
    const foods = saveFood(saveFood([], shake, now), apple, now)
    expect(matchSavedFoods(foods, 'p')).toEqual([])
    expect(matchSavedFoods(foods, 'shake prot').map((food) => food.name)).toEqual(['Protein shake'])
    expect(matchSavedFoods(foods, 'banana')).toEqual([])
  })

  it('offers the ones logged most this month first', () => {
    const foods = saveFood(saveFood([], shake, now), apple, now)
    let log = addFood([], shake, now)
    log = addFood(log, shake, now)
    expect(savedFoodsByUse(foods, log, '2026-12-17').map((food) => food.name)).toEqual([
      'Protein shake',
      'Apple',
    ])
    // With nothing logged, the newest saved comes first.
    expect(savedFoodsByUse(foods, [], '2026-12-17')[0].name).toBe('Apple')
  })

  it('merges a device into an account without doubling a name', () => {
    const device = saveFood(saveFood([], shake, now), apple, now)
    const account = saveFood([], { ...shake, calories: 160 }, now)
    const merged = mergeSavedFoods(device, account)
    expect(merged.map((food) => [food.name, food.calories])).toEqual([
      ['Protein shake', 160],
      ['Apple', 95],
    ])
    expect(readSavedFoods(merged)).toHaveLength(2)
  })
})

describe('a suggested snack comes from My snacks first', () => {
  const profile = {
    conditions: [],
    snacking: {
      frequency: 'once' as const,
      usual: ['greekYogurt' as const],
      feeling: 'works' as const,
    },
  }

  it('names the saved shake when it closes the protein gap', () => {
    const saved = saveFood([], shake, now)
    const snack = snackToClose(profile, { proteinGrams: 20, calories: 0 }, 2690, saved)!
    expect(snack.kind).toBe('saved')
    expect(snack.text).toBe(
      'Meals alone leave protein 20 g short. Your Protein shake (26 g protein, 170 cal) closes it.',
    )
  })

  it('skips a saved snack without much protein when protein is short', () => {
    const saved = saveFood([], apple, now)
    const snack = snackToClose(profile, { proteinGrams: 12, calories: 0 }, 2690, saved)!
    expect(snack.kind).toBe('greekYogurt')
  })

  it('still never suggests eating more to a student with disordered eating', () => {
    const saved = saveFood([], shake, now)
    const careful = { ...profile, conditions: ['disorderedEating' as const] }
    expect(snackToClose(careful, { proteinGrams: 40, calories: 900 }, 2690, saved)).toBeNull()
  })
})
