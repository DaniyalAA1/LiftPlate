// The nutrients the app keeps for everything eaten (besides calories), so the Today tab can
// show each meal's numbers and what is left of the day, and later meals can aim at it.

import type { LikesData, LoggedDish, LoggedMeal } from '../likes/likesStorage.ts'
import type { HallDayMenu, MenuItem } from '../menuTypes.ts'
import type { Targets } from '../profile/targets.ts'
import type { FoodEntry } from './foodLog.ts'

export const NUTRIENT_KEYS = [
  'proteinGrams',
  'carbGrams',
  'fatGrams',
  'fiberGrams',
  'sugarGrams',
  'saturatedFatGrams',
  'sodiumMilligrams',
] as const

export type NutrientKey = (typeof NUTRIENT_KEYS)[number]

/** A meal's nutrients, every one known. */
export type Nutrients = Record<NutrientKey, number>

export const NO_NUTRIENTS: Nutrients = {
  proteinGrams: 0,
  carbGrams: 0,
  fatGrams: 0,
  fiberGrams: 0,
  sugarGrams: 0,
  saturatedFatGrams: 0,
  sodiumMilligrams: 0,
}

// The most one meal or food can sensibly hold, so damaged numbers are dropped.
export const MAX_NUTRIENT_GRAMS = 300
export const MAX_SODIUM_MILLIGRAMS = 20000

export function nutrientLimit(key: NutrientKey): number {
  return key === 'sodiumMilligrams' ? MAX_SODIUM_MILLIGRAMS : MAX_NUTRIENT_GRAMS
}

export function isSensibleAmount(key: NutrientKey, value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= nutrientLimit(key)
}

/** Saved nutrients, or null when any is missing or damaged. */
export function readNutrients(value: unknown): Nutrients | null {
  if (typeof value !== 'object' || value === null) return null
  const saved = value as Record<string, unknown>
  return NUTRIENT_KEYS.every((key) => isSensibleAmount(key, saved[key]))
    ? (Object.fromEntries(NUTRIENT_KEYS.map((key) => [key, saved[key]])) as Nutrients)
    : null
}

export function addNutrients(first: Nutrients, second: Nutrients): Nutrients {
  return Object.fromEntries(
    NUTRIENT_KEYS.map((key) => [key, first[key] + second[key]]),
  ) as Nutrients
}

/** Rounded the way they are saved: grams to a tenth, sodium to a milligram. */
export function roundedNutrients(nutrients: Nutrients): Nutrients {
  return Object.fromEntries(
    NUTRIENT_KEYS.map((key) => [
      key,
      key === 'sodiumMilligrams'
        ? Math.round(nutrients[key])
        : Math.round(nutrients[key] * 10) / 10,
    ]),
  ) as Nutrients
}

/** A plate's totals (see totalsOf in plateBuilder.ts) as the nutrients a log saves. */
export function nutrientsOfTotals(totals: {
  proteinGrams: number
  carbGrams: number
  fatGrams: number
  fiberGrams: number
  sugarGrams: number
  saturatedFatGrams: number
  sodiumMilligrams: number
}): Nutrients {
  return roundedNutrients({
    proteinGrams: totals.proteinGrams,
    carbGrams: totals.carbGrams,
    fatGrams: totals.fatGrams,
    fiberGrams: totals.fiberGrams,
    sugarGrams: totals.sugarGrams,
    saturatedFatGrams: totals.saturatedFatGrams,
    sodiumMilligrams: totals.sodiumMilligrams,
  })
}

/** A food's amount of one nutrient, or null when the student did not give it. */
export function foodNutrient(food: FoodEntry, key: NutrientKey): number | null {
  return food[key] ?? null
}

/** A food's nutrients, counting unknown ones as 0, and whether any were unknown. */
export function foodNutrients(food: FoodEntry): { nutrients: Nutrients; complete: boolean } {
  let complete = true
  const nutrients = Object.fromEntries(
    NUTRIENT_KEYS.map((key) => {
      const amount = foodNutrient(food, key)
      if (amount === null) complete = false
      return [key, amount ?? 0]
    }),
  ) as Nutrients
  return { nutrients, complete }
}

/** Every station in a day's menu, meals and self-serve bars. */
function menuItems(menu: HallDayMenu): { item: MenuItem; stationName: string }[] {
  const stations = [...menu.meals.flatMap((meal) => meal.stations), ...menu.selfServeBars]
  return stations.flatMap((station) =>
    station.items.map((item) => ({ item, stationName: station.name })),
  )
}

/**
 * A logged plate's nutrients worked out from the day's menu, for plates logged before they
 * were saved. Null when any dish is not on the menu or has no nutrition label.
 */
