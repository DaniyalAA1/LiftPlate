// Chipotle meals added up from what goes in them, with the numbers on Chipotle's own US
// nutrition sheet (STNDRD, July 2022):
// https://www.chipotle.com/content/dam/chipotle/menu/nutrition/paper-menu-standard-no-pricing120221-us.pdf

import { addAmounts, scaleAmounts, type FoodAmounts } from './foodAmounts.ts'
import type { FoundFood } from './foundFood.ts'

export const CHIPOTLE_NOTE = 'Chipotle’s own nutrition sheet (July 2022)'

export type Ingredient = {
  id: string
  name: string
  portion: string
  amounts: FoodAmounts
  /** Words that mean this ingredient when the student types them. */
  words: RegExp
  group: 'base' | 'protein' | 'rice' | 'beans' | 'topping' | 'side'
}

// Calories, fat, saturated fat, trans fat, cholesterol, sodium, carbs, fiber, sugar, protein:
// the order of the sheet's columns. "<1" is written as 0.5.
type Row = [number, number, number, number, number, number, number, number, number, number]

function ingredient(
  id: string,
  name: string,
  portion: string,
  group: Ingredient['group'],
  words: RegExp,
  row: Row,
): Ingredient {
  const [calories, fat, saturated, trans, cholesterol, sodium, carbs, fiber, sugar, protein] = row
  return {
    id,
    name,
    portion,
    group,
    words,
    amounts: {
      calories,
      proteinGrams: protein,
      carbGrams: carbs,
      fatGrams: fat,
      fiberGrams: fiber,
      sugarGrams: sugar,
      saturatedFatGrams: saturated,
      sodiumMilligrams: sodium,
      transFatGrams: trans,
      cholesterolMilligrams: cholesterol,
    },
  }
}

