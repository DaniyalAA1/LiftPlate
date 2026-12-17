// Everything a food label or the USDA lists beyond calories and the seven nutrients the
// plan aims at (nutrients.ts): the other fats, cholesterol, caffeine, minerals, and
// vitamins. Saved with each food and meal when known. It imports nothing, so the app, the
// menu gatherer, and the food database builder can all use it.

/**
 * Daily amounts are the FDA's Daily Values for adults, except omega-3 (the NIH's adequate
 * intake for men), caffeine (the FDA's level for healthy adults), and trans fat (the FDA
 * sets none; the WHO and American Heart Association say under 1% of calories, about 2 g).
 */
export const MORE_NUTRIENTS = [
  { key: 'omega3Grams', label: 'Omega-3', unit: 'g', daily: 1.6, kind: 'goal' },
  { key: 'monounsaturatedFatGrams', label: 'Monounsaturated fat', unit: 'g' },
  { key: 'polyunsaturatedFatGrams', label: 'Polyunsaturated fat', unit: 'g' },
  { key: 'transFatGrams', label: 'Trans fat', unit: 'g', daily: 2, kind: 'limit' },
  { key: 'cholesterolMilligrams', label: 'Cholesterol', unit: 'mg', daily: 300, kind: 'limit' },
  { key: 'addedSugarGrams', label: 'Added sugar', unit: 'g' },
  { key: 'caffeineMilligrams', label: 'Caffeine', unit: 'mg', daily: 400, kind: 'limit' },
  { key: 'alcoholGrams', label: 'Alcohol', unit: 'g' },
  { key: 'potassiumMilligrams', label: 'Potassium', unit: 'mg', daily: 4700, kind: 'goal' },
  { key: 'calciumMilligrams', label: 'Calcium', unit: 'mg', daily: 1300, kind: 'goal' },
  { key: 'ironMilligrams', label: 'Iron', unit: 'mg', daily: 18, kind: 'goal' },
  { key: 'magnesiumMilligrams', label: 'Magnesium', unit: 'mg', daily: 420, kind: 'goal' },
  { key: 'phosphorusMilligrams', label: 'Phosphorus', unit: 'mg', daily: 1250, kind: 'goal' },
  { key: 'zincMilligrams', label: 'Zinc', unit: 'mg', daily: 11, kind: 'goal' },
  { key: 'copperMilligrams', label: 'Copper', unit: 'mg', daily: 0.9, kind: 'goal' },
  { key: 'seleniumMicrograms', label: 'Selenium', unit: 'mcg', daily: 55, kind: 'goal' },
  { key: 'vitaminAMicrograms', label: 'Vitamin A', unit: 'mcg', daily: 900, kind: 'goal' },
  { key: 'vitaminCMilligrams', label: 'Vitamin C', unit: 'mg', daily: 90, kind: 'goal' },
  { key: 'vitaminDMicrograms', label: 'Vitamin D', unit: 'mcg', daily: 20, kind: 'goal' },
  { key: 'vitaminEMilligrams', label: 'Vitamin E', unit: 'mg', daily: 15, kind: 'goal' },
  { key: 'vitaminKMicrograms', label: 'Vitamin K', unit: 'mcg', daily: 120, kind: 'goal' },
  { key: 'thiaminMilligrams', label: 'Thiamin (B1)', unit: 'mg', daily: 1.2, kind: 'goal' },
  { key: 'riboflavinMilligrams', label: 'Riboflavin (B2)', unit: 'mg', daily: 1.3, kind: 'goal' },
  { key: 'niacinMilligrams', label: 'Niacin (B3)', unit: 'mg', daily: 16, kind: 'goal' },
  { key: 'vitaminB6Milligrams', label: 'Vitamin B6', unit: 'mg', daily: 1.7, kind: 'goal' },
  { key: 'folateMicrograms', label: 'Folate (B9)', unit: 'mcg', daily: 400, kind: 'goal' },
  { key: 'vitaminB12Micrograms', label: 'Vitamin B12', unit: 'mcg', daily: 2.4, kind: 'goal' },
  { key: 'cholineMilligrams', label: 'Choline', unit: 'mg', daily: 550, kind: 'goal' },
] as const satisfies readonly (Omit<MoreNutrient, 'key'> & { key: string })[]

export type MoreKey = (typeof MORE_NUTRIENTS)[number]['key']
export const MORE_KEYS: readonly MoreKey[] = MORE_NUTRIENTS.map((nutrient) => nutrient.key)

export type MoreNutrient = {
  key: MoreKey
  label: string
  unit: 'g' | 'mg' | 'mcg'
  /** The daily amount to reach or stay under, for the ones that have one. */
  daily?: number
  kind?: 'goal' | 'limit'
}
export const MORE_LIST: readonly MoreNutrient[] = MORE_NUTRIENTS

