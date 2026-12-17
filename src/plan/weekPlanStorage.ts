// Keeps what the student changed in the week plan, and the main dish planned for each meal
// so the Menu can point it out when the day comes. Saved in this browser only; unlike the
// profile and the food log, it does not sync to an account.

import { findHall } from '../diningHalls.ts'
import type { WeekChoice } from './weekPlan.ts'

export type PlannedMain = { hallId: string; main: string }

export type SavedWeekPlan = {
  /** By meal, such as "2026-12-14 Lunch" (see mealKey in weekPlan.ts). */
  choices: Record<string, WeekChoice>
  planned: Record<string, PlannedMain>
}

export const WEEK_PLAN_STORAGE_KEY = 'week-plan-v1'
export const NO_WEEK_PLAN: SavedWeekPlan = { choices: {}, planned: {} }
const MAX_DISH_NAME_LENGTH = 200

/** The entries of a saved record that can be read, from `today` on. */
function readByMeal<Value>(
  stored: unknown,
  today: string,
  read: (value: Record<string, unknown>) => Value | null,
): Record<string, Value> {
  if (typeof stored !== 'object' || stored === null) return {}
  const kept: Record<string, Value> = {}
  for (const [key, value] of Object.entries(stored)) {
    if (!/^\d{4}-\d{2}-\d{2} \w+$/.test(key) || key.slice(0, 10) < today) continue
    const entry = typeof value === 'object' && value !== null ? read(value) : null
    if (entry !== null) kept[key] = entry
  }
  return kept
}

const hallIdIn = (value: unknown) =>
  typeof value === 'string' && findHall(value) !== undefined ? value : undefined
const dishIn = (value: unknown) =>
  typeof value === 'string' && value !== '' && value.length <= MAX_DISH_NAME_LENGTH
    ? value
    : undefined

function readChoice(value: Record<string, unknown>): WeekChoice | null {
  const hallId = hallIdIn(value.hallId)
  const main = dishIn(value.main)
  const choice: WeekChoice = {
    ...(hallId ? { hallId } : {}),
    ...(main ? { main } : {}),
    ...(value.skip === true ? { skip: true } : {}),
  }
  return Object.keys(choice).length > 0 ? choice : null
}

function readPlanned(value: Record<string, unknown>): PlannedMain | null {
  const hallId = hallIdIn(value.hallId)
  const main = dishIn(value.main)
  return hallId && main ? { hallId, main } : null
}

/** The saved plan, without days that have passed or anything damaged. */
export function readWeekPlan(stored: unknown, today: string): SavedWeekPlan {
  const saved = (stored ?? {}) as Partial<Record<keyof SavedWeekPlan, unknown>>
  return {
    choices: readByMeal(saved.choices, today, readChoice),
    planned: readByMeal(saved.planned, today, readPlanned),
  }
}

export function loadWeekPlan(today: string): SavedWeekPlan {
  try {
    const saved = localStorage.getItem(WEEK_PLAN_STORAGE_KEY)
    return saved === null ? NO_WEEK_PLAN : readWeekPlan(JSON.parse(saved), today)
  } catch {
    return NO_WEEK_PLAN
  }
}

/** Returns false if the browser refused, such as in private mode. */
export function saveWeekPlan(plan: SavedWeekPlan): boolean {
  try {
    localStorage.setItem(WEEK_PLAN_STORAGE_KEY, JSON.stringify(plan))
    return true
  } catch {
    return false
  }
}
