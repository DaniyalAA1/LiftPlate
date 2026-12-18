// The food database inside the app: about 13,000 USDA foods and 26,000 chain restaurant
// items (scripts/foods/buildFoodDatabase.ts makes it), searched and matched here. The app
// downloads it (foodDatabaseDownload.ts); the menu gatherer reads the USDA part from disk
// to estimate what dining hall labels leave out (menuEstimates.ts).

// Imports name files as ".js", like other code the daily menu job runs on Vercel.
import type { NewFood } from '../tracker/foodLog.js'
import { MORE_KEYS, moreInfo, roundedMore, type MoreKey } from '../tracker/moreNutrients.js'
import { CORE_KEYS, scaleAmounts, unpackAmounts } from './foodAmounts.js'
import type { FoundFood, Portion } from './foundFood.js'

type PackedUsda = [id: string, name: string, portions: [string, number][], (number | null)[]]
type PackedRestaurant = [
  id: string,
  restaurant: number,
  name: string,
  serving: string,
  (number | null)[],
]
export type PackedDatabase = {
  usda: { foods: PackedUsda[] }
  restaurants: { year: number; restaurants: string[]; foods: PackedRestaurant[] }
}

type Entry = {
  /** The words to search, the restaurant's first. */
  words: string[]
  /** How many of them name the restaurant. */
  restaurantWords: number
  name: string
  /** Unpacked only for the few foods shown. */
  food: () => FoundFood
  /** Where the name says what the food is, past the restaurant and words like "Fish,". */
  firstWord: number
}

export type FoodDatabase = { entries: Entry[]; byName: Map<string, Entry> }

const GRAMS_PER_OUNCE = 28.35
// Words that say nothing about which food it is.
const FILLER = new Set([
  'a',
  'an',
  'and',
  'of',
  'the',
  'with',
  'w',
  'in',
  'on',
  'from',
  'my',
  'some',
])
// Words that only say it is the plain version, or which aisle it is in.
const PLAIN = new Set(
  'raw cooked plain whole fresh regular brewed boiled fish snack candy fast food beverage'.split(
    ' ',
  ),
)
// What students type, and what the databases call it.
const SAME_PHRASE: [RegExp, string][] = [
  [/\bdiet (coke|pepsi)\b/i, 'soft drink cola diet'],
  [/\b(coke|coca[- ]cola|pepsi)\b(?! zero)/i, 'soft drink cola'],
  [/\b(sprite|7 ?up|sierra mist)\b/i, 'soft drink fruit flavored'],
  [/\bblack coffee\b/i, 'coffee brewed'],
]
const SAME_WORD: Record<string, string> = {
  fries: 'fry',
  mcd: 'mcdonald',
  mcds: 'mcdonald',
  pb: 'peanut',
  oj: 'orange',
  veggies: 'vegetable',
  veggie: 'vegetable',
  avo: 'avocado',
  mayo: 'mayonnaise',
}

/** "Slices" and "slice", "McDonald's" and "mcdonalds", all read the same. */
function plainWord(word: string): string {
  const known = SAME_WORD[word]
  if (known) return known
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1)
  return word
}

export function searchWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ'’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== '' && !FILLER.has(word))
    .map(plainWord)
}

function weightPortions(): Portion[] {
  return [
    { label: '1 gram', factor: 0.01 },
    { label: '1 ounce', factor: GRAMS_PER_OUNCE / 100 },
  ]
}

function firstTellingWord(words: string[], start: number): number {
  const index = words.findIndex((word, at) => at >= start && !PLAIN.has(word))
  return index === -1 ? start : index
}

