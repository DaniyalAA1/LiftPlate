// The whole day at once: the best plate for each meal the student usually eats, the
// snacks they leave room for, and what it all adds up to against the day's targets.
// (Daniyal, 2026-11-16: join lunch and dinner so you can see your entire day's combo,
// with any number of snacks, zero or more.) Each meal's plate is the same as that meal's
// "Best fit" option, so the Whole day and the meal tabs never disagree.

import type { LikeModel } from '../likes/learning.ts'
import type { LikesData } from '../likes/likesStorage.ts'
import type { HallDayMenu } from '../menuTypes.ts'
import { MEAL_NAMES, type Profile } from '../profile/profileTypes.ts'
import { calculateTargets, type Targets } from '../profile/targets.ts'
import { mealBudgetForDay, mealsOn } from '../tracker/dayPlan.ts'
import type { FoodEntry } from '../tracker/foodLog.ts'
import {
  addNutrients,
  foodNutrients,
  NO_NUTRIENTS,
  nutrientsOfTotals,
  type Nutrients,
} from '../tracker/nutrients.ts'
import { addMore, type MoreInfo } from '../tracker/moreNutrients.ts'
import { snackAllowance, snackAllowanceProtein, snackKind } from '../tracker/snacks.ts'
import { targetsForDay, type WorkoutEntry } from '../tracker/workouts.ts'
import { dayAheadSlots, pairDay } from './dayPairing.ts'
import { totalsOf, type Plate } from './plateBuilder.ts'
import { plateMoreInfo } from './plateDisplay.ts'

// The snack counter goes from none to this many.
export const MAX_SNACKS_PER_DAY = 6

export type WholeDayMeal =
  /** Logged already today: its calories count, and it is not planned again. */
  | { mealName: string; status: 'eaten'; calories: number; dishes: string[] }
  | { mealName: string; status: 'planned'; plate: Plate }
  /** On the menu, but no plate fits the student's calories and restrictions. */
  | { mealName: string; status: 'noPlate' }
  /** The hall does not serve this meal today. */
  | { mealName: string; status: 'notServed' }

export type DayTotals = { calories: number } & Nutrients

export type WholeDay = {
  meals: WholeDayMeal[]
  snacks: {
    count: number
    /** Calories set aside for the snacks and not yet used by a logged usual snack. */
    calories: number
    /** Typical calories of one of the student's usual snacks. */
    caloriesEach: number
  }
  /** Calories of everything in today's food log. */
  loggedFoodCalories: number
  totals: DayTotals
  /** Cholesterol, vitamins, minerals, and the rest, added up the same way, estimates marked. */
  more: MoreInfo
  targets: Targets
  /**
   * False when part of the day counts only calories (or calories and protein): meals
   * logged earlier, foods, and snacks, whose other nutrients the app doesn't know.
   */
  everyNutrientCounted: boolean
}

export type WholeDayInput = {
  menu: HallDayMenu
  profile: Profile
  likesData: LikesData
  likesModel: LikeModel
  foods: FoodEntry[]
  workouts: WorkoutEntry[]
  /** How many snacks to leave room for today, zero or more. */
  snacksPerDay: number
}

/** Typical calories of one of the student's usual snacks, or of a snack in general. */
export function caloriesPerSnack(profile: Profile): number {
  const kinds = profile.snacking.usual.length > 0 ? profile.snacking.usual : ['other' as const]
  return kinds.reduce((sum, value) => sum + snackKind(value).calories, 0) / kinds.length
}

/** Today's plan: a plate for each usual meal not eaten yet, the snacks, and the totals. */
export function planWholeDay(input: WholeDayInput): WholeDay {
  const { menu, profile, likesData, foods, workouts } = input
  const snacksPerDay = Math.max(0, Math.min(MAX_SNACKS_PER_DAY, Math.round(input.snacksPerDay)))
  const date = menu.date
  const logs = { date, loggedMeals: likesData.meals, foods, workouts }
  const logged = mealsOn(likesData.meals, date)
  const totals: DayTotals = { calories: 0, ...NO_NUTRIENTS }
  const addToTotals = (nutrients: Nutrients) =>
    Object.assign(totals, addNutrients(totals, nutrients))
  let everyNutrientCounted = true
  // Each meal's, food's, and snack's extra nutrients; added up at the end.
  const moreParts: MoreInfo[] = []

  const mealNames = MEAL_NAMES.filter((name) => profile.mealsEaten.includes(name))
  // The meals still to come are planned together, so they add up to the day.
  const paired = pairDay({
    slots: dayAheadSlots(menu, profile, logged),
    selfServeBars: menu.selfServeBars,
    menuDate: date,
    profile,
    likesData,
    likesModel: input.likesModel,
    foods,
    logs,
    snacksPerDay,
  })
  const meals = mealNames.map((mealName): WholeDayMeal => {
    const eaten = logged.find((meal) => meal.mealName === mealName)
    if (eaten) {
      const { regular } = mealBudgetForDay(profile, mealName, logs, snacksPerDay)
      const calories = eaten.calories ?? regular.calories
      totals.calories += calories
      if (eaten.nutrients) addToTotals(eaten.nutrients)
      moreParts.push(eaten)
      if (!eaten.nutrients || eaten.nutrientsIncomplete) everyNutrientCounted = false
      return {
        mealName,
        status: 'eaten',
        calories,
        dishes: eaten.dishes.map((dish) => dish.name),
      }
    }
    const pairedMeal = paired.find((meal) => meal.mealName === mealName)
    if (!pairedMeal) return { mealName, status: 'notServed' }
    const plate = pairedMeal.plates[0]
    if (!plate) return { mealName, status: 'noPlate' }
    totals.calories += plate.totals.calories
    addToTotals(nutrientsOfTotals(totalsOf(plate.parts)))
    moreParts.push(plateMoreInfo(plate.parts))
    return { mealName, status: 'planned', plate }
  })

  const todaysFoods = foods.filter((food) => food.date === date)
  const loggedFoodCalories = todaysFoods.reduce((sum, food) => sum + food.calories, 0)
  totals.calories += loggedFoodCalories
  for (const food of todaysFoods) {
    const { nutrients, complete } = foodNutrients(food)
    addToTotals(nutrients)
    moreParts.push(food)
    if (!complete) everyNutrientCounted = false
  }

  // Usual snacks already logged today use up their share of the snack room, worked out as
  // the meal tabs do, before workouts.
  const targets = targetsForDay(profile, workouts, date)
  const allowance = snackAllowance(
    profile.snacking,
    calculateTargets(profile).calories,
    snacksPerDay,
  )
  const usualSnacksLogged = todaysFoods
    .filter((food) => food.usualSnack === true)
    .reduce((sum, food) => sum + food.calories, 0)
  const snackCalories = Math.max(0, allowance - usualSnacksLogged)
  if (snackCalories > 0) {
    totals.calories += snackCalories
    totals.proteinGrams += snackAllowanceProtein(profile.snacking, snackCalories) ?? 0
    // Snacks to come have no label yet, so the day's vitamins read "at least".
    moreParts.push({})
    everyNutrientCounted = false
  }

  return {
    meals,
    snacks: {
      count: snacksPerDay,
      calories: snackCalories,
      caloriesEach: caloriesPerSnack(profile),
    },
    loggedFoodCalories,
    totals,
    more: addMore(moreParts),
    targets,
    everyNutrientCounted,
  }
}
