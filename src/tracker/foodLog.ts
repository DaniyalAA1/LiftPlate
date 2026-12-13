// Keeps the food the student ate outside the suggested plate (snacks, treats, a meal out)
// in this browser's storage, like the profile and ratings. A signed-in student's copy also
// syncs to their account (see src/account/).

import { isSensibleAmount, MAX_SODIUM_MILLIGRAMS, type NutrientKey } from './nutrients.ts'
import { uniqueId } from './uniqueId.ts'

export type FoodEntry = {
  id: string
  /** The day it was eaten, as YYYY-MM-DD. */
  date: string
  name: string
  calories: number
  /** Optional, for a student who knows them. */
  proteinGrams: number | null
  carbGrams: number | null
  fatGrams: number | null
  /** The rest of the label, when known: from a scan or an estimate. Missing means unknown. */
  fiberGrams?: number | null
  sugarGrams?: number | null
  saturatedFatGrams?: number | null
  sodiumMilligrams?: number | null
  /** Worked out by the AI from the student's description, not read from a label. */
  estimated?: boolean
  /** One of the student's usual snacks, already planned for, so it does not shrink meals. */
  usualSnack?: boolean
  /** When it was added, as an ISO timestamp. */
  loggedAt: string
}

export type NewFood = Omit<FoodEntry, 'id' | 'loggedAt'>

/** One-tap estimates, so logging a snack does not mean looking up its label. */
export const QUICK_SIZES: { name: string; calories: number; example: string }[] = [
  { name: 'Small snack', calories: 150, example: 'a piece of fruit, a granola bar' },
  { name: 'Medium snack', calories: 300, example: 'chips and a drink, a bagel' },
  { name: 'Large snack', calories: 500, example: 'a sandwich, a big smoothie' },
  { name: 'Meal out', calories: 800, example: 'a burrito, a burger and fries' },
]

export const FOOD_LOG_STORAGE_KEY = 'food-log-v1'
export const MAX_FOOD_NAME_LENGTH = 60
export const MAX_FOOD_CALORIES = 3000
export const MAX_FOOD_GRAMS = 300
const RECENT_FOODS_SHOWN = 6

function isGramsOrNull(value: unknown): boolean {
  return value === null || (typeof value === 'number' && value >= 0 && value <= MAX_FOOD_GRAMS)
}

const OPTIONAL_NUTRIENTS: NutrientKey[] = [
  'fiberGrams',
  'sugarGrams',
  'saturatedFatGrams',
  'sodiumMilligrams',
]

function isMissingOrSensible(key: NutrientKey, value: unknown): boolean {
  return value === undefined || value === null || isSensibleAmount(key, value)
}

function isValidEntry(value: unknown): value is FoodEntry {
  const entry = value as FoodEntry
  return (
    typeof entry?.id === 'string' &&
    typeof entry.date === 'string' &&
    typeof entry.name === 'string' &&
    entry.name.trim() !== '' &&
    typeof entry.calories === 'number' &&
    entry.calories > 0 &&
    entry.calories <= MAX_FOOD_CALORIES &&
    isGramsOrNull(entry.proteinGrams) &&
    isGramsOrNull(entry.carbGrams) &&
    isGramsOrNull(entry.fatGrams) &&
    OPTIONAL_NUTRIENTS.every((key) => isMissingOrSensible(key, entry[key])) &&
    typeof entry.loggedAt === 'string'
  )
}

/** Keeps the food entries that make sense, from storage or an account. */
export function readFoodLog(stored: unknown): FoodEntry[] {
  return Array.isArray(stored) ? stored.filter(isValidEntry) : []
}

/** Loads the saved food log, dropping anything damaged. */
export function loadFoodLog(): FoodEntry[] {
  try {
    const saved = localStorage.getItem(FOOD_LOG_STORAGE_KEY)
    return saved === null ? [] : readFoodLog(JSON.parse(saved))
  } catch {
    return []
  }
}

