// When a meal is served, and how much time is left to get food, from the hours the
// university posts and what Daniyal knows about when the hall is cleared.

import type { MealHours } from '../menuTypes.ts'

export type DayKind = 'weekday' | 'weekend'

/** Saturday and Sunday run on different hours, and lines differ too. */
export function dayKind(date: string): DayKind {
  const [year, month, day] = date.split('-').map(Number)
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return weekday === 0 || weekday === 6 ? 'weekend' : 'weekday'
}

/**
 * How long after food stops students are asked to leave, by hall and meal. At ISR,
 * lunch ends at 2:00 and the hall is cleared at 2:20, dinner at 8:00 and 8:15 (Daniyal,
 * 2026-12-05). Breakfast and the other halls are not known, so none is shown.
 */
const CLEAR_OUT_MINUTES: Record<string, Record<string, number>> = {
  ISR: { Lunch: 20, Dinner: 15 },
}

/** "14:00" as minutes after midnight. */
export function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

/** Minutes after midnight as "2:00 PM". */
export function formatClock(minutes: number): string {
  const hours = Math.floor(minutes / 60) % 24
  const rest = String(minutes % 60).padStart(2, '0')
  const suffix = hours >= 12 ? 'PM' : 'AM'
  return `${hours % 12 === 0 ? 12 : hours % 12}:${rest} ${suffix}`
}

/**
 * The hours for a meal on the menu. The page may name it differently: ISR's weekend
 * "Breakfast" is listed as "Continental Breakfast".
 */
export function hoursForMeal(hours: MealHours[] | undefined, mealName: string): MealHours | null {
  if (hours === undefined) return null
  return (
    hours.find((entry) => entry.meal === mealName) ??
    hours.find((entry) => entry.meal.endsWith(` ${mealName}`)) ??
    null
  )
}

export type MealTiming =
  /** The hours page did not list this meal. */
  | { status: 'unknown' }
  | { status: 'before'; opensAt: number; endsAt: number; minutesUntilOpen: number }
  | {
      status: 'open'
      endsAt: number
      /** Minutes left to get food. */
      minutesLeft: number
      /** When everyone has to leave, if known. */
      clearOutAt: number | null
    }
  | { status: 'ended'; endsAt: number }

/** Where a meal stands at this time of day (minutes after midnight, campus time). */
export function mealTiming(
  hours: MealHours[] | undefined,
  hallName: string,
  mealName: string,
  nowMinutes: number,
): MealTiming {
  const entry = hoursForMeal(hours, mealName)
  if (entry === null) return { status: 'unknown' }
  const opensAt = minutesOf(entry.start)
  const endsAt = minutesOf(entry.end)
  if (nowMinutes < opensAt) {
    return { status: 'before', opensAt, endsAt, minutesUntilOpen: opensAt - nowMinutes }
  }
  if (nowMinutes >= endsAt) return { status: 'ended', endsAt }
  const clearOut = CLEAR_OUT_MINUTES[hallName]?.[mealName]
  return {
    status: 'open',
    endsAt,
    minutesLeft: endsAt - nowMinutes,
    clearOutAt: clearOut === undefined ? null : endsAt + clearOut,
  }
}

/**
 * The meal to show first, from the real hours: the one being served now, else the next
 * one today, else the last one. Null when the hours do not cover any meal on the menu.
 */
export function mealByHours(
  hours: MealHours[] | undefined,
  mealNames: string[],
  nowMinutes: number,
): string | null {
  const timed = mealNames
    .map((name) => ({ name, entry: hoursForMeal(hours, name) }))
    .filter((meal): meal is { name: string; entry: MealHours } => meal.entry !== null)
    .sort((first, second) => minutesOf(first.entry.start) - minutesOf(second.entry.start))
  if (timed.length === 0) return null
  const current = timed.find(
    ({ entry }) => nowMinutes >= minutesOf(entry.start) && nowMinutes < minutesOf(entry.end),
  )
  const next = timed.find(({ entry }) => nowMinutes < minutesOf(entry.start))
  return (current ?? next ?? timed[timed.length - 1]).name
}
