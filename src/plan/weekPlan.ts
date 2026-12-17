// The week ahead: a plate for each meal the student usually eats, today and the next six
// days, from each day's posted menu. (Daniyal: the app starts as "what should I get right
// now?" and grows into a plan for the coming week.) Days are planned in order, and each
// planned plate counts as eaten for the days after it, so the week's red-meat meals and
// treats stay within the profile's limits across the whole plan.

import type { LikeModel } from '../likes/learning.ts'
import type { LikesData, LoggedMeal } from '../likes/likesStorage.ts'
import { addDays } from '../menuFiles.ts'
import type { HallDayMenu } from '../menuTypes.ts'
import { MEAL_NAMES, type MealName, type Profile } from '../profile/profileTypes.ts'
import type { Targets } from '../profile/targets.ts'
import { mealsOn } from '../tracker/dayPlan.ts'
import type { FoodEntry } from '../tracker/foodLog.ts'
import {
  addNutrients,
  foodNutrients,
  NO_NUTRIENTS,
  nutrientsOfTotals,
  type Nutrients,
} from '../tracker/nutrients.ts'
import { targetsForDay, type WorkoutEntry } from '../tracker/workouts.ts'
import { pairDay, type DaySlot } from './dayPairing.ts'
import { hoursForMeal, minutesOf } from './mealTiming.ts'
import { addMore, type MoreInfo } from '../tracker/moreNutrients.ts'
import { totalsOf, type Plate } from './plateBuilder.ts'
import { plateMoreInfo } from './plateDisplay.ts'

export const WEEK_PLAN_DAYS = 7
// A main planned in either of the last two meals costs a plate a little (see dayPairing.ts),
// so the week is not the same chicken every meal.
const RECENT_MEALS_FOR_VARIETY = 2
// When each meal is over on a day whose hours are not known, as minutes after midnight.
const USUALLY_OVER_AT: Record<MealName, number> = {
  Breakfast: 10.5 * 60,
  Lunch: 14 * 60,
  Dinner: 20 * 60,
}

/** What the student changed about one planned meal. */
export type WeekChoice = {
  /** Eat this meal at another hall. */
  hallId?: string
  /** The main dish of the plate they picked over the suggested one. */
  main?: string
  /** Not eating this meal at a dining hall. */
  skip?: boolean
}

export type PlannedWeekMeal = {
  mealName: MealName
  status: 'planned'
  plate: Plate
  /** Every plate offered for the meal, best first. */
  options: Plate[]
  hallId: string
}

export type WeekPlanMeal =
  /** Logged already: what was eaten counts, and it is not planned again. */
  | { mealName: MealName; status: 'eaten'; meal: LoggedMeal }
  | PlannedWeekMeal
  /** On the menu, but no plate fits the student's calories and restrictions. */
  | { mealName: MealName; status: 'noPlate'; hallId: string }
  /** The hall does not serve this meal that day. */
  | { mealName: MealName; status: 'notServed'; hallId: string }
  /** The hall's menu for the day is not posted, or could not be downloaded. */
  | { mealName: MealName; status: 'noMenu'; hallId: string }
  /** The student said they are not eating it at a hall. */
  | { mealName: MealName; status: 'skipped'; hallId: string }
  /** Earlier today, and nothing was logged for it. */
  | { mealName: MealName; status: 'over' }

export type WeekPlanDay = {
  date: string
  meals: WeekPlanMeal[]
  calories: number
  /** Calories of foods logged for the day besides meals (snacks, meals out), in calories. */
  foodCalories: number
  nutrients: Nutrients
  /** Cholesterol, vitamins, minerals, and the rest, estimates and gaps marked. */
  more: MoreInfo
  targets: Targets
  /** Planned plates and logged meals with red meat, so the week's count can be shown. */
  redMeatMeals: number
  treats: number
  /** True when every usual meal is planned or eaten, so the day's totals mean something. */
  complete: boolean
}