export const INGREDIENTS: Ingredient[] = [
  ingredient(
    'tortilla',
    'Flour tortilla (burrito)',
    '1',
    'base',
    /burrito(?! bowl)/,
    [320, 9, 0.5, 0, 0, 600, 50, 3, 0, 8],
  ),
  ingredient(
    'softTaco',
    'Soft flour tortilla (taco)',
    '1',
    'base',
    /soft|taco/,
    [80, 2.5, 0, 0, 0, 160, 13, 0.5, 0, 2],
  ),
  ingredient(
    'crispyTaco',
    'Crispy corn tortilla',
    '1',
    'base',
    /crispy|hard/,
    [70, 3, 0, 0, 0, 0, 10, 1, 0, 1],
  ),
  ingredient(
    'supergreens',
    'Supergreens salad mix',
    '3 oz',
    'base',
    /salad|greens/,
    [15, 0, 0, 0, 0, 15, 3, 2, 1, 1],
  ),
  ingredient(
    'chicken',
    'Chicken',
    '4 oz',
    'protein',
    /chicken|pollo/,
    [180, 7, 3, 0, 125, 310, 0, 0, 0, 32],
  ),
  ingredient(
    'steak',
    'Steak',
    '4 oz',
    'protein',
    /steak|beef/,
    [150, 6, 2.5, 0, 80, 330, 1, 1, 0, 21],
  ),
  ingredient(
    'barbacoa',
    'Barbacoa',
    '4 oz',
    'protein',
    /barbacoa/,
    [170, 7, 2.5, 0, 65, 530, 2, 1, 0, 24],
  ),
  ingredient(
    'carnitas',
    'Carnitas',
    '4 oz',
    'protein',
    /carnitas|pork/,
    [210, 12, 7, 0, 65, 450, 0, 0, 0, 23],
  ),
  ingredient(
    'sofritas',
    'Sofritas',
    '4 oz',
    'protein',
    /sofrita|tofu/,
    [150, 10, 1.5, 0, 0, 560, 9, 3, 5, 8],
  ),
  ingredient(
    'whiteRice',
    'Cilantro-lime white rice',
    '4 oz',
    'rice',
    /white rice|\brice/,
    [210, 4, 0.5, 0, 0, 350, 40, 1, 0, 4],
  ),
  ingredient(
    'brownRice',
    'Cilantro-lime brown rice',
    '4 oz',
    'rice',
    /brown rice/,
    [210, 6, 1, 0, 0, 190, 36, 2, 0, 4],
  ),
  ingredient(
    'blackBeans',
    'Black beans',
    '4 oz',
    'beans',
    /black bean|\bbeans?/,
    [130, 1.5, 0, 0, 0, 210, 22, 7, 2, 8],
  ),
  ingredient(
    'pintoBeans',
    'Pinto beans',
    '4 oz',
    'beans',
    /pinto/,
    [130, 1.5, 0, 0, 0, 210, 21, 8, 1, 8],
  ),
  ingredient(
    'fajita',
    'Fajita vegetables',
    '2 oz',
    'topping',
    /fajita|veggies|peppers/,
    [20, 0, 0, 0, 0, 150, 5, 1, 2, 1],
  ),
  ingredient(
    'tomatoSalsa',
    'Fresh tomato salsa',
    '4 oz',
    'topping',
    /pico|tomato salsa|mild salsa|\bsalsa/,
    [25, 0, 0, 0, 0, 550, 4, 1, 1, 0],
  ),
  ingredient(
    'cornSalsa',
    'Roasted chili-corn salsa',
    '4 oz',
    'topping',
    /corn/,
    [80, 1.5, 0, 0, 0, 330, 16, 3, 4, 3],
  ),
  ingredient(
    'greenSalsa',
    'Tomatillo-green chili salsa',
    '2 fl oz',
    'topping',
    /green (chili )?salsa|medium salsa/,
    [15, 0, 0, 0, 0, 260, 4, 0, 2, 0],
  ),
  ingredient(
    'redSalsa',
    'Tomatillo-red chili salsa',
    '2 fl oz',
    'topping',
    /red (chili )?salsa|hot salsa/,
    [30, 0, 0, 0, 0, 500, 4, 1, 0, 0],
  ),
  ingredient('cheese', 'Cheese', '1 oz', 'topping', /cheese/, [110, 8, 5, 0, 30, 190, 1, 0, 0, 6]),
  ingredient(
    'sourCream',
    'Sour cream',
    '2 oz',
    'topping',
    /sour cream/,
    [110, 9, 7, 0, 40, 30, 2, 0, 2, 2],
  ),
  ingredient(
    'guacamole',
    'Guacamole',
    '4 oz',
    'topping',
    /guac/,
    [230, 22, 3.5, 0, 0, 370, 8, 6, 1, 2],
  ),
  ingredient(
    'queso',
    'Queso blanco',
    '2 oz',
    'topping',
    /queso/,
    [120, 9, 6, 0, 30, 250, 4, 0, 1, 5],
  ),
  ingredient(
    'lettuce',
    'Romaine lettuce',
    '1 oz',
    'topping',
    /lettuce|romaine/,
    [5, 0, 0, 0, 0, 0, 1, 1, 0, 0],
  ),
  ingredient(
    'vinaigrette',
    'Chipotle-honey vinaigrette',
    '2 fl oz',
    'topping',
    /vinaigrette|dressing/,
    [220, 16, 2.5, 0, 0, 850, 18, 1, 12, 1],
  ),
  ingredient(
    'chips',
    'Chips (regular bag)',
    '4 oz',
    'side',
    /chips/,
    [540, 25, 3.5, 0, 0, 390, 73, 7, 1, 7],
  ),
]

const byId = new Map(INGREDIENTS.map((item) => [item.id, item]))

/** How many portions of each ingredient a meal has, by ingredient id. */
export type Build = Record<string, number>

export type ChipotleMeal = { name: string; build: Build }

const USUAL_FILLING: Build = { whiteRice: 1, blackBeans: 1, tomatoSalsa: 1, cheese: 1 }

/** Whether the student is asking about Chipotle the restaurant. */
export function mentionsChipotle(query: string): boolean {
  return /\bchipotle\b/i.test(query)
}

/** The ingredient the words name, but not after "no" or "without". */
function wanted(text: string, item: Ingredient): 'yes' | 'no' | 'unsaid' {
  const match = item.words.exec(text)
  if (!match) return 'unsaid'
  return /\b(no|without|hold the)\s+((white|brown|black|pinto|sour|fresh)\s+)?$/.test(
    text.slice(0, match.index),
  )
    ? 'no'
    : 'yes'
}

/**
 * Turns "chipotle chicken burrito with guac, no rice" into its ingredients, starting from
 * the usual filling. The student can change every one before logging.
 */
