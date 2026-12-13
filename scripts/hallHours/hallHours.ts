// Reads each dining hall's meal hours from the university's hours page, which lists a
// week of hours for every hall in one table: the hall's number, the date, the meal, and
// 24-hour start and end times. It lists the hall only, not each station.

import * as cheerio from 'cheerio'
import type { MealHours } from '../../src/menuTypes.js'

export const HOURS_PAGE = 'https://web.housing.illinois.edu/diningmenus'

const TIME = /^\d{1,2}:\d{2}$/

/** "7:00" as "07:00", so times sort and compare as text. */
function padTime(time: string): string {
  return time.padStart(5, '0')
}

/** One hall's meals on one date, from the hours page's HTML, earliest first. */
export function parseHallHours(html: string, hoursId: string, date: string): MealHours[] {
  const $ = cheerio.load(html)
  const hours: MealHours[] = []
  $('tr').each((_, row) => {
    const cells = $(row)
      .find('td')
      .map((_, cell) => $(cell).text().trim())
      .get()
    // Hall number, date, weekday, meal, start, end, then the same times in 12-hour form.
    if (cells.length < 6) return
    const [id, rowDate, , meal, start, end] = cells
    if (id !== hoursId || rowDate !== date || meal === '') return
    if (!TIME.test(start) || !TIME.test(end)) return
    hours.push({ meal, start: padTime(start), end: padTime(end) })
  })
  return hours.sort((first, second) => first.start.localeCompare(second.start))
}

/**
 * Fetches one hall's hours for a date. Hours are an extra, so a failure returns an empty
 * list rather than stopping the menu from being saved.
 */
export async function fetchHallHours(hoursId: string, date: string): Promise<MealHours[]> {
  try {
    const response = await fetch(HOURS_PAGE)
    if (!response.ok) throw new Error(`The hours page answered ${response.status}`)
    return parseHallHours(await response.text(), hoursId, date)
  } catch (error) {
    console.error('Could not read the dining hours', error)
    return []
  }
}
