// Looks up a packaged food by its barcode in Open Food Facts, a free, open food database
// that needs no key (https://world.openfoodfacts.org). Only the barcode number is sent.

import { isPossiblePer100Grams } from '../foods/foodAmounts.ts'
import { MAX_FOOD_NAME_LENGTH } from './foodLog.ts'
import { scaleMore, type MoreKey, type MoreNutrients } from './moreNutrients.ts'

const LOOKUP_URL = 'https://world.openfoodfacts.org/api/v2/product/'
// Search by name, for "Describe it": the same database, answering with the best matches.
const SEARCH_URL = 'https://search.openfoodfacts.org/search'
const FIELDS = 'code,product_name,brands,serving_size,serving_quantity,nutriments'
const SEARCH_RESULTS = 5

export type Nutrients = {
  calories: number
  proteinGrams: number | null
  carbGrams: number | null
  fatGrams: number | null
  fiberGrams: number | null
  sugarGrams: number | null
  saturatedFatGrams: number | null
  sodiumMilligrams: number | null
  /** Everything else the label lists, such as calcium and vitamin C. */
  more?: MoreNutrients
}

// The database's name for each of the rest, which it keeps in grams, and how many of our
// units (grams, milligrams, or micrograms) are in one gram.
const MORE_FIELDS: Partial<Record<MoreKey, [string, number]>> = {
  omega3Grams: ['omega-3-fat', 1],
  monounsaturatedFatGrams: ['monounsaturated-fat', 1],
  polyunsaturatedFatGrams: ['polyunsaturated-fat', 1],
  transFatGrams: ['trans-fat', 1],
  cholesterolMilligrams: ['cholesterol', 1e3],
  addedSugarGrams: ['added-sugars', 1],
  caffeineMilligrams: ['caffeine', 1e3],
  potassiumMilligrams: ['potassium', 1e3],
  calciumMilligrams: ['calcium', 1e3],
  ironMilligrams: ['iron', 1e3],
  magnesiumMilligrams: ['magnesium', 1e3],
  phosphorusMilligrams: ['phosphorus', 1e3],
  zincMilligrams: ['zinc', 1e3],
  copperMilligrams: ['copper', 1e3],
  seleniumMicrograms: ['selenium', 1e6],
  vitaminAMicrograms: ['vitamin-a', 1e6],
  vitaminCMilligrams: ['vitamin-c', 1e3],
  vitaminDMicrograms: ['vitamin-d', 1e6],
  vitaminEMilligrams: ['vitamin-e', 1e3],
  vitaminKMicrograms: ['vitamin-k', 1e6],
  thiaminMilligrams: ['vitamin-b1', 1e3],
  riboflavinMilligrams: ['vitamin-b2', 1e3],
  niacinMilligrams: ['vitamin-pp', 1e3],
  vitaminB6Milligrams: ['vitamin-b6', 1e3],
  folateMicrograms: ['vitamin-b9', 1e6],
  vitaminB12Micrograms: ['vitamin-b12', 1e6],
  cholineMilligrams: ['choline', 1e3],
}

function moreFrom(nutriments: Record<string, unknown>, suffix: string): MoreNutrients {
  return Object.fromEntries(
    Object.entries(MORE_FIELDS).flatMap(([key, [field, unitsPerGram]]) => {
      const grams = numberOrNull(nutriments[`${field}${suffix}`])
      return grams === null ? [] : [[key, grams * unitsPerGram]]
    }),
  )
}

export type ScannedFood = {
  barcode: string
  name: string
  /** One serving as printed on the label, such as "1 container (150 g)", when known. */
  servingLabel: string | null
  /** Per serving, when the label gives a serving; otherwise null. */
  perServing: Nutrients | null
  /** Per 100 grams, when known. Used when there is no serving to count by. */
  per100Grams: Nutrients | null
}

export type LookupResult =
  | { status: 'found'; food: ScannedFood }
  // The barcode is not in the database, or it has no calories listed.
  | { status: 'notFound'; barcode: string }

/** Store barcodes (UPC and EAN) are 8 to 14 digits. Spaces and dashes are ignored. */
export function cleanBarcode(text: string): string | null {
  const digits = text.replace(/[\s-]/g, '')
  return /^\d{8,14}$/.test(digits) ? digits : null
}

function numberOrNull(value: unknown): number | null {
  const number = typeof value === 'string' ? Number(value) : value
  return typeof number === 'number' && Number.isFinite(number) && number >= 0 ? number : null
}

function nutrientsFrom(nutriments: Record<string, unknown>, suffix: string): Nutrients | null {
  const calories = numberOrNull(nutriments[`energy-kcal${suffix}`])
  if (calories === null) return null
  const more = moreFrom(nutriments, suffix)
  return {
    calories,
    proteinGrams: numberOrNull(nutriments[`proteins${suffix}`]),
    carbGrams: numberOrNull(nutriments[`carbohydrates${suffix}`]),
    fatGrams: numberOrNull(nutriments[`fat${suffix}`]),
    fiberGrams: numberOrNull(nutriments[`fiber${suffix}`]),
    sugarGrams: numberOrNull(nutriments[`sugars${suffix}`]),
    saturatedFatGrams: numberOrNull(nutriments[`saturated-fat${suffix}`]),
    // The database keeps sodium in grams.
    sodiumMilligrams: milligrams(numberOrNull(nutriments[`sodium${suffix}`])),
    ...(Object.keys(more).length > 0 ? { more } : {}),
  }
}