export type WeekPlanInput = {
  /** A hall's menu for a day; null when it is not posted. */
  menuFor: (hallId: string, date: string) => HallDayMenu | null
  /** The hall for every meal the student has not moved elsewhere. */
  hallId: string
  today: string
  /** Minutes after midnight on campus, so meals already over today are not planned. */
  nowMinutes: number
  profile: Profile
  likesData: LikesData
  likesModel: LikeModel
  foods: FoodEntry[]
  workouts: WorkoutEntry[]
  choices: Record<string, WeekChoice>
}

/** The name a meal's choice is kept under, such as "2026-12-14 Lunch". */
export function mealKey(date: string, mealName: string): string {
  return `${date} ${mealName}`
}

/**
 * Plans today and the next six days, one day at a time, so a screen can show each day as
 * it is ready: planning the whole week takes a second or more on a phone.
 */
export function* planWeekByDay(input: WeekPlanInput): Generator<WeekPlanDay> {
  const { profile } = input
  // Grows as the plan goes, so each plate sees the plates planned before it.
  let likesData = input.likesData
  const recentMains: string[] = []
  const mealNames = MEAL_NAMES.filter((name) => profile.mealsEaten.includes(name))

  for (let offset = 0; offset < WEEK_PLAN_DAYS; offset += 1) {
    const date = addDays(input.today, offset)
    const meals = planDay(input, likesData, recentMains, date, mealNames)
    for (const meal of meals) {
      if (meal.status !== 'planned') continue
      recentMains.push(mainOf(meal.plate))
      likesData = {
        ...likesData,
        meals: [...likesData.meals, asPlanned(date, meal.mealName, meal.plate)],
      }
    }
    yield summarizeDay(input, date, meals)
  }
}

/** The whole plan at once, for tests and checks. */
export function planWeek(input: WeekPlanInput): WeekPlanDay[] {
  return [...planWeekByDay(input)]
}

type MealToPlan = { mealName: MealName; hallId: string; menu: HallDayMenu; slot: DaySlot }

/**
 * A meal that needs no plate (eaten, over, skipped, not posted, or not served), or what is
 * needed to plan it with the day's other meals.
 */
function mealStatus(
  input: WeekPlanInput,
  date: string,
  mealName: MealName,
  recentMains: string[],
): WeekPlanMeal | MealToPlan {
  const eaten = mealsOn(input.likesData.meals, date).find((meal) => meal.mealName === mealName)
  if (eaten) return { mealName, status: 'eaten', meal: eaten }

  const choice = input.choices[mealKey(date, mealName)] ?? {}
  const hallId = choice.hallId ?? input.hallId
  const menu = input.menuFor(hallId, date)
  if (date === input.today && input.nowMinutes >= endOfMeal(menu, mealName))
    return { mealName, status: 'over' }
  if (choice.skip) return { mealName, status: 'skipped', hallId }
  if (menu === null) return { mealName, status: 'noMenu', hallId }
  const served = menu.meals.find((meal) => meal.name === mealName)
  if (!served) return { mealName, status: 'notServed', hallId }
  const recent = recentMains.slice(-RECENT_MEALS_FOR_VARIETY)
  return {
    mealName,
    hallId,
    menu,
    slot: {
      meal: served,
      toGo: input.profile.toGoMeals.includes(mealName),
      selfServeBars: menu.selfServeBars,
      // A main the student picked, if still served.
      narrow: (plates) => {
        const picked = plates.filter((plate) => mainOf(plate) === choice.main)
        return picked.length > 0 ? picked : plates
      },
      recentMains: recent,
    },
  }
}