/** Saves the food log. Returns false if the browser refused, such as in private mode. */
export function saveFoodLog(entries: FoodEntry[]): boolean {
  try {
    localStorage.setItem(FOOD_LOG_STORAGE_KEY, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}

export function addFood(entries: FoodEntry[], food: NewFood, now: Date): FoodEntry[] {
  const entry: FoodEntry = {
    ...food,
    name: food.name.trim(),
    id: uniqueId(`${food.date}-${now.getTime()}`, entries),
    loggedAt: now.toISOString(),
  }
  return [...entries, entry]
}

export function removeFood(entries: FoodEntry[], id: string): FoodEntry[] {
  return entries.filter((entry) => entry.id !== id)
}

export function foodsOn(entries: FoodEntry[], date: string): FoodEntry[] {
  return entries.filter((entry) => entry.date === date)
}

/**
 * Foods the student typed in before, newest first and each once, so a regular snack
 * can be logged again with one tap. The quick sizes and usual snacks have their own buttons.
 */
export function recentFoods(entries: FoodEntry[]): NewFood[] {
  const quickNames = new Set(QUICK_SIZES.map((size) => size.name))
  const seen = new Set<string>()
  const recent: NewFood[] = []
  for (const entry of [...entries].reverse()) {
    const key = entry.name.toLowerCase()
    if (quickNames.has(entry.name) || entry.usualSnack === true || seen.has(key)) continue
    seen.add(key)
    const { id: _id, loggedAt: _loggedAt, ...food } = entry
    recent.push(food)
    if (recent.length === RECENT_FOODS_SHOWN) break
  }
  return recent
}

export type FoodFormValues = {
  name: string
  calories: string
  proteinGrams: string
  carbGrams: string
  fatGrams: string
  fiberGrams: string
  sugarGrams: string
  saturatedFatGrams: string
  sodiumMilligrams: string
}

export const EMPTY_FOOD_FORM: FoodFormValues = {
  name: '',
  calories: '',
  proteinGrams: '',
  carbGrams: '',
  fatGrams: '',
  fiberGrams: '',
  sugarGrams: '',
  saturatedFatGrams: '',
  sodiumMilligrams: '',
}

/** A food's numbers as the form shows them, so a found or estimated food can be edited. */
export function foodFormValues(food: Omit<NewFood, 'date'>): FoodFormValues {
  const text = (amount: number | null | undefined) =>
    amount === null || amount === undefined ? '' : String(amount)
  return {
    name: food.name,
    calories: String(food.calories),
    proteinGrams: text(food.proteinGrams),
    carbGrams: text(food.carbGrams),
    fatGrams: text(food.fatGrams),
    fiberGrams: text(food.fiberGrams),
    sugarGrams: text(food.sugarGrams),
    saturatedFatGrams: text(food.saturatedFatGrams),
    sodiumMilligrams: text(food.sodiumMilligrams),
  }
}

/** An amount from a form field: blank means unknown; anything else must be sensible. */
function readGrams(text: string, max = MAX_FOOD_GRAMS): number | null | 'invalid' {
  if (text.trim() === '') return null
  const grams = Number(text)
  return Number.isFinite(grams) && grams >= 0 && grams <= max ? grams : 'invalid'
}

/** Checks a typed-in food. Only the name and calories are required. */
export function readFoodForm(
  values: FoodFormValues,
  date: string,
): { food: NewFood } | { error: string } {
  const name = values.name.trim()
  if (name === '') return { error: 'Give the food a name, like “Chipotle bowl”.' }
  if (name.length > MAX_FOOD_NAME_LENGTH)
    return { error: `Keep the name under ${MAX_FOOD_NAME_LENGTH} characters.` }
  const calories = Number(values.calories)
  if (values.calories.trim() === '' || !Number.isFinite(calories) || calories <= 0)
    return { error: 'Enter the calories, or your best guess.' }
  if (calories > MAX_FOOD_CALORIES)
    return { error: `Calories must be ${MAX_FOOD_CALORIES.toLocaleString('en-US')} or fewer.` }
  const proteinGrams = readGrams(values.proteinGrams)
  const carbGrams = readGrams(values.carbGrams)
  const fatGrams = readGrams(values.fatGrams)
  const fiberGrams = readGrams(values.fiberGrams)
  const sugarGrams = readGrams(values.sugarGrams)
  const saturatedFatGrams = readGrams(values.saturatedFatGrams)
  if (
    [proteinGrams, carbGrams, fatGrams, fiberGrams, sugarGrams, saturatedFatGrams].includes(
      'invalid',
    )
  )
    return { error: `Each amount in grams must be from 0 to ${MAX_FOOD_GRAMS}, or blank.` }
  const sodiumMilligrams = readGrams(values.sodiumMilligrams, MAX_SODIUM_MILLIGRAMS)
  if (sodiumMilligrams === 'invalid')
    return {
      error: `Sodium must be from 0 to ${MAX_SODIUM_MILLIGRAMS.toLocaleString('en-US')} mg, or blank.`,
    }
  const grams = (amount: number | null | 'invalid') => (amount === 'invalid' ? null : amount)
  return {
    food: {
      date,
      name,
      calories: Math.round(calories),
      proteinGrams: grams(proteinGrams),
      carbGrams: grams(carbGrams),
      fatGrams: grams(fatGrams),
      fiberGrams: grams(fiberGrams),
      sugarGrams: grams(sugarGrams),
      saturatedFatGrams: grams(saturatedFatGrams),
      sodiumMilligrams: sodiumMilligrams === null ? null : Math.round(sodiumMilligrams),
    },
  }
}

/** Every number of a food multiplied by how many servings were eaten. */
export function timesServings(food: NewFood, servings: number): NewFood {
  if (servings === 1) return food
  const scale = (amount: number | null | undefined) =>
    amount === null || amount === undefined ? amount : Math.round(amount * servings * 10) / 10
  return {
    ...food,
    name: `${food.name} ×${servings}`,
    calories: Math.round(food.calories * servings),
    proteinGrams: scale(food.proteinGrams) ?? null,
    carbGrams: scale(food.carbGrams) ?? null,
    fatGrams: scale(food.fatGrams) ?? null,
    fiberGrams: scale(food.fiberGrams),
    sugarGrams: scale(food.sugarGrams),
    saturatedFatGrams: scale(food.saturatedFatGrams),
    sodiumMilligrams:
      food.sodiumMilligrams === null || food.sodiumMilligrams === undefined
        ? food.sodiumMilligrams
        : Math.round(food.sodiumMilligrams * servings),
  }
}