export function readDatabase({ usda, restaurants }: PackedDatabase): FoodDatabase {
  const entries: Entry[] = [
    ...usda.foods.map(([id, name, portions, amounts]): Entry => {
      const words = searchWords(name)
      return {
        words,
        restaurantWords: 0,
        firstWord: firstTellingWord(words, 0),
        name,
        food: () => ({
          id,
          name,
          source: 'usda',
          sourceNote: 'USDA food database',
          portions: [
            ...portions.map(([label, grams]) => ({
              label: `${label} (${Math.round(grams)} g)`,
              factor: grams / 100,
            })),
            ...(portions.length === 0 ? [{ label: '100 grams', factor: 1 }] : []),
            ...weightPortions(),
          ],
          amounts: unpackAmounts(amounts),
        }),
      }
    }),
    ...restaurants.foods.map(([id, restaurantIndex, item, serving, amounts]): Entry => {
      const restaurant = restaurants.restaurants[restaurantIndex]
      const restaurantWords = searchWords(restaurant)
      const name = `${restaurant} ${item}`
      const words = [...restaurantWords, ...searchWords(item)]
      return {
        words,
        restaurantWords: restaurantWords.length,
        firstWord: firstTellingWord(words, restaurantWords.length),
        name,
        food: () => ({
          id,
          name,
          source: 'restaurant',
          sourceNote: `${restaurant}’s published numbers (${restaurants.year})`,
          portions: [{ label: serving === '' ? '1 serving' : `1 serving (${serving})`, factor: 1 }],
          amounts: unpackAmounts(amounts),
          like: item,
        }),
      }
    }),
  ]
  const byName = new Map<string, Entry>()
  for (const entry of entries) {
    const key = entry.name.toLowerCase()
    if (!byName.has(key)) byName.set(key, entry)
  }
  return { entries, byName }
}

type Match = { entry: Entry; score: number; missed: number }

function scoreEntry(entry: Entry, query: string[]): Match {
  let score = 0
  let missed = 0
  let saidRestaurant = false
  for (const word of query) {
    const exact = entry.words.indexOf(word)
    const index =
      exact !== -1
        ? exact
        : word.length >= 2
          ? entry.words.findIndex((candidate) => candidate.startsWith(word))
          : -1
    if (index === -1) {
      missed += 1
      continue
    }
    if (index < entry.restaurantWords) saidRestaurant = true
    score += exact !== -1 ? 1 : 0.7
    // "Pizza, cheese" is pizza; "Pasta with pizza sauce" is not.
    if (index === entry.firstWord) score += 0.4
  }
  // Plainer names first: every word the student did not type makes it a less likely match.
  const unsaid = entry.words.filter((word) => !PLAIN.has(word) && !query.includes(word)).length
  score -= 0.06 * unsaid
  // Someone who does not name a restaurant probably did not mean one.
  if (entry.restaurantWords > 0 && !saidRestaurant) score -= 0.9
  return { entry, score, missed }
}

/** The words that say which food was typed. */
function queryWords(text: string): string[] {
  const words = searchWords(
    SAME_PHRASE.reduce((current, [typed, called]) => current.replace(typed, called), text),
  )
  // Amounts such as "2 slices" are not part of a name, unless the text is nothing else.
  const named = words.filter((word) => !/^\d+$/.test(word))
  return named.length > 0 ? named : words
}

/**
 * The foods whose name has every word typed, best first. When none has, the ones missing a
 * single word, so "spicy chipotle mystery burrito" still finds something close.
 */
export function searchDatabase(database: FoodDatabase, text: string, limit: number): FoundFood[] {
  const query = queryWords(text)
  if (query.length === 0) return []
  const matches: Match[] = []
  const allowed = query.length > 2 ? 1 : 0
  for (const entry of database.entries) {
    const match = scoreEntry(entry, query)
    if (match.missed <= allowed) matches.push(match)
  }
  const complete = matches.filter((match) => match.missed === 0)
  return (complete.length > 0 ? complete : matches)
    .sort((first, second) => second.score - first.score)
    .slice(0, limit)
    .map((match) => match.entry.food())
}

// How many USDA foods with a similar name are compared, and how far down from the best name.
const SIMILAR_COMPARED = 12
const SIMILAR_SCORE_RANGE = 0.8
// At least this share of the name's words, and two of them, must match.
const SIMILAR_WORD_SHARE = 0.6
// Beyond this difference in where the calories come from, it is a different kind of food.
export const MOST_MACRO_DIFFERENCE = 0.8

/**
 * How differently two foods' calories split between protein, carbs, and fat, from 0 (the
 * same) up; only the amounts this food knows count.
 */
export function macroDifference(food: NewFood, similar: FoundFood): number {
  const perCalorie = [
    ['proteinGrams', 4],
    ['carbGrams', 4],
    ['fatGrams', 9],
  ] as const
  return perCalorie.reduce((sum, [key, calories]) => {
    const amount = food[key]
    if (amount === null) return sum
    const share = (amount * calories) / food.calories
    return (
      sum + Math.abs(share - ((similar.amounts[key] ?? 0) * calories) / similar.amounts.calories)
    )
  }, 0)
}

/**
 * The USDA foods whose names are closest to this one, best first, with calories to compare.
 * Most words of the name must match, so a long name may find nothing.
 */
