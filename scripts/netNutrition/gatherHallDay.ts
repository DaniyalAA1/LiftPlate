// Gathers one day of a dining hall's menu, with nutrition for every item, from the
// university's NetNutrition site. Used by the command-line script and by the daily
// refresh job, so both produce the same data.

// Imports here name files as ".js" although the files are ".ts". Vercel compiles this
// code to JavaScript for the daily job, and the names must match the compiled files.
import type { DiningHall } from '../../src/diningHalls.js'
import type { HallDayMenu, Meal, MenuItem, Station } from '../../src/menuTypes.js'
import { fetchHallHours } from '../hallHours/hallHours.js'
import { NetNutritionSession } from './client.js'
import { withEstimates } from './estimates.js'
import { parseMenuItems, parseMenuList, parseNutritionLabel, parseStations } from './parse.js'

// The site files the salad bar, deli bar, and other self-serve bars under one station
// with this name, and lists each bar where other stations list their meals.
const SELF_SERVE_STATION_NAME = 'Build Your Own'

// Meals appear in the order a day runs, whatever order the stations list them in.
const MEAL_ORDER = ['Breakfast', 'Lunch', 'Dinner']
function mealPosition(mealName: string): number {
  const position = MEAL_ORDER.indexOf(mealName)
  return position === -1 ? MEAL_ORDER.length : position
}

/** Campus runs on Central time, so "today" is the date there, not on the machine running this. */
export function todayOnCampus(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date())
}

/**
 * Gathers one hall's menu for one day, given as YYYY-MM-DD, with what labels leave out
 * estimated (see src/foods/menuEstimates.ts). Takes about a minute.
 */
export async function gatherHallDay(hall: DiningHall, date: string): Promise<HallDayMenu> {
  const session = new NetNutritionSession()
  const stations = parseStations(await session.open(), hall.siteName)
  if (stations.length === 0) {
    throw new Error(`Could not find any stations for ${hall.siteName}`)
  }

  const mealsByName = new Map<string, Meal>()
  const selfServeBars: Station[] = []
  for (const station of stations) {
    const menus = parseMenuList(await session.selectStation(station.unitId))
    for (const menu of menus.filter((candidate) => candidate.date === date)) {
      const listedItems = parseMenuItems(await session.selectMenu(menu.menuId))
      const items: MenuItem[] = []
      for (const listedItem of listedItems) {
        const nutrition = parseNutritionLabel(await session.nutritionLabel(listedItem.id))
        items.push({ ...listedItem, nutrition })
      }
      console.log(`${hall.shortName} ${menu.meal}: ${station.name} (${items.length} items)`)
      if (items.length === 0) continue
      if (station.name === SELF_SERVE_STATION_NAME) {
        selfServeBars.push({ name: menu.meal, items })
        continue
      }
      const meal = mealsByName.get(menu.meal) ?? { name: menu.meal, stations: [] }
      meal.stations.push({ name: station.name, items })
      mealsByName.set(menu.meal, meal)
    }
  }

  const meals = [...mealsByName.values()].sort(
    (first, second) => mealPosition(first.name) - mealPosition(second.name),
  )
  const hours = await fetchHallHours(hall.hoursId, date)
  return withEstimates({
    hall: hall.shortName,
    date,
    gatheredAt: new Date().toISOString(),
    meals,
    selfServeBars,
    hours,
  })
}

/** Counts every item in a day's menu, across meals and self-serve bars. */
export function countItems(menu: HallDayMenu): number {
  return [...menu.meals.flatMap((meal) => meal.stations), ...menu.selfServeBars].reduce(
    (total, station) => total + station.items.length,
    0,
  )
}
