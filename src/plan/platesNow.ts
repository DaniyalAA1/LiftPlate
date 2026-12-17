// The plates for one meal as the Menu tab shows them right now: the meal's share of
// what is left of the day, the time left, and the expected lines. Shared by the Menu's
// Suggested plates and by Clark, so Clark's "best fit" is always the plate on screen.

import type { LikeModel } from '../likes/learning.ts'
import type { LikesData } from '../likes/likesStorage.ts'
import type { Meal, MealHours, Station } from '../menuTypes.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { mealBudgetForDay, mealsOn, type MealBudgetForDay } from '../tracker/dayPlan.ts'
import type { FoodEntry } from '../tracker/foodLog.ts'
import type { WorkoutEntry } from '../tracker/workouts.ts'
import { lineEstimate, type LineEstimate } from './lineTimes.ts'
import { dayAheadSlots, pairDay, type DayPartner } from './dayPairing.ts'
import { platesForMeal, type MealPlates } from './mealPlates.ts'
import { PLATE_OPTIONS, type MealBudget, type Plate } from './plateBuilder.ts'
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
  /**
   * Every meal the hall serves today. With them, the meal's plates are planned together with
   * the other usual meals not eaten yet, so the day adds up; without, the meal stands alone.
   */
  dayMeals?: Meal[]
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
    /** For each plate, the later and earlier meals' plates that make the best day with it. */
    partners: Map<Plate, DayPartner[]>
    /** What is left of the day for the meals planned together; null for a meal alone. */
    dayBudget: MealBudget | null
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
  const lines = {
    minutesAt: (station: string) => estimateFor(station).minutes,
    minutesLeft: timing.status === 'open' ? timing.minutesLeft : null,
  }
  const logs = {
    date: menuDate,
    loggedMeals: likesData.meals,
    foods: input.foods,
    workouts: input.workouts,
  }
  // The other usual meals not eaten yet, planned with this one; none when this meal is
  // already logged or not one the student usually eats.
  const slots = input.dayMeals
    ? dayAheadSlots({ meals: input.dayMeals }, profile, mealsOn(likesData.meals, menuDate))
    : []
  const here = slots.findIndex((slot) => slot.meal.name === meal.name)
  if (here !== -1 && slots.length > 1) {
    // Lines are left out of a day planned together, as on the Whole day and the week plan:
    // counting them only for the meal on screen made the lunch and dinner tabs each plan a
    // different day. The plates still show their expected lines.
    slots[here] = { meal, toGo: input.toGo }
    const paired = pairDay({
      slots,
      selfServeBars: input.selfServeBars,
      menuDate,
      profile,
      likesData,
      likesModel: input.likesModel,
      foods: input.foods,
      logs,
      snacksPerDay: input.snacksPerDay,
    })[here]
    return {
      ...paired.mealPlates,
      plates: paired.plates.slice(0, PLATE_OPTIONS),
      partners: paired.partners,
      dayBudget: paired.dayBudget,
      ...forDay,
      timing,
      estimateFor,
    }
  }
  const plates = platesForMeal({
    meal,
    selfServeBars: input.selfServeBars,
    menuDate,
    profile,
    budget: forDay.adjusted.budget,
    likesData,
    likesModel: input.likesModel,
    foods: input.foods,
    toGo: input.toGo,
    lines,
  })
  return { ...plates, ...forDay, timing, estimateFor, partners: new Map(), dayBudget: null }
}
