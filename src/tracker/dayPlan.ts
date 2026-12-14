// How a day's calories split between its meals and snacks: what was eaten, and what is
// left for the meals still to come. Planned meals use the same budget as the suggested
// plate, so the Today tab and the Menu always agree.

import type { LoggedMeal } from '../likes/likesStorage.ts'
import { mealBudget, type MealBudget } from '../plan/plateBuilder.ts'
import { MEAL_NAMES, type Profile } from '../profile/profileTypes.ts'
import { calculateTargets } from '../profile/targets.ts'
import type { FoodEntry } from './foodLog.ts'
import { adjustedMealBudget, scaledBudget, type AdjustedBudget } from './mealAdjustment.ts'
import { addNutrients, foodNutrients, NO_NUTRIENTS, type Nutrients } from './nutrients.ts'
import { snackAllowance, snackAllowanceProtein } from './snacks.ts'
import { targetsForDay, workoutBonus, type WorkoutEntry } from './workouts.ts'

export type DayLogs = {
  date: string
  loggedMeals: LoggedMeal[]
  foods: FoodEntry[]
  workouts: WorkoutEntry[]
}

export type MealBudgetForDay = {
  /** The meal's even share of the day, after the usual snacks are set aside. */
  regular: MealBudget
  /** Calories set aside each day for the usual snacks. */
  snacks: number
  adjusted: AdjustedBudget
}

/**
 * A meal's budget on a day, after what was eaten earlier and the day's workouts. A day's
 * plan can choose how many snacks to leave room for; otherwise the profile's routine says.
 */
export function mealBudgetForDay(
  profile: Profile,
  mealName: string,
  logs: DayLogs,
  snacksPerDay?: number,
): MealBudgetForDay {
  const targets = calculateTargets(profile)
  const snacks = snackAllowance(profile.snacking, targets.calories, snacksPerDay)
  const evenShare = scaledBudget(
    mealBudget(targets, profile.mealsEaten.length),
    (targets.calories - snacks) / targets.calories,
  )
  // Snacks take their own protein out of the day, not an even slice: a Greek yogurt leaves
  // the meals more to cover than chips do. Only protein, a goal, changes this way; the limits
  // (sugar, saturated fat, sodium) and fiber keep the even share, so none can run out.
  const snackProtein = snackAllowanceProtein(profile.snacking, snacks)
  const regular =
    snackProtein === null
      ? evenShare
      : {
          ...evenShare,
          proteinGrams: Math.max(
            0,
            (targets.proteinGrams - snackProtein) / Math.max(1, profile.mealsEaten.length),
          ),
        }
  const adjusted = adjustedMealBudget({
    regular,
    dailyCalories: targets.calories,
    mealsEaten: profile.mealsEaten,
    mealName,
    date: logs.date,
    loggedMeals: logs.loggedMeals,
    foods: logs.foods,
    style: profile.adjustAfterEating,
    snackAllowance: snacks,
    // Workouts add calories, as much as the profile says, to the usual meals not eaten
    // yet, so a workout after lunch all goes to dinner.
    workoutCalories: workoutBonus(logs.workouts, logs.date, profile.workoutCalories).added,
  })
  return { regular, snacks, adjusted }
}

/** The day's logged meals, the latest of each, in the order they are eaten. */
export function mealsOn(loggedMeals: LoggedMeal[], date: string): LoggedMeal[] {
  const latest = new Map<string, LoggedMeal>()
  for (const meal of loggedMeals) if (meal.date === date) latest.set(meal.mealName, meal)
  return [...latest.values()].sort((a, b) => mealOrder(a.mealName) - mealOrder(b.mealName))
}

function mealOrder(name: string): number {
  const index = MEAL_NAMES.findIndex((mealName) => mealName === name)
  return index === -1 ? MEAL_NAMES.length : index
}

/** A logged meal's calories; meals logged before plates saved them count as one share. */
export function loggedMealCalories(meal: LoggedMeal, share: number): number {
  return meal.calories ?? share
}

export type PlannedMeal =
  | {
      mealName: string
      status: 'eaten'
      calories: number
      meal: LoggedMeal
      /** Null for plates logged before nutrients were saved, or typed in by name. */
      nutrients: Nutrients | null
    }
  | { mealName: string; status: 'planned'; calories: number; budget: MealBudget }

export type DayPlan = {
  meals: PlannedMeal[]
  foods: FoodEntry[]
  foodCalories: number
  /** Set aside for usual snacks and not yet used by one. */
  snacksStillPlanned: number
  eaten: number
  /** Everything eaten today, counting what is not known as 0. */
  eatenNutrients: Nutrients
  /** Meals and foods eaten without every nutrient known, so the totals may be low. */
  missingDetails: string[]
  /** Eaten plus everything still planned: what the day adds up to if the plan holds. */
  dayTotal: number
  target: number
}

/** Every meal the student eats or logged on a day, with its calories, and the snacks. */
export function dayPlan(profile: Profile, logs: DayLogs): DayPlan {
  const target = targetsForDay(profile, logs.workouts, logs.date).calories
  const share = mealBudgetForDay(profile, profile.mealsEaten[0] ?? 'Lunch', logs).regular.calories
  const logged = mealsOn(logs.loggedMeals, logs.date)
  const mealNames = MEAL_NAMES.filter(
    (name) => profile.mealsEaten.includes(name) || logged.some((meal) => meal.mealName === name),
  )
  const meals: PlannedMeal[] = mealNames.map((mealName) => {
    const meal = logged.find((loggedMeal) => loggedMeal.mealName === mealName)
    if (meal)
      return {
        mealName,
        status: 'eaten',
        calories: loggedMealCalories(meal, share),
        meal,
        nutrients: meal.nutrients ?? null,
      }
    const budget = mealBudgetForDay(profile, mealName, logs).adjusted.budget
    return { mealName, status: 'planned', calories: budget.calories, budget }
  })
  const foods = logs.foods.filter((food) => food.date === logs.date)
  const foodCalories = foods.reduce((sum, food) => sum + food.calories, 0)
  const usualSnackCalories = foods
    .filter((food) => food.usualSnack === true)
    .reduce((sum, food) => sum + food.calories, 0)
  const allowance = snackAllowance(profile.snacking, calculateTargets(profile).calories)
  const snacksStillPlanned = Math.max(0, allowance - usualSnackCalories)
  const mealsEaten = meals
    .filter((meal) => meal.status === 'eaten')
    .reduce((sum, meal) => sum + meal.calories, 0)
  const mealsPlanned = meals
    .filter((meal) => meal.status === 'planned')
    .reduce((sum, meal) => sum + meal.calories, 0)
  const eaten = mealsEaten + foodCalories
  const missingDetails: string[] = []
  let eatenNutrients = NO_NUTRIENTS
  for (const meal of meals) {
    if (meal.status !== 'eaten') continue
    if (meal.nutrients === null) missingDetails.push(meal.mealName)
    else {
      if (meal.meal.nutrientsIncomplete) missingDetails.push(meal.mealName)
      eatenNutrients = addNutrients(eatenNutrients, meal.nutrients)
    }
  }
  for (const food of foods) {
    const { nutrients, complete } = foodNutrients(food)
    if (!complete) missingDetails.push(food.name)
    eatenNutrients = addNutrients(eatenNutrients, nutrients)
  }
  return {
    meals,
    foods,
    foodCalories,
    snacksStillPlanned,
    eaten,
    eatenNutrients,
    missingDetails,
    dayTotal: eaten + mealsPlanned + snacksStillPlanned,
    target,
  }
}
