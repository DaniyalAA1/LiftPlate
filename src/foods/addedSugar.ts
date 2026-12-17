// The sugar a dish counts against the added-sugar limit. Dining hall labels list only total
// sugar, which includes the natural sugar in fruit, vegetables, and milk; the American Heart
// Association's limit (36 g a day for men) is for added sugar. Counting fruit against it
// pushed fruit and plain Greek yogurt off plates (Daniyal, 2026-12-16: "sugar is high too").
// So their sugar counts as natural, and every other dish keeps its total sugar, the cautious
// stand-in: a muffin or a barbecue sauce's sugar is mostly added.

import type { HallDayMenu, Nutrition, Station } from '../menuTypes.ts'

// Dining hall groups whose sugar is the food's own.
const NATURAL_SUGAR_CATEGORIES = new Set(['Fruits', 'Vegetables'])
// Unsweetened dairy, whose sugar is lactose: "Plain Greek Yogurt", "2% Milk", "Skim Milk".
const PLAIN_DAIRY = /^(plain\b.*\byogurt|(skim|fat[- ]free|1%|2%|whole|low[- ]fat)?\s*milk)$/i
// Words that mean sugar was added, even in a fruit or vegetable dish.
// "Sweet potato" and "sweet corn" are plain vegetables.
const SWEETENED =
  /\b(glazed|candied|honey|maple|brown sugar|syrup|sweetened|sweet(?! (potato|corn|pepper|onion))|chocolate|caramel|crisp|cobbler|pie|in heavy)\b/i

/** True when all of a dish's sugar is natural, so none counts as added. */
export function sugarIsNatural(item: { name: string; category: string }): boolean {
  const name = item.name.trim()
  if (SWEETENED.test(name)) return false
  return NATURAL_SUGAR_CATEGORIES.has(item.category) || PLAIN_DAIRY.test(name)
}

/** The sugar a serving counts against the added-sugar limit: added when known, else total. */
export function sugarTowardLimit(nutrition: Nutrition): number | null {
  return nutrition.more?.addedSugarGrams ?? nutrition.sugarGrams
}

/**
 * The menu with 0 g added sugar filled in, as an estimate, for each dish whose sugar is
 * natural and whose label does not say. Label numbers are never changed.
 */
export function withAddedSugarEstimates(menu: HallDayMenu): HallDayMenu {
  const estimateStation = (station: Station): Station => ({
    ...station,
    items: station.items.map((item) => {
      const nutrition = item.nutrition
      if (
        nutrition === null ||
        nutrition.more?.addedSugarGrams !== undefined ||
        !sugarIsNatural(item)
      )
        return item
      return {
        ...item,
        nutrition: {
          ...nutrition,
          more: { ...nutrition.more, addedSugarGrams: 0 },
          moreEstimated: [...(nutrition.moreEstimated ?? []), 'addedSugarGrams'],
        },
      }
    }),
  })
  return {
    ...menu,
    meals: menu.meals.map((meal) => ({ ...meal, stations: meal.stations.map(estimateStation) })),
    selfServeBars: menu.selfServeBars.map(estimateStation),
  }
}
