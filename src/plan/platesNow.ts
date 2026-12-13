// The plates for one meal as the Menu tab shows them right now: the meal's share of
// what is left of the day, the time left, and the expected lines. Shared by the Menu's
// Suggested plates and by Clark, so Clark's "best fit" is always the plate on screen.

import type { LikeModel } from '../likes/learning.ts'
import type { LikesData } from '../likes/likesStorage.ts'
import type { Meal, MealHours, Station } from '../menuTypes.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { mealBudgetForDay, type MealBudgetForDay } from '../tracker/dayPlan.ts'
import type { FoodEntry } from '../tracker/foodLog.ts'
import type { WorkoutEntry } from '../tracker/workouts.ts'
import { lineEstimate, type LineEstimate } from './lineTimes.ts'
import { platesForMeal, type MealPlates } from './mealPlates.ts'
import { mealTiming, type MealTiming } from './mealTiming.ts'

export type PlatesNowInput = {
  meal: Meal
  selfServeBars: Station[]
  menuDate: string
  /** The hall's short name, such as "ISR". */
  hallName: string
  profile: Profile
  likesData: LikesData
  likesModel: LikeModel
  foods: FoodEntry[]
  workouts: WorkoutEntry[]
  toGo: boolean
  /** How many snacks today's plan leaves room for; the profile's routine when left out. */
  snacksPerDay?: number
  hours?: MealHours[]
  /** Minutes after midnight on campus; left out when the menu is not today's. */
  nowMinutes?: number
}

export type PlatesNow = MealPlates &
  MealBudgetForDay & {
    timing: MealTiming
    estimateFor: (station: string) => LineEstimate
  }

// Building plates tries every combination of dishes and takes about a tenth of a second,
// so the last few results are kept: the Menu redraws often (a tap, the clock) while
// nothing that decides the plates has changed.
const REMEMBERED = 4
const remembered: { input: PlatesNowInput; result: PlatesNow }[] = []

function sameInput(first: PlatesNowInput, second: PlatesNowInput): boolean {
  const keys = new Set([...Object.keys(first), ...Object.keys(second)]) as Set<keyof PlatesNowInput>
  return [...keys].every((key) => first[key] === second[key])
}

/** The plates for a meal right now; the same input returns the remembered result. */
export function platesNow(input: PlatesNowInput): PlatesNow {
  const found = remembered.find((entry) => sameInput(entry.input, input))
  if (found) return found.result
  const result = buildPlatesNow(input)
  remembered.unshift({ input, result })
  remembered.length = Math.min(remembered.length, REMEMBERED)
  return result
}

function buildPlatesNow(input: PlatesNowInput): PlatesNow {
  const { meal, menuDate, profile, likesData, nowMinutes } = input
  const forDay = mealBudgetForDay(
    profile,
    meal.name,
    { date: menuDate, loggedMeals: likesData.meals, foods: input.foods, workouts: input.workouts },
    input.snacksPerDay,
  )
  const timing: MealTiming =
    nowMinutes === undefined
      ? { status: 'unknown' }
      : mealTiming(input.hours, input.hallName, meal.name, nowMinutes)
  const estimateFor = (station: string) =>
    lineEstimate(station, meal.name, menuDate, likesData.meals)
  const plates = platesForMeal({
    meal,
    selfServeBars: input.selfServeBars,
    menuDate,
    profile,
    budget: forDay.adjusted.budget,
    likesData,
    likesModel: input.likesModel,
    toGo: input.toGo,
    lines: {
      minutesAt: (station) => estimateFor(station).minutes,
      minutesLeft: timing.status === 'open' ? timing.minutesLeft : null,
    },
  })
  return { ...plates, ...forDay, timing, estimateFor }
}
