// Fills in what dining hall labels leave out, from the app's USDA food list on disk. The
// daily job on Vercel gets the file through "includeFiles" in vercel.json.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  readDatabase,
  type FoodDatabase,
  type PackedDatabase,
} from '../../src/foods/foodDatabase.js'
import { estimateMenu } from '../../src/foods/menuEstimates.js'
import type { HallDayMenu } from '../../src/menuTypes.js'

const USDA_FOODS_FILE = 'src/foods/data/usdaFoods.json'

let database: FoodDatabase | null = null

function usdaDatabase(): FoodDatabase {
  if (database === null) {
    const usda = JSON.parse(
      readFileSync(join(process.cwd(), USDA_FOODS_FILE), 'utf8'),
    ) as PackedDatabase['usda']
    database = readDatabase({ usda, restaurants: { year: 0, restaurants: [], foods: [] } })
  }
  return database
}

/**
 * The menu with estimates added. A menu without them is still worth saving, so if the food
 * list cannot be read, the menu comes back as it was and the problem is logged.
 */
export function withEstimates(menu: HallDayMenu): HallDayMenu {
  try {
    return estimateMenu(menu, usdaDatabase())
  } catch (error) {
    console.error('Could not estimate missing nutrients; saving the menu without them', error)
    return menu
  }
}
