// Full nutrition for the one-tap sizes and usual snacks, so a quick tap counts more than
// calories. Each comes from typical USDA foods (named in scripts/foods/buildFoodDatabase.ts),
// so every number is an estimate.

import type { NewFood } from '../tracker/foodLog.ts'
import { MORE_KEYS } from '../tracker/moreNutrients.ts'
import typicalFoods from './data/typicalFoods.json' with { type: 'json' }
import type { FoodAmounts } from './foodAmounts.ts'
import { foundFoodEntry } from './foundFood.ts'

export type TypicalName = keyof typeof typicalFoods

export function typicalFood(
  typical: TypicalName,
  name: string,
  calories: number,
  date: string,
): NewFood {
  // The file holds each food's numbers for 100 calories.
  const amounts: FoodAmounts = typicalFoods[typical]
  const entry = foundFoodEntry(
    {
      id: typical,
      name,
      source: 'estimate',
      sourceNote: 'Typical USDA foods',
      portions: [],
      amounts,
    },
    { label: '', factor: calories / amounts.calories },
    1,
    date,
  )
  return { ...entry, moreEstimated: MORE_KEYS.filter((key) => entry.more?.[key] !== undefined) }
}