export function chipotleMeal(query: string): ChipotleMeal {
  const text = query.toLowerCase()
  const said = (id: string) => wanted(text, byId.get(id)!)
  const sideOnly = !/burrito|bowl|taco|salad/.test(text) && said('chips') === 'yes'
  if (sideOnly) {
    const dip = (['guacamole', 'queso', 'tomatoSalsa'] as const).filter((id) => said(id) === 'yes')
    // A side of queso is twice what goes in a burrito.
    const build: Build = { chips: 1 }
    for (const id of dip) build[id] = id === 'queso' ? 2 : 1
    return {
      name: ['Chipotle chips', ...dip.map((id) => byId.get(id)!.name.toLowerCase())].join(' & '),
      build,
    }
  }

  const kind = /taco/.test(text)
    ? 'tacos'
    : /salad/.test(text)
      ? 'salad'
      : /bowl/.test(text)
        ? 'bowl'
        : 'burrito'
  const build: Build = {}
  if (kind === 'burrito') build.tortilla = 1
  if (kind === 'salad') build.supergreens = 1
  if (kind === 'tacos') build[said('crispyTaco') === 'yes' ? 'crispyTaco' : 'softTaco'] = 3
  const proteins = INGREDIENTS.filter(
    (item) => item.group === 'protein' && wanted(text, item) === 'yes',
  )
  const veggie = /veggie|vegetarian|vegan/.test(text) && proteins.length === 0
  const chosen = veggie ? [] : proteins.length > 0 ? proteins : [byId.get('chicken')!]
  for (const item of chosen) build[item.id] = /double/.test(text) ? 2 : 1
  if (veggie) Object.assign(build, { guacamole: 1, fajita: 1 })

  // Tacos and salads leave out the rice; tacos the beans too.
  for (const [id, count] of Object.entries(USUAL_FILLING)) {
    if (id === 'whiteRice' && (kind === 'tacos' || kind === 'salad')) continue
    if (id === 'blackBeans' && kind === 'tacos') continue
    build[id] = count
  }
  if (said('brownRice') === 'yes') {
    delete build.whiteRice
    build.brownRice = 1
  }
  if (said('pintoBeans') === 'yes') {
    delete build.blackBeans
    build.pintoBeans = 1
  }
  const otherSalsa = (['cornSalsa', 'greenSalsa', 'redSalsa'] as const).filter(
    (id) => said(id) === 'yes',
  )
  if (otherSalsa.length > 0) delete build.tomatoSalsa
  for (const item of INGREDIENTS) {
    const answer = wanted(text, item)
    if (answer === 'no') {
      for (const other of INGREDIENTS)
        if (other === item || (other.group === item.group && /rice|beans/.test(item.group)))
          delete build[other.id]
    } else if (
      answer === 'yes' &&
      (item.group === 'topping' || item.group === 'side') &&
      !(item.id === 'tomatoSalsa' && otherSalsa.length > 0) &&
      !(item.id === 'fajita' && /veggies?\s+(burrito|bowl|taco|salad)/.test(text))
    )
      build[item.id] = 1
  }
  if (veggie) build.fajita = 1
  const filling = veggie ? 'veggie' : chosen.map((item) => item.name.toLowerCase()).join(' & ')
  return { name: `Chipotle ${filling} ${kind}`, build }
}

/** The USDA's version of the meal, for the vitamins and minerals Chipotle does not publish. */
function similarPlainFood(build: Build): string {
  const has = (...ids: string[]) => ids.some((id) => (build[id] ?? 0) > 0)
  if (has('chips') && !has('chicken', 'steak', 'barbacoa', 'carnitas', 'sofritas'))
    return 'Tortilla chips, plain'
  const meat = has('chicken') ? 'chicken, ' : has('steak', 'barbacoa', 'carnitas') ? 'beef, ' : ''
  if (has('tortilla', 'softTaco', 'crispyTaco'))
    return `Burrito, ${meat}with beans and rice, cheese`
  if (meat === '') return 'Burrito bowl, with beans'
  return `Burrito bowl, ${meat === 'beef, ' ? 'beef or pork, ' : meat}with beans and rice`
}

/** A Chipotle meal as a food, with its numbers added up. Null when nothing is in it. */
export function chipotleFood(meal: ChipotleMeal): FoundFood | null {
  const parts = INGREDIENTS.filter((item) => (meal.build[item.id] ?? 0) > 0)
  if (parts.length === 0) return null
  return {
    id: 'chipotle',
    name: meal.name,
    source: 'restaurant',
    sourceNote: CHIPOTLE_NOTE,
    portions: [{ label: '1 meal', factor: 1 }],
    amounts: addAmounts(parts.map((item) => scaleAmounts(item.amounts, meal.build[item.id]))),
    like: similarPlainFood(meal.build),
  }
}
