// My snacks: foods the student has often, saved once with their real numbers (a Fairlife
// shake, a Greek yogurt cup), so each later time is one tap. Kept in this browser like the
// food log; a signed-in student's copy also syncs to their account. (Daniyal, 2026-12-17:
// "I often have the same snacks".)

import { readFoodLog, type FoodEntry, type NewFood } from './foodLog.ts'
import { uniqueId } from './uniqueId.ts'

/** A saved food: everything a log entry has but the day it was eaten. */
export type SavedFood = Omit<FoodEntry, 'date' | 'loggedAt' | 'usualSnack'> & {
  /** When it was saved, as an ISO timestamp. */
  savedAt: string
}

export const SAVED_FOODS_STORAGE_KEY = 'saved-foods-v1'
// More than this would crowd the Today tab; the oldest goes first.
export const MAX_SAVED_FOODS = 30
// A snack this many grams of protein or more counts as a protein snack.
export const PROTEIN_SNACK_GRAMS = 10

const sameName = (first: string, second: string) =>
  first.trim().toLowerCase() === second.trim().toLowerCase()

/** Keeps the saved foods that make sense, checked the same way as the food log. */
export function readSavedFoods(stored: unknown): SavedFood[] {
  if (!Array.isArray(stored)) return []
  const valid = stored.filter((item) => {
    const food = item as SavedFood
    if (typeof food?.savedAt !== 'string') return false
    // A saved food is valid when it would be a valid log entry.
    return readFoodLog([{ ...food, date: '2000-01-01', loggedAt: food.savedAt }]).length === 1
  }) as SavedFood[]
  // Once each by name, the newest copy kept.
  return valid.filter(
    (food, index) => !valid.slice(index + 1).some((later) => sameName(later.name, food.name)),
  )
}

export function loadSavedFoods(): SavedFood[] {
  try {
    const saved = localStorage.getItem(SAVED_FOODS_STORAGE_KEY)
    return saved === null ? [] : readSavedFoods(JSON.parse(saved))
  } catch {
    return []
  }
}

/** Saves the list. Returns false if the browser refused, such as in private mode. */
export function saveSavedFoods(foods: SavedFood[]): boolean {
  try {
    localStorage.setItem(SAVED_FOODS_STORAGE_KEY, JSON.stringify(foods))
    return true
  } catch {
    return false
  }
}

/**
 * Adds a food to My snacks. Saving one with a name already there replaces it, so its
 * numbers can be corrected by saving again. The newest is last.
 */
export function saveFood(foods: SavedFood[], food: NewFood | FoodEntry, now: Date): SavedFood[] {
  const {
    date: _date,
    loggedAt: _loggedAt,
    usualSnack: _usualSnack,
    id: _id,
    ...numbers
  } = food as FoodEntry
  const kept = foods.filter((saved) => !sameName(saved.name, food.name))
  const saved: SavedFood = {
    ...numbers,
    name: food.name.trim(),
    id: uniqueId(`saved-${now.getTime()}`, kept),
    savedAt: now.toISOString(),
  }
  return [...kept, saved].slice(-MAX_SAVED_FOODS)
}

export function unsaveFood(foods: SavedFood[], id: string): SavedFood[] {
  return foods.filter((food) => food.id !== id)
}

export function isSaved(foods: SavedFood[], name: string): boolean {
  return foods.some((food) => sameName(food.name, name))
}

/** A saved food, ready to log on a day. */
export function savedFoodEntry(food: SavedFood, date: string): NewFood {
  const { id: _id, savedAt: _savedAt, ...numbers } = food
  return { ...numbers, date }
}

/**
 * Saved foods whose name contains every word typed, so they show first in the food search.
 * Empty until two letters are typed.
 */
export function matchSavedFoods(foods: SavedFood[], typed: string): SavedFood[] {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean)
  if (typed.trim().length < 2) return []
  return foods.filter((food) => words.every((word) => food.name.toLowerCase().includes(word)))
}

/**
 * The saved foods in the order to offer them: the ones logged most in the last 30 days
 * first, then the newest saved.
 */
export function savedFoodsByUse(foods: SavedFood[], log: FoodEntry[], today: string): SavedFood[] {
  const monthAgo = new Date(`${today}T12:00:00Z`)
  monthAgo.setUTCDate(monthAgo.getUTCDate() - 30)
  const since = monthAgo.toISOString().slice(0, 10)
  const uses = (food: SavedFood) =>
    log.filter((entry) => entry.date >= since && sameName(entry.name, food.name)).length
  return foods
    .map((food, index) => ({ food, index, uses: uses(food) }))
    .sort((first, second) => second.uses - first.uses || second.index - first.index)
    .map(({ food }) => food)
}

/** Merges this device's saved foods into an account's, by name; the account's win ties. */
export function mergeSavedFoods(device: SavedFood[], account: SavedFood[]): SavedFood[] {
  const added = device.filter((food) => !isSaved(account, food.name))
  return [...account, ...added].slice(-MAX_SAVED_FOODS)
}

/** "170 cal · 26 g protein", or calories alone when protein is unknown. */
export function savedFoodDetail(food: Pick<SavedFood, 'calories' | 'proteinGrams'>): string {
  const round = (amount: number) => Math.round(amount).toLocaleString('en-US')
  const protein = food.proteinGrams === null ? '' : ` · ${round(food.proteinGrams)} g protein`
  return `${round(food.calories)} cal${protein}`
}
