// A food the student found, wherever it came from, and how it turns into a log entry.

import { MAX_FOOD_NAME_LENGTH, type NewFood } from '../tracker/foodLog.ts'
import { MORE_KEYS, moreInfo, roundedMore, type MoreNutrients } from '../tracker/moreNutrients.ts'
import { CORE_KEYS, scaleAmounts, type FoodAmounts } from './foodAmounts.ts'

export type FoodSource = 'usda' | 'restaurant' | 'brand' | 'label' | 'estimate'

/** A way to count a food, such as "1 slice", and how many of its `amounts` that is. */
export type Portion = { label: string; factor: number }

export type FoundFood = {
  id: string
  name: string
  source: FoodSource
  /** Where the numbers come from, in a few words. */
  sourceNote: string
  /** At least one; the first is the usual one. */
  portions: Portion[]
  /** What one portion with factor 1 holds. */
  amounts: FoodAmounts
  /** A plain food this is like, for numbers its own label does not list. */
  like?: string
}

function shortName(name: string, amount: string): string {
  const room = MAX_FOOD_NAME_LENGTH - amount.length
  return `${name.length > room ? `${name.slice(0, room - 1).trim()}…` : name}${amount}`
}

/** The log entry for this many of a portion, such as 2 slices. */
export function foundFoodEntry(
  food: FoundFood,
  portion: Portion,
  count: number,
  date: string,
): NewFood {
  const eaten = scaleAmounts(food.amounts, portion.factor * count)
  const core = Object.fromEntries(
    CORE_KEYS.map((key) => {
      const amount = eaten[key]
      if (amount === undefined) return [key, null]
      return [key, key === 'sodiumMilligrams' ? Math.round(amount) : Math.round(amount * 10) / 10]
    }),
  ) as Pick<NewFood, (typeof CORE_KEYS)[number]>
  const more: MoreNutrients = {}
  for (const key of MORE_KEYS) {
    const amount = eaten[key]
    if (amount !== undefined) more[key] = roundedMore(amount)
  }
  return {
    date,
    name: shortName(food.name, count === 1 ? '' : ` ×${count}`),
    ...core,
    calories: Math.round(eaten.calories),
    ...moreInfo(more, [], []),
    ...(food.source === 'estimate' ? { estimated: true } : {}),
  }
}