export function namedLike(database: FoodDatabase, like: string): FoundFood[] {
  const query = [...new Set(queryWords(like))]
  const mostMissed =
    query.length <= 2 ? 0 : Math.min(query.length - 2, query.length * (1 - SIMILAR_WORD_SHARE))
  const matches = database.entries
    .filter((entry) => entry.restaurantWords === 0)
    .map((entry) => scoreEntry(entry, query))
    .filter((match) => match.missed <= mostMissed)
    .sort((first, second) => second.score - first.score)
    .slice(0, SIMILAR_COMPARED)
  return matches
    .filter((match) => match.score >= matches[0].score - SIMILAR_SCORE_RANGE)
    .map((match) => match.entry.food())
    .filter((candidate) => candidate.amounts.calories > 0)
}

/**
 * The USDA food most like this one: close in name, and then in where its calories come from.
 * `like` is a plain name for it, when the food's own is a brand's or restaurant's.
 */
export function similarFood(
  food: NewFood,
  database: FoodDatabase,
  like: string = food.name,
): FoundFood | null {
  const exact = database.byName.get(like.toLowerCase())
  if (exact && exact.restaurantWords === 0) {
    const same = exact.food()
    // A name chosen to stand in for the food is trusted; a shared name is checked.
    if (like !== food.name || macroDifference(food, same) <= MOST_MACRO_DIFFERENCE) return same
  }
  const [closest] = namedLike(database, like)
    .map((candidate) => ({ candidate, difference: macroDifference(food, candidate) }))
    .filter(({ difference }) => difference <= MOST_MACRO_DIFFERENCE)
    .sort((first, second) => first.difference - second.difference)
  return closest?.candidate ?? null
}

/**
 * Fills in what a food's label leaves out (vitamins and minerals, or anything the student
 * did not type) from the closest USDA food, for the same calories. Filled amounts are
 * marked as estimates. Returns the same food when nothing is missing or nothing is close.
 */
export function fillFromSimilar(
  food: NewFood,
  database: FoodDatabase,
  like?: string,
): { food: NewFood; similarTo: string | null } {
  const missingCore = CORE_KEYS.filter((key) => food[key] === null || food[key] === undefined)
  const missingMore = MORE_KEYS.filter((key) => food.more?.[key] === undefined)
  if (food.calories <= 0 || missingCore.length + missingMore.length === 0)
    return { food, similarTo: null }
  const similar = similarFood(food, database, like)
  if (similar === null) return { food, similarTo: null }
  const sized = scaleAmounts(similar.amounts, food.calories / similar.amounts.calories)
  const core: Partial<NewFood> = {}
  for (const key of missingCore) {
    const amount = sized[key]
    if (amount !== undefined)
      core[key] = key === 'sodiumMilligrams' ? Math.round(amount) : Math.round(amount * 10) / 10
  }
  const more = { ...food.more }
  const estimated: MoreKey[] = [...(food.moreEstimated ?? [])]
  for (const key of missingMore) {
    const amount = sized[key]
    if (amount === undefined) continue
    more[key] = roundedMore(amount)
    estimated.push(key)
  }
  return {
    food: {
      ...food,
      ...core,
      ...moreInfo(more, estimated, food.moreMissing ?? []),
      ...(Object.keys(core).length > 0 ? { estimated: true } : {}),
    },
    similarTo: similar.name,
  }
}

/**
 * Every item of the chain restaurants whose name the student typed ("panera", "subway"),
 * for picking the best order there. Each word typed must start a word of the restaurant's
 * name. Empty when none matches, or nothing is typed.
 */
export function restaurantMenu(
  database: FoodDatabase,
  typed: string,
): { restaurant: string; foods: FoundFood[] }[] {
  const query = searchWords(typed)
  if (query.length === 0) return []
  const byRestaurant = new Map<string, FoundFood[]>()
  for (const entry of database.entries) {
    if (entry.restaurantWords === 0) continue
    const names = entry.words.slice(0, entry.restaurantWords)
    if (!query.every((word) => names.some((name) => name.startsWith(word)))) continue
    const food = entry.food()
    const restaurant = food.sourceNote.replace(/’s published numbers.*$/, '')
    const foods = byRestaurant.get(restaurant) ?? []
    foods.push(food)
    byRestaurant.set(restaurant, foods)
  }
  return [...byRestaurant.entries()]
    .map(([restaurant, foods]) => ({ restaurant, foods }))
    .sort((first, second) => second.foods.length - first.foods.length)
}
