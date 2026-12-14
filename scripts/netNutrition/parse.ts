// Reads the HTML that the university's NetNutrition site returns and pulls out the
// parts the app needs. Nothing here touches the network, so it can be tested against
// saved copies of real responses.

import * as cheerio from 'cheerio'
import type { Nutrition } from '../../src/menuTypes.js'
import type { MoreNutrients } from '../../src/tracker/moreNutrients.js'

export type StationLink = { unitId: number; name: string }
export type MenuLink = { menuId: number; date: string; meal: string }
export type ListedItem = {
  id: number
  name: string
  category: string
  servingSize: string
  traits: string[]
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

/**
 * Finds the stations that belong to one dining hall. The site lists every hall followed
 * by its stations in one flat list, where halls and stations differ only in styling.
 */
export function parseStations(homeHtml: string, hallName: string): StationLink[] {
  const $ = cheerio.load(homeHtml)
  const stations = new Map<number, StationLink>()
  let insideHall = false
  $('a[data-unitoid]').each((_, element) => {
    const link = $(element)
    const name = link.text().trim()
    const isHall = link.hasClass('text-primary')
    if (isHall) {
      insideHall = name === hallName
    } else if (insideHall) {
      const unitId = Number(link.attr('data-unitoid'))
      // The page repeats the list for its mobile layout, so keep each station once.
      stations.set(unitId, { unitId, name })
    }
  })
  return [...stations.values()]
}

/** Turns "Tuesday, October 6, 2026" into "2026-10-06". Returns null if it is not a date. */
export function parseLongDate(text: string): string | null {
  const match = text.match(/([A-Za-z]+) (\d{1,2}), (\d{4})/)
  if (!match) return null
  const month = MONTHS.indexOf(match[1]) + 1
  if (month === 0) return null
  return `${match[3]}-${String(month).padStart(2, '0')}-${match[2].padStart(2, '0')}`
}

/** Lists every menu a station has posted: one per day and meal. */
export function parseMenuList(menuPanelHtml: string): MenuLink[] {
  const $ = cheerio.load(menuPanelHtml)
  const menus: MenuLink[] = []
  $('section.card').each((_, card) => {
    const date = parseLongDate($(card).find('header').text())
    if (!date) return
    $(card)
      .find('a.cbo_nn_menuLink')
      .each((_, element) => {
        const link = $(element)
        const idMatch = link.attr('onclick')?.match(/menuListSelectMenu\((\d+)\)/)
        if (idMatch) {
          menus.push({ menuId: Number(idMatch[1]), date, meal: link.text().trim() })
        }
      })
  })
  return menus
}

/** Lists the items on one menu, each under the category heading that precedes it. */
export function parseMenuItems(itemPanelHtml: string): ListedItem[] {
  const $ = cheerio.load(itemPanelHtml)
  const items: ListedItem[] = []
  let category = ''
  $('tr').each((_, element) => {
    const row = $(element)
    if (row.hasClass('cbo_nn_itemGroupRow')) {
      // The site labels items it has not sorted into a group with the word "None".
      const heading = row.text().trim()
      category = heading === 'None' ? 'Other' : heading
      return
    }
    const link = row.find('a.cbo_nn_itemHover')
    const idMatch = link.attr('id')?.match(/showNutrition_(\d+)/)
    if (!idMatch) return
    const traits = link
      .find('img')
      .map((_, image) => $(image).attr('title') ?? '')
      .get()
      .filter((trait) => trait !== '')
    items.push({
      id: Number(idMatch[1]),
      name: link.text().trim(),
      category,
      servingSize: row.find('td').eq(2).text().trim(),
      traits,
    })
  })
  return items
}

/**
 * Reads one amount off a nutrition label, such as the 125 in "Sodium 125mg".
 * Labels write "NA" for unknown amounts, which becomes null. They write "< 1g" for
 * trace amounts, which becomes 0.5 so it still counts for a little in totals.
 */
function readAmount(labelText: string, nutrientName: string, unit: string): number | null {
  const pattern = new RegExp(`${nutrientName}\\s*(<)?\\s*([\\d.]+)\\s*${unit}`)
  const match = labelText.match(pattern)
  if (!match) return null
  return match[1] ? 0.5 : Number(match[2])
}

/** Reads a serving's weight, such as the 31 in "Serving Size: 1/96 Slice (31g)". */
function readServingGrams(labelText: string): number | null {
  const match = labelText.match(/Serving Size:[^(]*\((\d+(?:\.\d+)?)\s*g\)/)
  return match ? Number(match[1]) : null
}

// The label gives calcium and iron as percents of the FDA's older daily values, the same
// ones its sodium and fat percents use.
const CALCIUM_MILLIGRAMS_PER_PERCENT = 1000 / 100
const IRON_MILLIGRAMS_PER_PERCENT = 18 / 100

/**
 * Reads the rest of the label. Amounts it lists as "NA" are left out. The site leaves
 * vitamins A and C blank for every dish, so they are never known.
 */
function readMore(text: string): MoreNutrients {
  const calcium = readAmount(text, 'Calcium', '%')
  const iron = readAmount(text, 'Iron', '%')
  const amounts: Record<string, number | null> = {
    transFatGrams: readAmount(text, 'Trans Fat', 'g'),
    polyunsaturatedFatGrams: readAmount(text, 'Polyunsaturated Fat', 'g'),
    monounsaturatedFatGrams: readAmount(text, 'Monounsaturated Fat', 'g'),
    cholesterolMilligrams: readAmount(text, 'Cholesterol', 'mg'),
    potassiumMilligrams: readAmount(text, 'Potassium', 'mg'),
    calciumMilligrams: calcium === null ? null : calcium * CALCIUM_MILLIGRAMS_PER_PERCENT,
    ironMilligrams: iron === null ? null : Number((iron * IRON_MILLIGRAMS_PER_PERCENT).toFixed(2)),
  }
  return Object.fromEntries(Object.entries(amounts).filter(([, amount]) => amount !== null))
}

/** Reads the nutrition facts off one item's label. Returns null if it is not a label. */
export function parseNutritionLabel(labelHtml: string): Nutrition | null {
  const $ = cheerio.load(labelHtml)
  const label = $('#nutritionLabel')
  if (label.length === 0) return null
  // The label pads its numbers with non-breaking spaces; make them ordinary spaces.
  const text = label.text().replace(/ /g, ' ')
  return {
    calories: readAmount(text, 'Calories', ''),
    proteinGrams: readAmount(text, 'Protein', 'g'),
    fiberGrams: readAmount(text, 'Dietary Fiber', 'g'),
    sugarGrams: readAmount(text, 'Sugars', 'g'),
    sodiumMilligrams: readAmount(text, 'Sodium', 'mg'),
    totalFatGrams: readAmount(text, 'Total Fat', 'g'),
    saturatedFatGrams: readAmount(text, 'Saturated Fat', 'g'),
    carbGrams: readAmount(text, 'Total Carbohydrate', 'g'),
    servingGrams: readServingGrams(text),
    more: readMore(text),
  }
}
