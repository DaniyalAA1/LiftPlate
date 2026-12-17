// Downloads the food database into the app, once, the first time food is searched; the
// phone keeps it, so search is instant and works without a signal.

import type { NewFood } from '../tracker/foodLog.ts'
import {
  fillFromSimilar,
  readDatabase,
  type FoodDatabase,
  type PackedDatabase,
} from './foodDatabase.ts'
import restaurantFoodsUrl from './data/restaurantFoods.json?url'
import usdaFoodsUrl from './data/usdaFoods.json?url'

let loading: Promise<FoodDatabase | null> | null = null

async function readJson<Data>(url: string): Promise<Data> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Food database answered with status ${response.status}`)
  return (await response.json()) as Data
}

async function download(): Promise<FoodDatabase | null> {
  try {
    const [usda, restaurants] = await Promise.all([
      readJson<PackedDatabase['usda']>(usdaFoodsUrl),
      readJson<PackedDatabase['restaurants']>(restaurantFoodsUrl),
    ])
    return readDatabase({ usda, restaurants })
  } catch (error) {
    console.error('The food database did not load', error)
    return null
  }
}

/** Loads the database, once. Null when it cannot be reached; the next call tries again. */
export async function loadFoodDatabase(): Promise<FoodDatabase | null> {
  loading ??= download()
  const database = await loading
  if (database === null) loading = null
  return database
}

/** The food with every number that can be found, or the food as it is when offline. */
export async function completeFood(food: NewFood, like?: string): Promise<NewFood> {
  const database = await loadFoodDatabase()
  return database === null ? food : fillFromSimilar(food, database, like).food
}
