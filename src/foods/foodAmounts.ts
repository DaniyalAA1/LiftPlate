// The numbers the food database keeps for each food: calories, the seven nutrients the plan
// aims at, and everything else on a label. Shared with the script that builds the database.

// Imports end in .js, not .ts, because Vercel's server function needs them that way.
import type { NutrientKey } from '../tracker/nutrients.js'
import { MORE_KEYS, type MoreKey } from '../tracker/moreNutrients.js'

export type AmountKey = 'calories' | NutrientKey | MoreKey

/** Known amounts only; a missing one is unknown. */
export type FoodAmounts = { calories: number } & Partial<Record<AmountKey, number>>

export const CORE_KEYS: readonly NutrientKey[] = [
  'proteinGrams',
  'carbGrams',
  'fatGrams',
  'fiberGrams',
  'sugarGrams',
  'saturatedFatGrams',
  'sodiumMilligrams',
]

/** The order amounts are stored in, in the database files. */
export const AMOUNT_KEYS: readonly AmountKey[] = ['calories', ...CORE_KEYS, ...MORE_KEYS]

/**
 * The USDA's number for each nutrient, with what to multiply it by. The first one a food has
 * is used: older records give vitamins A and D in international units.
 */
export const USDA_NUTRIENTS: Record<Exclude<AmountKey, 'omega3Grams'>, [string, number][]> = {
  calories: [['208', 1]],
  proteinGrams: [['203', 1]],
  carbGrams: [['205', 1]],
  fatGrams: [['204', 1]],
  fiberGrams: [['291', 1]],
  sugarGrams: [['269', 1]],
  saturatedFatGrams: [['606', 1]],
  sodiumMilligrams: [['307', 1]],
  monounsaturatedFatGrams: [['645', 1]],
  polyunsaturatedFatGrams: [['646', 1]],
  transFatGrams: [['605', 1]],
  cholesterolMilligrams: [['601', 1]],
  addedSugarGrams: [['539', 1]],
  caffeineMilligrams: [['262', 1]],
  alcoholGrams: [['221', 1]],
  potassiumMilligrams: [['306', 1]],
  calciumMilligrams: [['301', 1]],
  ironMilligrams: [['303', 1]],
  magnesiumMilligrams: [['304', 1]],
  phosphorusMilligrams: [['305', 1]],
  zincMilligrams: [['309', 1]],
  copperMilligrams: [['312', 1]],
  seleniumMicrograms: [['317', 1]],
  vitaminAMicrograms: [
    ['320', 1],
    ['318', 0.3],
  ],
  vitaminCMilligrams: [['401', 1]],
  vitaminDMicrograms: [
    ['328', 1],
    ['324', 0.025],
  ],
  vitaminEMilligrams: [['323', 1]],
  vitaminKMicrograms: [['430', 1]],
  thiaminMilligrams: [['404', 1]],
  riboflavinMilligrams: [['405', 1]],
  niacinMilligrams: [['406', 1]],
  vitaminB6Milligrams: [['415', 1]],
  folateMicrograms: [
    ['435', 1],
    ['417', 1],
  ],
  vitaminB12Micrograms: [['418', 1]],
  cholineMilligrams: [['421', 1]],
}

// Omega-3 is the sum of ALA (listed on its own, or as all 18:3), EPA, DPA, and DHA.
const USDA_ALA = ['851', '619']
const USDA_LONG_OMEGA3 = ['629', '631', '621']

/** Reads a USDA food's amounts, given each nutrient's number. Null without calories. */
export function usdaAmounts(byNumber: ReadonlyMap<string, number>): FoodAmounts | null {
  const amounts: Partial<Record<AmountKey, number>> = {}
  for (const [key, sources] of Object.entries(USDA_NUTRIENTS)) {
    const source = sources.find(([number]) => byNumber.has(number))
    if (source) amounts[key as AmountKey] = byNumber.get(source[0])! * source[1]
  }
  const ala = USDA_ALA.find((number) => byNumber.has(number))
  const long = USDA_LONG_OMEGA3.filter((number) => byNumber.has(number))
  if (ala !== undefined || long.length > 0)
    amounts.omega3Grams =
      (ala === undefined ? 0 : byNumber.get(ala)!) +
      long.reduce((sum, number) => sum + byNumber.get(number)!, 0)
  return amounts.calories === undefined ? null : (amounts as FoodAmounts)
}

export function scaleAmounts(amounts: FoodAmounts, factor: number): FoodAmounts {
  return Object.fromEntries(
    Object.entries(amounts).map(([key, amount]) => [key, amount * factor]),
  ) as FoodAmounts
}

/** Adds foods together. An amount is known only if every food lists it. */
export function addAmounts(foods: FoodAmounts[]): FoodAmounts {
  const total: FoodAmounts = { calories: foods.reduce((sum, food) => sum + food.calories, 0) }
  for (const key of AMOUNT_KEYS) {
    if (key === 'calories' || foods.length === 0) continue
    if (foods.every((food) => food[key] !== undefined))
      total[key] = foods.reduce((sum, food) => sum + food[key]!, 0)
  }
  return total
}

/** Amounts as the database stores them: a list in AMOUNT_KEYS order, without trailing gaps. */
export function packAmounts(amounts: FoodAmounts): (number | null)[] {
  const list = AMOUNT_KEYS.map((key) => {
    const amount = amounts[key]
    return amount === undefined ? null : Number(amount.toPrecision(3))
  })
  while (list[list.length - 1] === null) list.pop()
  return list
}

export function unpackAmounts(list: (number | null)[]): FoodAmounts {
  const amounts: FoodAmounts = { calories: 0 }
  list.forEach((amount, index) => {
    const key = AMOUNT_KEYS[index]
    if (amount !== null && key !== undefined) amounts[key] = amount
  })
  return amounts
}

// Pure fat has about 900 calories in 100 g, and no food's parts weigh more than it does.
// A little over allows for rounding on labels.
const MOST_CALORIES_PER_100_GRAMS = 920
const MOST_GRAMS_PER_100_GRAMS = 110

/** Whether 100 g of a food could hold this much: databases anyone can edit have mistakes. */
export function isPossiblePer100Grams(amounts: {
  calories: number
  proteinGrams?: number | null
  carbGrams?: number | null
  fatGrams?: number | null
}): boolean {
  const { calories, proteinGrams, carbGrams, fatGrams } = amounts
  return (
    calories <= MOST_CALORIES_PER_100_GRAMS &&
    (proteinGrams ?? 0) + (carbGrams ?? 0) + (fatGrams ?? 0) <= MOST_GRAMS_PER_100_GRAMS
  )
}