/** The extra nutrients with a daily amount to reach or stay under, which plates aim at. */
export const MORE_WITH_DAILY = MORE_LIST.filter(
  (nutrient): nutrient is MoreNutrient & { daily: number; kind: 'goal' | 'limit' } =>
    nutrient.daily !== undefined && nutrient.kind !== undefined,
)

/** Amounts that are known; a missing one is unknown, not zero. */
export type MoreNutrients = Partial<Record<MoreKey, number>>

/** The rest of a food's label, as it is saved with the food or meal. */
export type MoreInfo = {
  more?: MoreNutrients
  /** Amounts taken from a similar food, because this one's label does not list them. */
  moreEstimated?: MoreKey[]
  /** Amounts only some of a meal's dishes list, so the meal has at least this much. */
  moreMissing?: MoreKey[]
}

// The most milligrams or micrograms one entry can hold, so damaged numbers are dropped.
export const MAX_MORE_AMOUNT = 100_000

export function isSensibleMore(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_MORE_AMOUNT
  )
}

/** Keeps the saved amounts that make sense. Undefined when there are none. */
export function readMore(value: unknown): MoreNutrients | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const saved = value as Record<string, unknown>
  const known = MORE_KEYS.filter((key) => isSensibleMore(saved[key]))
  return known.length === 0
    ? undefined
    : (Object.fromEntries(known.map((key) => [key, saved[key]])) as MoreNutrients)
}

function readKeys(value: unknown): MoreKey[] {
  return Array.isArray(value) ? MORE_KEYS.filter((key) => value.includes(key)) : []
}

/** The same entry with only the parts of its extra label that make sense. */
export function withSafeMore<Entry extends MoreInfo>(entry: Entry): Entry {
  const { more: savedMore, moreEstimated, moreMissing, ...rest } = entry
  if (savedMore === undefined && moreEstimated === undefined && moreMissing === undefined)
    return entry
  const more = readMore(savedMore)
  return { ...rest, ...moreInfo(more, readKeys(moreEstimated), readKeys(moreMissing)) } as Entry
}

/** The fields to save, leaving out the empty ones. */
export function moreInfo(
  more: MoreNutrients | undefined,
  estimated: MoreKey[],
  missing: MoreKey[],
): MoreInfo {
  return {
    ...(more && Object.keys(more).length > 0 ? { more } : {}),
    ...(estimated.length > 0 ? { moreEstimated: estimated } : {}),
    ...(missing.length > 0 ? { moreMissing: missing } : {}),
  }
}

/** Three figures are plenty: 0.0123 mg of copper, 1,230 mg of potassium. */
export function roundedMore(amount: number): number {
  return Number(amount.toPrecision(3))
}

export function scaleMore(more: MoreNutrients, factor: number): MoreNutrients {
  return Object.fromEntries(
    Object.entries(more).map(([key, amount]) => [key, roundedMore(amount * factor)]),
  )
}

/**
 * Several foods' extra nutrients added together. An amount no food lists stays unknown; one
 * only some list is marked as missing, so the total reads "at least".
 */
export function addMore(foods: MoreInfo[]): MoreInfo {
  const more: MoreNutrients = {}
  const estimated: MoreKey[] = []
  const missing: MoreKey[] = []
  for (const key of MORE_KEYS) {
    const known = foods.filter((food) => food.more?.[key] !== undefined)
    if (known.length === 0) continue
    more[key] = roundedMore(known.reduce((sum, food) => sum + food.more![key]!, 0))
    if (foods.some((food) => food.moreEstimated?.includes(key))) estimated.push(key)
    if (known.length < foods.length || foods.some((food) => food.moreMissing?.includes(key)))
      missing.push(key)
  }
  return moreInfo(more, estimated, missing)
}

/** "1,230 mg", "0.45 mg", "12 mcg". */
export function formatMore(key: MoreKey, amount: number): string {
  const { unit } = MORE_LIST.find((nutrient) => nutrient.key === key)!
  const digits = amount >= 10 ? 0 : amount >= 1 ? 1 : 2
  return `${amount.toLocaleString('en-US', { maximumFractionDigits: digits })} ${unit}`
}

/**
 * An amount with one mark for how sure it is: "≈ 12 mg" when any of it is estimated (rough
 * anyway), "≥ 12 mg" for label amounts some foods leave out, so it is at least that.
 */
export function hedgedMore(info: MoreInfo, key: MoreKey, amount: number): string {
  const mark = info.moreEstimated?.includes(key)
    ? '≈ '
    : info.moreMissing?.includes(key)
      ? '≥ '
      : ''
  return `${mark}${formatMore(key, amount)}`
}

/** Whether any amount is marked "at least" without also being an estimate. */
export function hasAtLeast(info: MoreInfo): boolean {
  return (info.moreMissing ?? []).some((key) => !(info.moreEstimated ?? []).includes(key))
}
