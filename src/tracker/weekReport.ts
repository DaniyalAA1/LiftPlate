// A week of eating, Monday to Sunday: each day's calories against its target, and the
// week's deficit (or surplus) against the one the student's goal calls for.

import { addMore, scaleMore, type MoreInfo } from './moreNutrients.ts'
import {
  addNutrients,
  foodNutrients,
  NO_NUTRIENTS,
  NUTRIENT_KEYS,
  type Nutrients,
} from './nutrients.ts'
import type { LoggedMeal } from '../likes/likesStorage.ts'
import { weekStart } from '../plan/redMeat.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { calculateTargets } from '../profile/targets.ts'
import { loggedMealCalories, mealBudgetForDay, mealsOn } from './dayPlan.ts'
import { foodsOn, type FoodEntry } from './foodLog.ts'
import { targetsForDay, workoutBonus, type WorkoutEntry } from './workouts.ts'

export const DAYS_PER_WEEK = 7
// The "3,500 calories a pound" rule the targets use (about 7,700 a kilogram).
export const CALORIES_PER_POUND = 3500
export const CALORIES_PER_KG = 7700
// Within this many calories a day of the goal counts as on target: logging is mostly
// estimates, so a few dozen calories either way are noise.
const ON_TARGET_CALORIES_PER_DAY = 100

/** The date `days` after a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number)
  const utc = new Date(Date.UTC(year, month - 1, day + days))
  return utc.toISOString().slice(0, 10)
}

/** Monday through Sunday of the week holding `date`. */
export function weekDates(date: string): string[] {
  const monday = weekStart(date)
  return Array.from({ length: DAYS_PER_WEEK }, (_, index) => addDays(monday, index))
}

export type DayReport = {
  date: string
  /** Earlier than today, today, or not yet come. */
  when: 'past' | 'today' | 'future'
  meals: LoggedMeal[]
  foods: FoodEntry[]
  eaten: number
  /** The day's calorie target, with its workouts added back; null without a profile. */
  target: number | null
  /** What the day burned, as the app counts it: maintenance plus workouts added back. */
  maintenance: number | null
  logged: boolean
}

export type WeekReport = {
  days: DayReport[]
  /** Finished days with something logged: the ones the totals count. */
  countedDays: number
  eaten: number
  target: number
  /** Maintenance minus eaten over the counted days: positive is a deficit. */
  deficit: number
  /** The deficit the goal calls for over the counted days (negative for a surplus). */
  goalDeficit: number
}

export type WeekLogs = {
  loggedMeals: LoggedMeal[]
  foods: FoodEntry[]
  workouts: WorkoutEntry[]
}

/** Each day of the week holding `date`, and the totals of its finished, logged days. */
export function weekReport(
  profile: Profile | null,
  date: string,
  today: string,
  logs: WeekLogs,
): WeekReport {
  const days = weekDates(date).map((day): DayReport => {
    const meals = mealsOn(logs.loggedMeals, day)
    const foods = foodsOn(logs.foods, day)
    const share =
      profile === null
        ? 0
        : mealBudgetForDay(profile, meals[0]?.mealName ?? 'Lunch', { date: day, ...logs }).regular
            .calories
    const eaten =
      meals.reduce((sum, meal) => sum + loggedMealCalories(meal, share), 0) +
      foods.reduce((sum, food) => sum + food.calories, 0)
    const added =
      profile === null ? 0 : workoutBonus(logs.workouts, day, profile.workoutCalories).added
    return {
      date: day,
      when: day < today ? 'past' : day === today ? 'today' : 'future',
      meals,
      foods,
      eaten,
      target: profile === null ? null : targetsForDay(profile, logs.workouts, day).calories,
      maintenance: profile === null ? null : calculateTargets(profile).maintenanceCalories + added,
      logged: meals.length > 0 || foods.length > 0,
    }
  })
  // Today is still going, and a day with nothing logged is not known, so neither counts.
  const counted = days.filter((day) => day.when === 'past' && day.logged)
  const sum = (amount: (day: DayReport) => number) =>
    counted.reduce((total, day) => total + amount(day), 0)
  const target = sum((day) => day.target ?? 0)
  const maintenance = sum((day) => day.maintenance ?? 0)
  const eaten = sum((day) => day.eaten)
  return {
    days,
    countedDays: counted.length,
    eaten,
    target,
    deficit: maintenance - eaten,
    goalDeficit: maintenance - target,
  }
}

export type WeekVerdict = 'onTarget' | 'under' | 'over'

/** Whether the counted days ate about their targets, less, or more. */
export function weekVerdict(report: WeekReport): WeekVerdict {
  const difference = report.eaten - report.target
  if (Math.abs(difference) <= ON_TARGET_CALORIES_PER_DAY * report.countedDays) return 'onTarget'
  return difference < 0 ? 'under' : 'over'
}

/** Calories as body weight, in the student's units, to one decimal: "1.0 lb". */
export function caloriesAsWeight(calories: number, units: Profile['units']): string {
  const perUnit = units === 'metric' ? CALORIES_PER_KG : CALORIES_PER_POUND
  const amount = Math.abs(calories) / perUnit
  return `${amount.toFixed(1)} ${units === 'metric' ? 'kg' : 'lb'}`
}

export type WeekNutrients = {
  /** Each nutrient's average a day over the finished, logged days. */
  perDay: Nutrients
  days: number
  /** Finished days with a meal or food logged as calories only, so their numbers are low. */
  daysMissingDetails: number
  /** Vitamins, minerals, and the rest, averaged the same way. */
  more: MoreInfo
}

/** Everything eaten on one day, and whether any of it was logged as calories only. */
export function dayNutrients(day: DayReport): { nutrients: Nutrients; complete: boolean } {
  let nutrients = NO_NUTRIENTS
  let complete = true
  for (const meal of day.meals) {
    if (meal.nutrients) nutrients = addNutrients(nutrients, meal.nutrients)
    if (!meal.nutrients || meal.nutrientsIncomplete) complete = false
  }
  for (const food of day.foods) {
    const known = foodNutrients(food)
    nutrients = addNutrients(nutrients, known.nutrients)
    if (!known.complete) complete = false
  }
  return { nutrients, complete }
}

/** The week's nutrients, averaged over the same finished, logged days as the calories. */
export function weekNutrients(report: WeekReport): WeekNutrients {
  const counted = report.days.filter((day) => day.when === 'past' && day.logged)
  let total = NO_NUTRIENTS
  let daysMissingDetails = 0
  for (const day of counted) {
    const { nutrients, complete } = dayNutrients(day)
    total = addNutrients(total, nutrients)
    if (!complete) daysMissingDetails += 1
  }
  const days = counted.length
  const perDay = Object.fromEntries(
    NUTRIENT_KEYS.map((key) => [key, days === 0 ? 0 : total[key] / days]),
  ) as Nutrients
  const all = addMore(counted.flatMap((day) => [...day.meals, ...day.foods]))
  const more = all.more ? { ...all, more: scaleMore(all.more, 1 / days) } : {}
  return { perDay, days, daysMissingDetails, more }
}