export function nutrientsFromMenu(dishes: LoggedDish[], menu: HallDayMenu): Nutrients | null {
  if (dishes.length === 0) return null
  const items = menuItems(menu)
  let total = NO_NUTRIENTS
  for (const dish of dishes) {
    const sameName = items.filter((entry) => entry.item.name === dish.name)
    const found = sameName.find((entry) => entry.stationName === dish.stationName) ?? sameName[0]
    const nutrition = found?.item.nutrition
    if (!nutrition) return null
    const servings = dish.servings ?? 1
    const amount = (value: number | null) => (value ?? 0) * servings
    total = addNutrients(total, {
      proteinGrams: amount(nutrition.proteinGrams),
      carbGrams: amount(nutrition.carbGrams),
      fatGrams: amount(nutrition.totalFatGrams),
      fiberGrams: amount(nutrition.fiberGrams),
      sugarGrams: amount(nutrition.sugarGrams),
      saturatedFatGrams: amount(nutrition.saturatedFatGrams),
      sodiumMilligrams: amount(nutrition.sodiumMilligrams),
    })
  }
  return roundedNutrients(total)
}

/**
 * Fills in the nutrients of the menu day's logged plates that were saved without them.
 * Returns the same data when there is nothing to fill, so it can run on every menu load.
 */
export function fillMealNutrients(likes: LikesData, menu: HallDayMenu): LikesData {
  let changed = false
  const meals = likes.meals.map((meal): LoggedMeal => {
    if (meal.nutrients !== undefined || meal.date !== menu.date) return meal
    const nutrients = nutrientsFromMenu(meal.dishes, menu)
    if (nutrients === null) return meal
    changed = true
    return { ...meal, nutrients }
  })
  return changed ? { ...likes, meals } : likes
}

export type NutrientRow = {
  key: NutrientKey
  label: string
  unit: 'g' | 'mg'
  /** A goal to reach, or a limit to stay under. */
  kind: 'goal' | 'limit' | 'range'
  target: number
}

/** The day's target for each nutrient, as the Today tab lists them. */
export function nutrientRows(targets: Targets): NutrientRow[] {
  return [
    {
      key: 'proteinGrams',
      label: 'Protein',
      unit: 'g',
      kind: 'goal',
      target: targets.proteinGrams,
    },
    { key: 'carbGrams', label: 'Carbs', unit: 'g', kind: 'range', target: targets.carbGrams },
    { key: 'fatGrams', label: 'Fat', unit: 'g', kind: 'range', target: targets.fatGrams },
    { key: 'fiberGrams', label: 'Fiber', unit: 'g', kind: 'goal', target: targets.fiberGrams },
    {
      key: 'sugarGrams',
      label: 'Sugar',
      unit: 'g',
      kind: 'limit',
      target: targets.addedSugarLimitGrams,
    },
    {
      key: 'saturatedFatGrams',
      label: 'Saturated fat',
      unit: 'g',
      kind: 'limit',
      target: targets.saturatedFatLimitGrams,
    },
    {
      key: 'sodiumMilligrams',
      label: 'Sodium',
      unit: 'mg',
      kind: 'limit',
      target: targets.sodiumGoalMilligrams,
    },
  ]
}

const SHORT_LABELS: Record<NutrientKey, string> = {
  proteinGrams: 'protein',
  carbGrams: 'carbs',
  fatGrams: 'fat',
  fiberGrams: 'fiber',
  sugarGrams: 'sugar',
  saturatedFatGrams: 'sat fat',
  sodiumMilligrams: 'sodium',
}

export function formatAmount(key: NutrientKey, amount: number): string {
  return key === 'sodiumMilligrams'
    ? `${Math.round(amount).toLocaleString('en-US')} mg`
    : `${Math.round(amount)} g`
}

/** One line for a meal or food, such as "48 g protein · 62 g carbs · …"; unknown ones left out. */
export function nutrientLine(amounts: Partial<Record<NutrientKey, number | null>>): string {
  return NUTRIENT_KEYS.filter((key) => amounts[key] !== null && amounts[key] !== undefined)
    .map((key) => `${formatAmount(key, amounts[key]!)} ${SHORT_LABELS[key]}`)
    .join(' · ')
}

/** What is left of one nutrient for the day, or how far past it the day already is. */
export function leftText(row: NutrientRow, eaten: number): string {
  const left = row.target - eaten
  if (left >= 0) return `${formatAmount(row.key, left)} left`
  if (row.kind === 'goal') return `goal reached, ${formatAmount(row.key, -left)} past it`
  return `${formatAmount(row.key, -left)} over`
}

/**
 * What a day's nutrients add up to without one meal, so a plate for that meal can be shown
 * against what the rest of the day already ate.
 */
export function eatenWithoutMeal(
  eaten: Nutrients,
  loggedMeal: { nutrients?: Nutrients } | null,
): Nutrients {
  if (!loggedMeal?.nutrients) return eaten
  const meal = loggedMeal.nutrients
  return Object.fromEntries(
    NUTRIENT_KEYS.map((key) => [key, Math.max(0, eaten[key] - meal[key])]),
  ) as Nutrients
}
