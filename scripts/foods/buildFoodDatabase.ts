// Builds the food database the app searches, from free public data:
//   - USDA FoodData Central: SR Legacy (April 2018) and FNDDS (October 2024), public domain,
//     https://fdc.nal.usda.gov/download-datasets
//   - MenuStat (2018), chain restaurants' published nutrition, from NYC Open Data,
//     https://data.cityofnewyork.us/d/qgc5-ecnb
// Usage: npx tsx scripts/foods/buildFoodDatabase.ts <folder>
// The folder holds srLegacy.json, survey.json, and menustat2018.json. The README says
// how to download them. The results are committed, so this only runs to update them.

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { packAmounts, usdaAmounts, type FoodAmounts } from '../../src/foods/foodAmounts.ts'

type UsdaPortion = {
  portionDescription?: string
  amount?: number
  modifier?: string
  gramWeight: number
  sequenceNumber: number
}
type UsdaFood = {
  fdcId: number
  foodCode?: string
  description: string
  foodNutrients: { nutrient: { number: string }; amount?: number }[]
  foodPortions?: UsdaPortion[]
}
type MenuStatItem = Record<string, string | undefined>

const MAX_PORTIONS = 6
const UNKNOWN_PORTION = 'Quantity not specified'
// Chipotle has its own, newer sheet in src/foods/chipotle.ts.
const LEFT_OUT_RESTAURANTS = ['Chipotle']

// Typical foods behind the one-tap sizes and usual snacks, by FNDDS code. Where there are
// several, their nutrients per calorie are averaged.
const TYPICAL_FOODS: Record<string, string[]> = {
  'Small snack': ['63107010', '63101000', '53710900'],
  'Medium snack': ['71200010', '51180010', '92410310'],
  'Large snack': ['27540050', '11553110'],
  'Meal out': ['58102540', '27510155', '71401030'],
  greekYogurt: ['11434020'],
  fruit: ['63101000', '63107010'],
  proteinBar: ['53720610'],
  nuts: ['42110000'],
  chips: ['71200010'],
  sweets: ['53206000'],
  granola: ['53710900'],
  other: ['63107010', '53710900', '71200010'],
}

const folder = process.argv[2]
if (!folder) throw new Error('Give the folder with the downloaded files.')
const read = (name: string) => JSON.parse(readFileSync(path.join(folder, name), 'utf8'))

