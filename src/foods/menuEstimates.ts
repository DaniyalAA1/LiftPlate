// Estimates what dining hall labels leave out, mostly vitamins and minerals, from the most
// similar USDA food, for the same calories. Done once when a menu is gathered, so the phone
// gets a menu that is already complete. Label numbers are never changed; every filled
// amount is marked as an estimate, with the USDA food it came from.

// Imports name files as ".js", like other code the daily menu job runs on Vercel.
import type { HallDayMenu, MenuItem, Nutrition, Station } from '../menuTypes.js'
import { MORE_KEYS, roundedMore, type MoreKey } from '../tracker/moreNutrients.js'
import { scaleAmounts } from './foodAmounts.js'
import type { NewFood } from '../tracker/foodLog.js'
import {
  macroDifference,
  MOST_MACRO_DIFFERENCE,
  namedLike,
  searchWords,
  type FoodDatabase,
} from './foodDatabase.js'
import type { FoundFood } from './foundFood.js'

// Words in dining hall names that say how a dish is labeled or sourced, not what it is.
const LABEL_WORDS = /\b(halal|kosher|jain|illinois[- ]grown|local|house[- ]?made|homemade)\b/gi
// Words that say how a dish is cut, cooked, or seasoned; dropped when the full name finds
// nothing, so "Zesty Oven Roasted Broccoli" is looked up as broccoli.
const HOW_MADE = new Set(
  (
    'roasted oven zesty herb herbed grilled seasoned sauteed steamed baked fried crispy ' +
    'sliced diced shredded chopped fresh freshly pressed fire spicy mini classic signature ' +
    'style tossed glazed marinated braised smoked toasted whole'
  ).split(' '),
)
// Animal foods: a USDA food may not bring one the dish does not name.
const MEATS = new Set(
  (
    'beef pork chicken turkey ham bacon sausage lamb fish tuna salmon shrimp cod tilapia ' +
    'pepperoni meat steak egg'
  ).split(' '),
)
// A dish made to stand in for meat, matched only to foods that are also meatless.
const MEAT_STAND_IN = /\b(vegan|plant[- ]based|impossible|beyond|meatless|tofurky)\b/i
const MEATLESS_FOOD = new Set('vegetarian meatless vegan plant soy tofu veggie meatball'.split(' '))
// Packaged meals and mixes are many foods in one, and skin or giblets only part of one:
// never a stand-in for a dish.
const NOT_ONE_DISH =
  /\b(frozen meal|dinner|dry mix|baby food|infant|school lunch|skin only|giblets)\b|(^|,)\s*skin\b/i
// More than this share of the dish's food words must be in the USDA name.
const LEAST_WORDS_SHARED = 0.5

/** "Halal Beef Burger" is a beef burger as far as nutrition goes. Brand names are dropped. */
export function plainDishName(name: string): string {
  return name
    .replace(LABEL_WORDS, ' ')
    .replace(/\(.*?\)/g, ' ')
    .replace(/\b[\w-]+['’]s\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The names to try, most exact first: the plain name, then without how it was made. */
function namesToTry(name: string): string[] {
  const words = searchWords(name)
  const plain = words.filter((word) => !HOW_MADE.has(word))
  const names = [words.join(' '), plain.join(' '), plain.slice(-2).join(' ')]
  return [...new Set(names.filter((candidate) => candidate !== ''))]
}

/**
 * Whether a USDA food is the same kind of food as the dish: the dish's last word (its head,
 * such as "squash" or "salad") ends one of the USDA name's comma parts, so "Squash, winter,
 * butternut" fits but "Salad dressing, caesar" and "Seeds, pumpkin and squash" do not.
 */
function sameKind(dishWords: string[], food: FoundFood, standIn: boolean): boolean {
  if (NOT_ONE_DISH.test(food.name)) return false
  const head = dishWords[dishWords.length - 1]
  const parts = food.name.split(',').map((part) => searchWords(part))
  if (!parts.some((part) => part[part.length - 1] === head)) return false
  const foodWords = parts.flat()
  // "Bean sprouts" are not Brussels sprouts: most of what the dish is must be named.
  const shared = dishWords.filter((word) => foodWords.includes(word)).length
  if (shared <= dishWords.length * LEAST_WORDS_SHARED) return false
  if (standIn) return !foodWords.some((word) => MEATS.has(word) && !MEATLESS_FOOD.has(word))
  return foodWords.every((word) => !MEATS.has(word) || dishWords.includes(word))
}

/** The USDA food most like the dish, or null when none is clearly the same kind of food. */
export function similarDishFood(
  item: MenuItem,
  calories: number,
  database: FoodDatabase,
): FoundFood | null {
  const nutrition = item.nutrition!
  const food: NewFood = {
    date: '',
    name: item.name,
    calories,
    proteinGrams: nutrition.proteinGrams,
    carbGrams: nutrition.carbGrams,
    fatGrams: nutrition.totalFatGrams,
  }
  const standIn = MEAT_STAND_IN.test(item.name)
  const dishWords = searchWords(plainDishName(item.name)).filter((word) => !HOW_MADE.has(word))
  if (dishWords.length === 0) return null
  for (const like of namesToTry(plainDishName(item.name))) {
    const [closest] = namedLike(database, like)
      .filter((candidate) => sameKind(dishWords, candidate, standIn))
      .map((candidate) => ({ candidate, difference: macroDifference(food, candidate) }))
      .filter(({ difference }) => difference <= MOST_MACRO_DIFFERENCE)
      .sort((first, second) => first.difference - second.difference)
    if (closest) return closest.candidate
  }
  return null
}

/** One dish with what its label leaves out filled in, or the same dish when nothing fits. */
export function estimateDish(item: MenuItem, database: FoodDatabase): MenuItem {
  const nutrition = item.nutrition
  if (nutrition === null || nutrition.calories === null || nutrition.calories <= 0) return item
  const missing = MORE_KEYS.filter((key) => nutrition.more?.[key] === undefined)
  if (missing.length === 0) return item
  const similar = similarDishFood(item, nutrition.calories, database)
  if (similar === null) return item
  const sized = scaleAmounts(similar.amounts, nutrition.calories / similar.amounts.calories)
  const more = { ...nutrition.more }
  const estimated: MoreKey[] = []
  for (const key of missing) {
    const amount = sized[key]
    if (amount === undefined) continue
    more[key] = roundedMore(amount)
    estimated.push(key)
  }
  if (estimated.length === 0) return item
  const filled: Nutrition = {
    ...nutrition,
    more,
    moreEstimated: estimated,
    estimatedFrom: similar.name,
  }
  return { ...item, nutrition: filled }
}

function estimateStation(station: Station, database: FoodDatabase): Station {
  return { ...station, items: station.items.map((item) => estimateDish(item, database)) }
}

/** A day's menu with every dish's missing amounts estimated where a similar food is known. */
export function estimateMenu(menu: HallDayMenu, database: FoodDatabase): HallDayMenu {
  return {
    ...menu,
    meals: menu.meals.map((meal) => ({
      ...meal,
      stations: meal.stations.map((station) => estimateStation(station, database)),
    })),
    selfServeBars: menu.selfServeBars.map((station) => estimateStation(station, database)),
  }
}