/** The day's usual meals, the ones still to come planned together so the day adds up. */
function planDay(
  input: WeekPlanInput,
  likesData: LikesData,
  recentMains: string[],
  date: string,
  mealNames: MealName[],
): WeekPlanMeal[] {
  const statuses = mealNames.map((mealName) => mealStatus(input, date, mealName, recentMains))
  const toPlan = statuses.filter((meal): meal is MealToPlan => 'slot' in meal)
  const paired = pairDay({
    slots: toPlan.map((meal) => meal.slot),
    selfServeBars: [],
    menuDate: date,
    profile: input.profile,
    likesData,
    likesModel: input.likesModel,
    foods: input.foods,
    logs: { date, loggedMeals: likesData.meals, foods: input.foods, workouts: input.workouts },
  })
  return statuses.map((meal): WeekPlanMeal => {
    if (!('slot' in meal)) return meal
    const { mealName, hallId } = meal
    const planned = paired[toPlan.indexOf(meal)]
    const plate = planned.plates[0]
    if (!plate) return { mealName, status: 'noPlate', hallId }
    return { mealName, status: 'planned', plate, options: planned.mealPlates.plates, hallId }
  })
}

function endOfMeal(menu: HallDayMenu | null, mealName: MealName): number {
  const hours = hoursForMeal(menu?.hours, mealName)
  return hours === null ? USUALLY_OVER_AT[mealName] : minutesOf(hours.end)
}

/** The dish a plate is built around. */
export function mainOf(plate: Plate): string {
  return plate.parts.find((part) => part.role === 'main')?.item.name ?? ''
}

function summarizeDay(input: WeekPlanInput, date: string, meals: WeekPlanMeal[]): WeekPlanDay {
  let calories = 0
  let nutrients = NO_NUTRIENTS
  let redMeatMeals = 0
  let treats = 0
  const moreParts: MoreInfo[] = []
  for (const meal of meals) {
    if (meal.status === 'eaten') {
      calories += meal.meal.calories ?? 0
      moreParts.push(meal.meal)
      if (meal.meal.nutrients) nutrients = addNutrients(nutrients, meal.meal.nutrients)
      if (meal.meal.dishes.some((dish) => dish.meat === 'red')) redMeatMeals += 1
      if (meal.meal.dishes.some((dish) => dish.treat)) treats += 1
    }
    if (meal.status === 'planned') {
      calories += meal.plate.totals.calories
      nutrients = addNutrients(nutrients, nutrientsOfTotals(totalsOf(meal.plate.parts)))
      moreParts.push(plateMoreInfo(meal.plate.parts))
      if (meal.plate.parts.some((part) => part.meat === 'red')) redMeatMeals += 1
      if (meal.plate.parts.some((part) => part.role === 'treat')) treats += 1
    }
  }
  // Food already logged for the day (snacks, meals out) counts too.
  let foodCalories = 0
  for (const food of input.foods.filter((entry) => entry.date === date)) {
    calories += food.calories
    foodCalories += food.calories
    nutrients = addNutrients(nutrients, foodNutrients(food).nutrients)
    moreParts.push(food)
  }
  return {
    date,
    meals,
    calories,
    foodCalories,
    nutrients,
    more: addMore(moreParts),
    targets: targetsForDay(input.profile, input.workouts, date),
    redMeatMeals,
    treats,
    complete:
      meals.length > 0 &&
      meals.every((meal) => meal.status === 'eaten' || meal.status === 'planned'),
  }
}

/**
 * A planned plate in the shape of a logged meal, so the weekly red-meat and treat counts
 * see it. It is never saved: it only lives inside the plan.
 */
function asPlanned(date: string, mealName: string, plate: Plate): LoggedMeal {
  return {
    id: `plan-${date}-${mealName}`,
    date,
    mealName,
    loggedAt: `${date}T12:00:00Z`,
    calories: plate.totals.calories,
    nutrients: nutrientsOfTotals(totalsOf(plate.parts)),
    // So the day's later meals aim at the cholesterol and vitamins left, as after a logged one.
    ...plateMoreInfo(plate.parts),
    dishes: plate.parts.map((part) => ({
      name: part.item.name,
      stationName: part.stationName,
      meat: part.meat ?? null,
      treat: part.role === 'treat',
      servings: part.servings,
    })),
    status: 'rated',
  }
}