/** "Yogurt, Greek, NS as to type of milk, plain" reads better without the survey's notes. */
function readableName(description: string): string {
  return description
    .replace(/,? NFS\b/g, '')
    .replace(/,? NS as to [^,()]*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function portionsOf(food: UsdaFood): [string, number][] {
  const portions = [...(food.foodPortions ?? [])]
    .sort((first, second) => first.sequenceNumber - second.sequenceNumber)
    .map((portion): [string, number] => [
      portion.portionDescription ?? `${portion.amount ?? 1} ${portion.modifier ?? ''}`.trim(),
      portion.gramWeight,
    ])
    .filter(([label, grams]) => label !== '' && !label.startsWith('Guideline') && grams > 0)
  // What the USDA counts when someone does not say how much: the usual amount, so first.
  const usual = portions.find(([label]) => label === UNKNOWN_PORTION)
  const named = portions.filter(([label]) => label !== UNKNOWN_PORTION)
  const same = usual && named.find(([, grams]) => grams === usual[1])
  const ordered = same
    ? [same, ...named.filter((portion) => portion !== same)]
    : usual
      ? [['usual amount', usual[1]] as [string, number], ...named]
      : named
  const seen = new Set<string>()
  return ordered.filter(([label]) => !seen.has(label) && seen.add(label)).slice(0, MAX_PORTIONS)
}

function amountsOf(food: UsdaFood): FoodAmounts | null {
  const byNumber = new Map<string, number>()
  for (const { nutrient, amount } of food.foodNutrients)
    if (amount !== undefined) byNumber.set(nutrient.number, amount)
  return usdaAmounts(byNumber)
}

// The survey's foods are as eaten, so they come first and win when a name repeats.
const survey: UsdaFood[] = read('survey.json').SurveyFoods
const legacy: UsdaFood[] = read('srLegacy.json').SRLegacyFoods
const usdaFoods: unknown[] = []
const names = new Set<string>()
for (const [foods, dataset] of [
  [survey, 's'],
  [legacy, 'l'],
] as const) {
  for (const food of foods) {
    const amounts = amountsOf(food)
    if (amounts === null) continue
    let name = readableName(food.description)
    if (names.has(name.toLowerCase())) name = food.description
    if (names.has(name.toLowerCase())) continue
    names.add(name.toLowerCase())
    usdaFoods.push([`${dataset}${food.fdcId}`, name, portionsOf(food), packAmounts(amounts)])
  }
}

const numberOf = (text: string | undefined) => {
  const number = Number(text)
  return text === undefined || !Number.isFinite(number) || number < 0 ? undefined : number
}
const restaurants: string[] = []
const restaurantFoods: unknown[] = []
for (const item of read('menustat2018.json') as MenuStatItem[]) {
  const calories = numberOf(item.calories)
  const restaurant = item.restaurant ?? ''
  if (calories === undefined || LEFT_OUT_RESTAURANTS.includes(restaurant)) continue
  if (!restaurants.includes(restaurant)) restaurants.push(restaurant)
  const amounts: Record<string, number | undefined> = {
    calories,
    proteinGrams: numberOf(item.protein),
    carbGrams: numberOf(item.carbohydrates),
    fatGrams: numberOf(item.total_fat),
    fiberGrams: numberOf(item.dietary_fiber),
    sugarGrams: numberOf(item.sugar),
    saturatedFatGrams: numberOf(item.saturated_fat),
    sodiumMilligrams: numberOf(item.sodium),
    transFatGrams: numberOf(item.trans_fat),
    cholesterolMilligrams: numberOf(item.cholesterol),
    potassiumMilligrams: numberOf(item.potassium),
  }
  const serving =
    item.serving_size_household ??
    (item.serving_size ? `${item.serving_size} ${item.serving_size_unit ?? ''}`.trim() : '')
  restaurantFoods.push([
    `m${item.menu_item_id}`,
    restaurants.indexOf(restaurant),
    (item.item_name ?? '').replace(/\s+/g, ' ').trim(),
    serving,
    packAmounts(amounts as FoodAmounts),
  ])
}

const surveyByCode = new Map(survey.map((food) => [food.foodCode, food]))
const typical = Object.fromEntries(
  Object.entries(TYPICAL_FOODS).map(([name, codes]) => {
    const perCalorie = codes.map((code) => {
      const amounts = amountsOf(surveyByCode.get(code)!)!
      return Object.fromEntries(
        Object.entries(amounts).map(([key, amount]) => [key, amount / amounts.calories]),
      )
    })
    const keys = Object.keys(perCalorie[0])
    return [
      name,
      Object.fromEntries(
        keys.map((key) => {
          const average =
            perCalorie.reduce((sum, food) => sum + (food[key] ?? 0), 0) / perCalorie.length
          // For 100 calories, which reads better than for one.
          return [key, Number((average * 100).toPrecision(3))]
        }),
      ),
    ]
  }),
)

const data = path.resolve(import.meta.dirname, '../../src/foods/data')
writeFileSync(path.join(data, 'usdaFoods.json'), JSON.stringify({ foods: usdaFoods }))
writeFileSync(
  path.join(data, 'restaurantFoods.json'),
  JSON.stringify({ year: 2018, restaurants, foods: restaurantFoods }),
)
writeFileSync(path.join(data, 'typicalFoods.json'), `${JSON.stringify(typical, null, 2)}\n`)
console.log(`${usdaFoods.length} USDA foods, ${restaurantFoods.length} restaurant items`)