function milligrams(grams: number | null): number | null {
  return grams === null ? null : grams * 1000
}

export function scaleNutrients(nutrients: Nutrients, factor: number): Nutrients {
  const scale = (grams: number | null) => (grams === null ? null : grams * factor)
  return {
    calories: nutrients.calories * factor,
    proteinGrams: scale(nutrients.proteinGrams),
    carbGrams: scale(nutrients.carbGrams),
    fatGrams: scale(nutrients.fatGrams),
    fiberGrams: scale(nutrients.fiberGrams),
    sugarGrams: scale(nutrients.sugarGrams),
    saturatedFatGrams: scale(nutrients.saturatedFatGrams),
    sodiumMilligrams: scale(nutrients.sodiumMilligrams),
    ...(nutrients.more ? { more: scaleMore(nutrients.more, factor) } : {}),
  }
}

/** Reads Open Food Facts' answer for one barcode. */
export function readLookup(barcode: string, body: unknown): LookupResult {
  const notFound: LookupResult = { status: 'notFound', barcode }
  if (typeof body !== 'object' || body === null) return notFound
  const { status, product } = body as { status?: unknown; product?: Record<string, unknown> }
  if (status !== 1 || typeof product !== 'object' || product === null) return notFound
  const food = productFood(barcode, product)
  return food === null ? notFound : { status: 'found', food }
}

/** The search's best matches that have calories listed, as scanned foods. */
export function readSearch(body: unknown): ScannedFood[] {
  const hits = (body as { hits?: unknown } | null)?.hits
  if (!Array.isArray(hits)) return []
  return hits
    .filter((hit): hit is Record<string, unknown> => typeof hit === 'object' && hit !== null)
    .map((hit) => productFood(typeof hit.code === 'string' ? hit.code : '', hit))
    .filter((food) => food !== null)
    .slice(0, SEARCH_RESULTS)
}

/** Searches the label database by name. Throws when it cannot be reached. */
export async function searchFoods(text: string): Promise<ScannedFood[]> {
  const query = new URLSearchParams({ q: text, page_size: '8', fields: FIELDS })
  const response = await fetch(`${SEARCH_URL}?${query}`)
  if (!response.ok) throw new Error(`Food database answered with status ${response.status}`)
  return readSearch(await response.json())
}

/** One product's name and label, or null when it has no calories listed. */
function productFood(barcode: string, product: Record<string, unknown>): ScannedFood | null {
  const nutriments = (product.nutriments ?? {}) as Record<string, unknown>
  const per100Grams = nutrientsFrom(nutriments, '_100g')
  const servingGrams = numberOrNull(product.serving_quantity)
  const perServing =
    nutrientsFrom(nutriments, '_serving') ??
    (per100Grams && servingGrams ? scaleNutrients(per100Grams, servingGrams / 100) : null)
  if (perServing === null && per100Grams === null) return null
  // A volunteer's typo once gave a protein shake 95,220 calories.
  const sized =
    per100Grams ?? (servingGrams ? scaleNutrients(perServing!, 100 / servingGrams) : null)
  if (sized !== null && !isPossiblePer100Grams(sized)) return null

  const productName = typeof product.product_name === 'string' ? product.product_name.trim() : ''
  // The product page gives brands as "Chobani, Danone"; search gives ["xx:chobani"].
  const brands = Array.isArray(product.brands) ? product.brands.join(',') : product.brands
  const brand =
    typeof brands === 'string' ? (brands.split(',')[0] ?? '').replace(/^\w\w:/, '').trim() : ''
  // "Chobani Greek Yogurt Strawberry", but not "Nutella Nutella".
  const withBrand =
    brand && !productName.toLowerCase().includes(brand.toLowerCase())
      ? `${brand} ${productName}`
      : productName
  const name = (withBrand || 'Scanned food').slice(0, MAX_FOOD_NAME_LENGTH).trim()
  const servingLabel =
    typeof product.serving_size === 'string' && product.serving_size.trim() !== ''
      ? product.serving_size.trim()
      : null

  return { barcode, name, servingLabel, perServing, per100Grams }
}

/** Looks up a barcode. Throws when the database cannot be reached. */
export async function lookUpBarcode(barcode: string): Promise<LookupResult> {
  const response = await fetch(`${LOOKUP_URL}${barcode}.json?fields=${FIELDS}`)
  // The database answers an unknown barcode with 404 and a short explanation.
  if (response.status === 404) return { status: 'notFound', barcode }
  if (!response.ok) throw new Error(`Food database answered with status ${response.status}`)
  return readLookup(barcode, await response.json())
}
