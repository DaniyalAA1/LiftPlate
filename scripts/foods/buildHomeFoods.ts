// Builds the home staples the Home planner cooks with (src/home/data/homeFoods.json), from the
// USDA foods already in the app's database (src/foods/data/usdaFoods.json), so every number
// comes from the same public data as food search. Run it after the database changes:
//   npx tsx scripts/foods/buildHomeFoods.ts

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { CORE_KEYS, unpackAmounts, type AmountKey } from '../../src/foods/foodAmounts.ts'
import { HOME_STAPLES } from '../../src/home/homeStaples.ts'

type PackedUsda = [string, string, [string, number][], (number | null)[]]

const data = path.resolve(import.meta.dirname, '../../src')
const usda = JSON.parse(readFileSync(path.join(data, 'foods/data/usdaFoods.json'), 'utf8')) as {
  foods: PackedUsda[]
}
const byId = new Map(usda.foods.map((food) => [food[0], food]))

const foods = Object.fromEntries(
  HOME_STAPLES.map((staple) => {
    const found = byId.get(staple.usdaId)
    if (!found) throw new Error(`No USDA food ${staple.usdaId} for ${staple.name}`)
    const per100 = unpackAmounts(found[3])
    // The numbers for one portion, to three significant figures.
    const amounts = Object.fromEntries(
      Object.entries(per100).map(([key, amount]) => [
        key,
        Number(((amount * staple.grams) / 100).toPrecision(3)),
      ]),
    ) as Record<AmountKey, number>
    // A core number USDA leaves blank (tofu has no sugar figure) is 0 for a whole food, so a
    // meal of these staples always carries every core number and adds up with the day's.
    for (const key of CORE_KEYS) amounts[key] ??= 0
    // Added sugar, as the rest of the app counts it (src/foods/addedSugar.ts): all of a
    // sweetened food's sugar, none of a whole food's or plain dairy's.
    amounts.addedSugarGrams = staple.sugarAdded ? (amounts.sugarGrams ?? 0) : 0
    return [staple.key, { usdaName: found[1], amounts }]
  }),
)

writeFileSync(path.join(data, 'home/data/homeFoods.json'), `${JSON.stringify(foods, null, 1)}\n`)
console.log(`${Object.keys(foods).length} home staples`)
