// Small decisions about how menu data is shown, kept apart from the screen so they
// can be tested on their own.

import type { Meal } from './menuTypes.ts'

const DINNER_STARTS_AT_HOUR = 15
const LUNCH_STARTS_AT_HOUR = 10

/** The current date and hour on campus, which runs on Central time. */
export function campusClock(now: Date): { date: string; hour: number; minutes: number } {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(now)
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now)
  const part = (type: string) => Number(parts.find((entry) => entry.type === type)?.value ?? 0)
  const hour = part('hour')
  // Minutes after midnight, for comparing with dining hours.
  return { date, hour, minutes: hour * 60 + part('minute') }
}

/**
 * Picks the meal to show first: the one being served now or coming up next.
 * Falls back to the first meal listed when the expected one is not on the menu.
 */
export function pickDefaultMealName(meals: Meal[], hour: number): string | null {
  if (meals.length === 0) return null
  let expected = 'Breakfast'
  if (hour >= DINNER_STARTS_AT_HOUR) expected = 'Dinner'
  else if (hour >= LUNCH_STARTS_AT_HOUR) expected = 'Lunch'
  const match = meals.find((meal) => meal.name === expected)
  return (match ?? meals[0]).name
}

/** Shows an amount with its unit, or a dash when the dining label did not list it. */
export function formatAmount(amount: number | null, unit: string): string {
  if (amount === null) return '–'
  // Rounding would turn a trace amount into a misleading 0 or 1.
  if (amount > 0 && amount < 1) return `<1${unit}`
  return `${Math.round(amount)}${unit}`
}

/** Turns "2026-10-06" into "Tuesday, October 6". */
export function formatMenuDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

/**
 * When a menu was gathered, in campus time: "Updated 5:39 AM" if on the menu's own day,
 * or "Updated Sunday, 6:02 AM" for a menu gathered on an earlier day.
 */
export function formatGatheredAt(gatheredAt: string, menuDate: string): string {
  const gathered = new Date(gatheredAt)
  if (Number.isNaN(gathered.getTime())) return ''
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    hour: 'numeric',
    minute: '2-digit',
  }).format(gathered)
  if (campusClock(gathered).date === menuDate) return `Updated ${time}`
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    weekday: 'long',
  }).format(gathered)
  return `Updated ${weekday}, ${time}`
}
