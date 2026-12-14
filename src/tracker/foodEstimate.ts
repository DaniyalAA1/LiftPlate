// "Describe it": the student types any food (a restaurant meal, a store-bought snack, a
// food-truck burrito) and a free AI service estimates its nutrition. Used by both the app
// and the server function, so it imports nothing from the browser.

// The same caps as the food log (nutrients.ts), kept here so the server function needs no
// app files.
const MAX_NUTRIENT_GRAMS = 300
const MAX_SODIUM_MILLIGRAMS = 20000
export const MAX_DESCRIPTION_LENGTH = 300
export const MAX_ESTIMATE_CALORIES = 3000
const MAX_NAME_LENGTH = 60
const MAX_NOTE_LENGTH = 240

export type FoodEstimate = {
  /** A short name for the log, such as "Chipotle chicken burrito bowl". */
  name: string
  /** The amount the numbers are for, such as "1 bottle (14 fl oz)". */
  amount: string
  calories: number
  proteinGrams: number
  carbGrams: number
  fatGrams: number
  fiberGrams: number
  sugarGrams: number
  saturatedFatGrams: number
  sodiumMilligrams: number
  /** "label" when the AI knows the brand's or restaurant's published numbers. */
  source: 'label' | 'estimate'
  confidence: 'high' | 'medium' | 'low'
  /** One short line on what was assumed, such as "Assumed white rice and a full scoop". */
  note: string
  /** A plain generic food it is closest to, for the vitamins and minerals. */
  similarFood: string
}

export const ESTIMATE_INSTRUCTIONS = `You estimate the nutrition of one food or meal a college student describes, so they can log it. It may be from a restaurant chain, a local restaurant, a bar, a grocery store, a packaged brand, or homemade.

- If it is a packaged product or a chain restaurant item whose published nutrition you know (for example Fairlife Core Power, Chobani Zero Sugar, Chipotle, Starbucks), use those published numbers and set "source" to "label".
- Otherwise estimate a typical portion as served in the US, set "source" to "estimate", and say in "note" what you assumed (portion, cooking, sides).
- Grams next to a protein drink, bar, or yogurt ("Core Power 26g") mean its protein, not its size.
- If the student gives an amount (2 slices, a large, half), use it. If several items are listed, give the total for all of them.
- "confidence": "high" for published numbers, "medium" for a common dish, "low" when the description is vague.
- "similarFood": the closest plain food in a general food table, without brands, such as "burrito, chicken, with beans and rice" or "milk, chocolate".
- Sugar is total sugars. Sodium is in milligrams. Every number is for the whole amount eaten.

Reply with only this JSON object and nothing else:
{"name": "short name, at most 60 characters", "amount": "what the numbers are for", "calories": 0, "proteinGrams": 0, "carbGrams": 0, "fatGrams": 0, "fiberGrams": 0, "sugarGrams": 0, "saturatedFatGrams": 0, "sodiumMilligrams": 0, "source": "label or estimate", "confidence": "high, medium, or low", "note": "one short sentence", "similarFood": "plain food name"}

If the text is not a food or drink, reply with {"error": "not food"}.`

function amountIn(value: unknown, max: number): number | null {
  const number = typeof value === 'string' ? Number(value) : value
  return typeof number === 'number' && Number.isFinite(number) && number >= 0 && number <= max
    ? Math.round(number * 10) / 10
    : null
}

function shortText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max).trim() : ''
}

/**
 * Reads the AI's reply: the first JSON object in it, with every number in a sensible
 * range. Null when it is not food, or the reply cannot be trusted.
 */
export function readEstimate(reply: string): FoodEstimate | null {
  const start = reply.indexOf('{')
  const end = reply.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  let data: Record<string, unknown>
  try {
    data = JSON.parse(reply.slice(start, end + 1)) as Record<string, unknown>
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null || 'error' in data) return null
  const calories = amountIn(data.calories, MAX_ESTIMATE_CALORIES)
  const grams = (key: string) => amountIn(data[key], MAX_NUTRIENT_GRAMS)
  const proteinGrams = grams('proteinGrams')
  const carbGrams = grams('carbGrams')
  const fatGrams = grams('fatGrams')
  const fiberGrams = grams('fiberGrams')
  const sugarGrams = grams('sugarGrams')
  const saturatedFatGrams = grams('saturatedFatGrams')
  const sodiumMilligrams = amountIn(data.sodiumMilligrams, MAX_SODIUM_MILLIGRAMS)
  const name = shortText(data.name, MAX_NAME_LENGTH)
  if (
    calories === null ||
    name === '' ||
    proteinGrams === null ||
    carbGrams === null ||
    fatGrams === null ||
    fiberGrams === null ||
    sugarGrams === null ||
    saturatedFatGrams === null ||
    sodiumMilligrams === null
  )
    return null
  return {
    name,
    amount: shortText(data.amount, MAX_NAME_LENGTH),
    calories: Math.round(calories),
    proteinGrams,
    carbGrams,
    fatGrams,
    fiberGrams,
    sugarGrams,
    saturatedFatGrams,
    sodiumMilligrams: Math.round(sodiumMilligrams),
    source: data.source === 'label' ? 'label' : 'estimate',
    confidence:
      data.confidence === 'high' || data.confidence === 'low' ? data.confidence : 'medium',
    note: shortText(data.note, MAX_NOTE_LENGTH),
    similarFood: shortText(data.similarFood, MAX_NAME_LENGTH),
  }
}

/** The description if it is sensible to send, or null. */
export function readDescription(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null
  const { description } = body as Record<string, unknown>
  if (typeof description !== 'string') return null
  const trimmed = description.trim()
  return trimmed === '' || trimmed.length > MAX_DESCRIPTION_LENGTH ? null : trimmed
}
