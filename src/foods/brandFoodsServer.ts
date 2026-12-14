// What the brand search server function does: ask the USDA's database of US food labels
// (about 2 million packaged products, sent in by the brands) for a name or a barcode. It
// needs a free key, kept on Vercel, so the app asks this function instead of the USDA.

// Imports end in .js, not .ts, because Vercel's server function needs them that way.
import { isPossiblePer100Grams, packAmounts, usdaAmounts } from './foodAmounts.js'

const SEARCH_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search'
const MAX_QUERY_LENGTH = 100
const RESULTS_ASKED = 25
const RESULTS_KEPT = 8
const TIMEOUT_MS = 8000

/** One product, with amounts per 100 g (or ml) packed in AMOUNT_KEYS order. */
export type BrandFood = {
  id: string
  name: string
  barcode: string
  /** What one serving is, such as "1 bottle (414 ml)". */
  serving: string | null
  servingGrams: number | null
  amounts: (number | null)[]
}

export type BrandReply =
  | { status: 200; body: { foods: BrandFood[] } }
  | { status: 400 | 429 | 502 | 503; body: { error: string } }

type UsdaBrandedFood = {
  fdcId?: unknown
  description?: unknown
  brandName?: unknown
  brandOwner?: unknown
  gtinUpc?: unknown
  servingSize?: unknown
  servingSizeUnit?: unknown
  householdServingFullText?: unknown
  foodNutrients?: unknown
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

/** Labels are often in capitals: "CORE POWER, CHOCOLATE" reads better as "Core Power, Chocolate". */
function readableCase(name: string): string {
  if (name !== name.toUpperCase()) return name
  return name
    .toLowerCase()
    .replace(/(^|[\s(,/&-])([a-z])/g, (_, before: string, letter: string) => {
      return before + letter.toUpperCase()
    })
}

/** Reads one product. Null when it has no name or calories. */
export function readBrandFood(food: UsdaBrandedFood): BrandFood | null {
  const description = readableCase(text(food.description))
  if (description === '' || !Array.isArray(food.foodNutrients)) return null
  const byNumber = new Map<string, number>()
  for (const nutrient of food.foodNutrients as { nutrientNumber?: unknown; value?: unknown }[])
    if (typeof nutrient?.value === 'number' && nutrient.value >= 0)
      byNumber.set(text(nutrient.nutrientNumber), nutrient.value)
  const amounts = usdaAmounts(byNumber)
  if (amounts === null || !isPossiblePer100Grams(amounts)) return null
  const brand = readableCase(text(food.brandName) || text(food.brandOwner))
  const named = description.toLowerCase().includes(brand.toLowerCase())
  const size =
    typeof food.servingSize === 'number' && food.servingSize > 0 ? food.servingSize : null
  const unit = /^(ml|mlt)$/i.test(text(food.servingSizeUnit))
    ? 'ml'
    : /^(g|grm)$/i.test(text(food.servingSizeUnit))
      ? 'g'
      : null
  const servingGrams = size !== null && unit !== null ? size : null
  const household = text(food.householdServingFullText)
    .toLowerCase()
    .replace(/\b(onz|oza)\b/, 'oz')
  return {
    id: `b${String(food.fdcId)}`,
    name: brand === '' || named ? description : `${brand} ${description}`,
    barcode: text(food.gtinUpc),
    serving:
      servingGrams === null
        ? null
        : `${household === '' || household === 'none' ? '1 serving' : household} (${Math.round(servingGrams)} ${unit})`,
    servingGrams,
    amounts: packAmounts(amounts),
  }
}

/** The name or barcode to search, if it is sensible to send. */
function readQuery(body: unknown): string | null {
  const query = text((body as { query?: unknown } | null)?.query)
  return query === '' || query.length > MAX_QUERY_LENGTH ? null : query
}

export async function answerBrandSearch(
  body: unknown,
  apiKey: string | undefined,
  request: typeof fetch = fetch,
): Promise<BrandReply> {
  const query = readQuery(body)
  if (query === null) return { status: 400, body: { error: 'unreadable' } }
  if (!apiKey) return { status: 503, body: { error: 'not set up' } }
  const barcode = /^\d{8,14}$/.test(query) ? query.replace(/^0+/, '') : null
  const ask = (words: string, requireAllWords: boolean) =>
    request(SEARCH_URL, {
      method: 'POST',
      // In a header, so the key stays out of addresses and logs.
      headers: { 'content-type': 'application/json', 'x-api-key': apiKey },
      body: JSON.stringify({
        query: words,
        dataType: ['Branded'],
        requireAllWords,
        pageSize: RESULTS_ASKED,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  const productsIn = async (response: Response) => {
    const { foods } = (await response.json()) as { foods?: UsdaBrandedFood[] }
    return (Array.isArray(foods) ? foods : []).map(readBrandFood).filter((food) => food !== null)
  }
  try {
    // Labels write the same barcode with 12, 13, or 14 digits, so ask for each.
    const response = barcode
      ? await ask([12, 13, 14].map((length) => barcode.padStart(length, '0')).join(' '), false)
      : await ask(query, true)
    if (response.status === 429) return { status: 429, body: { error: 'resting' } }
    if (!response.ok) {
      console.error(`Brand search: the USDA answered ${response.status}`)
      return { status: 502, body: { error: 'unavailable' } }
    }
    let products = await productsIn(response)
    if (barcode) products = products.filter((food) => food.barcode.replace(/^0+/, '') === barcode)
    else if (products.length === 0) {
      // "Fairlife Core Power" is sold as just "Core Power", so accept most of the words.
      const looser = await ask(query, false)
      if (looser.ok) products = await productsIn(looser)
    }
    const seen = new Set<string>()
    const kept = products
      .filter((food) => {
        // The same product is often listed again each time its label changes.
        const key = food.name.toLowerCase()
        return !seen.has(key) && seen.add(key)
      })
      .slice(0, RESULTS_KEPT)
    return { status: 200, body: { foods: kept } }
  } catch (error) {
    console.error('Brand search failed:', error instanceof Error ? error.message : error)
    return { status: 502, body: { error: 'unavailable' } }
  }
}
