// The Trends tab's numbers beyond weight and calories (Daniyal, 2026-12-17: "improve upon
// the current statistics"): each nutrient's daily average over the days logged, how many
// days hit it, the logging streak, and how the weight moved over the stretch shown.

import type { Profile } from '../profile/profileTypes.ts'
import { calculateTargets } from '../profile/targets.ts'
import {
  addNutrients,
  foodNutrients,
  NO_NUTRIENTS,
  nutrientRows,
  type NutrientRow,
  type Nutrients,
} from '../tracker/nutrients.ts'
import { addDays, weekReport, type WeekLogs } from '../tracker/weekReport.ts'
import { weekStart } from '../plan/redMeat.ts'
import type { TrendPoint } from './weightLog.ts'

export type NutrientStat = NutrientRow & {
  average: number
  /** Days that reached a goal, stayed under a limit, or landed near a range. */
  daysOnTarget: number
}

export type NutritionStats = {
  /** Finished days with food logged, the ones averaged. */
  days: number
  calories: { average: number; target: number; daysNear: number }
  nutrients: NutrientStat[]
  /** Days in a row with something logged, up to today (today counts once logged). */
  streak: number
  /** Average calories on weekdays and on weekends, when both have days. */
  weekdayCalories: number | null
  weekendCalories: number | null
}

// A goal counts as reached at 90%; a range at within 15%; calories within 10%.
const GOAL_REACHED = 0.9
const RANGE_NEAR = 0.15
const CALORIES_NEAR = 0.1

function onTarget(row: NutrientRow, amount: number): boolean {
  if (row.kind === 'goal') return amount >= row.target * GOAL_REACHED
  if (row.kind === 'limit') return amount <= row.target
  return Math.abs(amount - row.target) <= row.target * RANGE_NEAR
}

/** Each logged day from `from` to `today`, oldest first, with its nutrients. */
function loggedDays(profile: Profile, from: string, today: string, logs: WeekLogs) {
  const days = []
  for (let monday = weekStart(from); monday <= today; monday = addDays(monday, 7)) {
    for (const day of weekReport(profile, monday, today, logs).days) {
      if (day.date < from || day.when === 'future' || !day.logged) continue
      let nutrients: Nutrients = NO_NUTRIENTS
      for (const meal of day.meals)
        if (meal.nutrients) nutrients = addNutrients(nutrients, meal.nutrients)
      for (const food of day.foods)
        nutrients = addNutrients(nutrients, foodNutrients(food).nutrients)
      days.push({ ...day, nutrients })
    }
  }
  return days
}

/** The statistics for the days from `from` to `today`. Null with no finished day logged. */
export function nutritionStats(
  profile: Profile,
  from: string,
  today: string,
  logs: WeekLogs,
): NutritionStats | null {
  const all = loggedDays(profile, from, today, logs)
  const finished = all.filter((day) => day.when === 'past')
  // The streak looks back past the stretch shown, up to a year.
  const loggedDates = new Set(
    loggedDays(profile, addDays(today, -365), today, logs).map((day) => day.date),
  )
  let streak = 0
  for (
    let date = loggedDates.has(today) ? today : addDays(today, -1);
    loggedDates.has(date);
    date = addDays(date, -1)
  )
    streak += 1
  if (finished.length === 0) return null

  const targets = calculateTargets(profile)
  const average = (amounts: number[]) =>
    amounts.reduce((sum, amount) => sum + amount, 0) / Math.max(1, amounts.length)
  const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay())
  const weekdays = finished.filter((day) => !isWeekend(day.date))
  const weekends = finished.filter((day) => isWeekend(day.date))
  return {
    days: finished.length,
    calories: {
      average: average(finished.map((day) => day.eaten)),
      target: targets.calories,
      daysNear: finished.filter(
        (day) =>
          Math.abs(day.eaten - (day.target ?? targets.calories)) <=
          (day.target ?? targets.calories) * CALORIES_NEAR,
      ).length,
    },
    nutrients: nutrientRows(targets).map((row) => ({
      ...row,
      average: average(finished.map((day) => day.nutrients[row.key])),
      daysOnTarget: finished.filter((day) => onTarget(row, day.nutrients[row.key])).length,
    })),
    streak,
    weekdayCalories:
      weekdays.length > 0 && weekends.length > 0 ? average(weekdays.map((day) => day.eaten)) : null,
    weekendCalories:
      weekdays.length > 0 && weekends.length > 0 ? average(weekends.map((day) => day.eaten)) : null,
  }
}

export type WeightStats = {
  /** Trend at the end less trend at the start of the stretch; null with one point. */
  changeKg: number | null
  lowestKg: number
  highestKg: number
  weighIns: number
}

/** How weight moved over the points shown. Null with no weigh-ins. */
export function weightStats(points: TrendPoint[]): WeightStats | null {
  if (points.length === 0) return null
  const trends = points.flatMap((point) => (point.trendKg === null ? [] : [point.trendKg]))
  const kgs = points.map((point) => point.kg)
  return {
    changeKg: trends.length >= 2 ? trends[trends.length - 1] - trends[0] : null,
    lowestKg: Math.min(...kgs),
    highestKg: Math.max(...kgs),
    weighIns: points.length,
  }
}
