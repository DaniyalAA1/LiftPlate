// Changes a meal's share of the day when the student has eaten more or less than planned
// earlier that day, by as much as they chose in their profile.

import type { LoggedMeal } from '../likes/likesStorage.ts'
import type { MealBudget } from '../plan/plateBuilder.ts'
import type { MealName } from '../profile/profileTypes.ts'
import type { FoodEntry } from './foodLog.ts'
import { formatMore, MORE_WITH_DAILY, type MoreKey } from './moreNutrients.ts'
import { foodNutrient, formatAmount, NUTRIENT_KEYS, type NutrientKey } from './nutrients.ts'
import { withWorkoutCalories } from './workouts.ts'

export type AdjustmentStyle = 'regular' | 'partway' | 'exact'

export const ADJUSTMENT_STYLES: { value: AdjustmentStyle; label: string }[] = [
  { value: 'regular', label: 'Keep my next meals regular' },
  { value: 'partway', label: 'Adjust partway (make up half)' },
  { value: 'exact', label: 'Hit my daily target exactly' },
]

/** The words the Profile shows for a setting, such as "Adjust partway (make up half)". */
export function adjustStyleLabel(style: AdjustmentStyle): string {
  return ADJUSTMENT_STYLES.find((option) => option.value === style)?.label ?? style
}

const ADJUSTMENT_SHARE: Record<AdjustmentStyle, number> = {
  regular: 0,
  partway: 0.5,
  exact: 1,
}

// No suggested meal goes below this, so going over never means skipping dinner.
export const MIN_MEAL_CALORIES = 400
// Eating little earlier does not turn one meal into a feast.
const MAX_MEAL_SHARE = 1.5
// Smaller differences are not worth a note.
const NOTICEABLE_CALORIES = 25

export type AdjustedBudget = {
  budget: MealBudget
  /** Calories eaten today beyond (or, when negative, short of) the plan so far. */
  offPlanCalories: number
  note: string | null
  /** Workout calories added to this meal (see workouts.ts). */
  workoutCalories: number
}

type AdjustmentInput = {
  /** This meal's even share of the day. */
  regular: MealBudget
  dailyCalories: number
  mealsEaten: MealName[]
  mealName: string
  date: string
  loggedMeals: LoggedMeal[]
  foods: FoodEntry[]
  style: AdjustmentStyle
  /** Calories set aside each day for the student's usual snacks (see snacks.ts). */
  snackAllowance: number
  /** Workout calories the day's targets add back today, from the profile's setting. */
  workoutCalories?: number
}

/** Every part of a meal's budget multiplied by the same factor. */
export function scaledBudget(budget: MealBudget, factor: number): MealBudget {
  return {
    calories: budget.calories * factor,
    proteinGrams: budget.proteinGrams * factor,
    carbGrams: budget.carbGrams * factor,
    fatGrams: budget.fatGrams * factor,
    fiberGrams: budget.fiberGrams * factor,
    sodiumGoalMilligrams: budget.sodiumGoalMilligrams * factor,
    sugarLimitGrams: budget.sugarLimitGrams * factor,
    saturatedFatLimitGrams: budget.saturatedFatLimitGrams * factor,
    more: Object.fromEntries(
      Object.entries(budget.more).map(([key, amount]) => [key, amount * factor]),
    ),
  }
}

// Protein, fiber, and the limits aim at what is left of the day after the meals and foods
// already eaten, like calories do. Carbs and fat keep following the calories, which fill
// the rest of the plate. Each stays within these shares of its usual amount, so a salty
// lunch never leaves dinner a sodium limit no plate can meet (Daniyal, 2026-11-12: floors
// so a plate always fits).
const NUTRIENT_FLOOR_SHARE = 0.5
const NUTRIENT_CEILING_SHARE = 1.5
// A nutrient's budget changing by less than this share of its usual amount is not noted.
const NOTICEABLE_NUTRIENT_SHARE = 0.1

type CoreBudgetKey = Exclude<keyof MealBudget, 'more'>

const ADJUSTED_NUTRIENTS: { key: NutrientKey; budgetKey: CoreBudgetKey; name: string }[] = [
  { key: 'proteinGrams', budgetKey: 'proteinGrams', name: 'protein' },
  { key: 'fiberGrams', budgetKey: 'fiberGrams', name: 'fiber' },
  { key: 'sodiumMilligrams', budgetKey: 'sodiumGoalMilligrams', name: 'sodium' },
  { key: 'sugarGrams', budgetKey: 'sugarLimitGrams', name: 'sugar' },
  { key: 'saturatedFatGrams', budgetKey: 'saturatedFatLimitGrams', name: 'saturated fat' },
]

type NutrientChange = { name: string; key: NutrientKey | MoreKey; from: number; to: number }

// Of the extra nutrients, only these get a line in the plate's note; the rest (vitamins,
// minerals) still move, but listing two dozen of them would bury the note.
const NOTED_MORE: MoreKey[] = ['cholesterolMilligrams']

/** A budget amount moved toward what is left of the day, within its floor and ceiling. */
function movedAmount(usual: number, eatenOffPlan: number, share: number, mealsLeft: number) {
  const wanted = usual - (share * eatenOffPlan) / mealsLeft
  return Math.max(usual * NUTRIENT_FLOOR_SHARE, Math.min(wanted, usual * NUTRIENT_CEILING_SHARE))
}

/**
 * Moves protein, fiber, and the limits toward what is left of the day, by the same share
 * as the calories. Meals saved without nutrients count as their usual share, and foods
 * count only what the student gave; usual snacks were planned for and are left out.
 */
function nutrientAdjusted(
  budget: MealBudget,
  regular: MealBudget,
  otherMeals: LoggedMeal[],
  usualMealsLogged: number,
  mealsLeft: number,
  foods: FoodEntry[],
  share: number,
): { budget: MealBudget; changes: NutrientChange[] } {
  const adjusted = { ...budget, more: { ...budget.more } }
  const changes: NutrientChange[] = []
  const counted = foods.filter((food) => food.usualSnack !== true)
  for (const { key, budgetKey, name } of ADJUSTED_NUTRIENTS) {
    const usual = regular[budgetKey]
    if (usual <= 0) continue
    const fromMeals = otherMeals.reduce(
      (sum, meal) => sum + (meal.nutrients ? meal.nutrients[key] : usual),
      0,
    )
    const fromFoods = counted.reduce((sum, food) => sum + (foodNutrient(food, key) ?? 0), 0)
    const amount = movedAmount(
      usual,
      fromMeals + fromFoods - usualMealsLogged * usual,
      share,
      mealsLeft,
    )
    adjusted[budgetKey] = amount
    if (Math.abs(amount - usual) >= usual * NOTICEABLE_NUTRIENT_SHARE)
      changes.push({ name, key, from: usual, to: amount })
  }
  // Cholesterol, vitamins, and minerals the same way. A meal whose dishes do not list one
  // counts as its usual share; a food counts only what it lists.
  for (const { key, label } of MORE_WITH_DAILY) {
    const usual = regular.more[key]
    if (usual === undefined || usual <= 0) continue
    const fromMeals = otherMeals.reduce((sum, meal) => sum + (meal.more?.[key] ?? usual), 0)
    const fromFoods = counted.reduce((sum, food) => sum + (food.more?.[key] ?? 0), 0)
    const amount = movedAmount(
      usual,
      fromMeals + fromFoods - usualMealsLogged * usual,
      share,
      mealsLeft,
    )
    adjusted.more[key] = amount
    if (NOTED_MORE.includes(key) && Math.abs(amount - usual) >= usual * NOTICEABLE_NUTRIENT_SHARE)
      changes.push({ name: label.toLowerCase(), key, from: usual, to: amount })
  }
  return { budget: adjusted, changes }
}

function amountText(key: NutrientKey | MoreKey, amount: number): string {
  return (NUTRIENT_KEYS as readonly string[]).includes(key)
    ? formatAmount(key as NutrientKey, amount)
    : formatMore(key as MoreKey, amount)
}

/** "It aims for 62 g protein instead of 84 g and at most 420 mg sodium instead of 750 mg." */
function nutrientNote(changes: NutrientChange[]): string | null {
  if (changes.length === 0) return null
  const parts = changes.map((change) => {
    const limit = change.key !== 'proteinGrams' && change.key !== 'fiberGrams'
    return `${limit ? 'at most ' : ''}${amountText(change.key, change.to)} ${change.name} instead of ${amountText(change.key, change.from)}`
  })
  return `For what you've eaten so far, it aims for ${parts.join(', ')}.`
}

const formatCalories = (calories: number) => Math.round(calories).toLocaleString('en-US')

/**
 * This meal's budget after what the student ate earlier today: their other logged meals
 * and every food in the log. Meals they usually eat but have not logged are assumed to be
 * still to come. Every part of the budget moves with the calories.
 */
export function adjustedMealBudget(input: AdjustmentInput): AdjustedBudget {
  const { regular, dailyCalories, mealsEaten, mealName, date, style } = input
  const unchanged = { budget: regular, offPlanCalories: 0, note: null, workoutCalories: 0 }
  // A meal the student does not usually eat keeps one share, as before.
  if (!mealsEaten.some((name) => name === mealName)) return unchanged

  // Only the latest log of each other meal counts.
  const otherMeals = new Map<string, LoggedMeal>()
  for (const meal of input.loggedMeals) {
    if (meal.date === date && meal.mealName !== mealName) otherMeals.set(meal.mealName, meal)
  }
  const usualMealsLogged = [...otherMeals.keys()].filter((name) =>
    mealsEaten.some((usual) => usual === name),
  ).length
  const mealCalories = [...otherMeals.values()].reduce(
    // Meals logged before plates saved their calories count as one share.
    (sum, meal) => sum + (meal.calories ?? regular.calories),
    0,
  )
  const todaysFoods = input.foods.filter((food) => food.date === date)
  const foodCalories = todaysFoods.reduce((sum, food) => sum + food.calories, 0)
  // Usual snacks were planned for, up to the amount set aside; beyond that they count
  // like any other food.
  const usualSnackCalories = todaysFoods
    .filter((food) => food.usualSnack === true)
    .reduce((sum, food) => sum + food.calories, 0)
  const plannedSnacks = Math.min(usualSnackCalories, input.snackAllowance)
  const eatenBeforeWorkouts = mealCalories + foodCalories - plannedSnacks
  // Eating more than planned on a workout day uses up the workout's calories first, so
  // they are not given again to the meals still to come.
  const workoutCalories = input.workoutCalories ?? 0
  const workoutUsed = Math.max(
    0,
    Math.min(workoutCalories, eatenBeforeWorkouts - usualMealsLogged * regular.calories),
  )
  const eaten = eatenBeforeWorkouts - workoutUsed
  const offPlanCalories = eaten - usualMealsLogged * regular.calories

  const mealsLeft = mealsEaten.length - usualMealsLogged
  // The rest is shared by the usual meals not eaten yet, in full whatever the setting.
  const workoutShare = (workoutCalories - workoutUsed) / mealsLeft
  const exact = (dailyCalories - input.snackAllowance - eaten) / mealsLeft
  const wanted = regular.calories + ADJUSTMENT_SHARE[style] * (exact - regular.calories)
  const lowest = Math.min(MIN_MEAL_CALORIES, regular.calories)
  const calories = Math.max(lowest, Math.min(wanted, regular.calories * MAX_MEAL_SHARE))

  const moreOrFewer = offPlanCalories > 0 ? 'more' : 'fewer'
  const soFar = `You've eaten about ${formatCalories(Math.abs(offPlanCalories))} ${moreOrFewer} calories than planned today`
  let note: string | null = null
  if (Math.abs(offPlanCalories) < NOTICEABLE_CALORIES) note = null
  else if (style === 'regular') note = `${soFar}. This plate stays regular, as set in your profile.`
  else if (Math.abs(calories - regular.calories) < NOTICEABLE_CALORIES)
    note = `${soFar}. That's small, so this plate stays about the same.`
  else {
    const floor = calories === lowest ? ', the smallest meal the app suggests' : ''
    note = `${soFar}, so this plate aims for ${formatCalories(calories)} calories instead of ${formatCalories(regular.calories)}${floor}.`
  }
  const nutrients = nutrientAdjusted(
    scaledBudget(regular, calories / regular.calories),
    regular,
    [...otherMeals.values()],
    usualMealsLogged,
    mealsLeft,
    todaysFoods,
    ADJUSTMENT_SHARE[style],
  )
  const notes = [note, nutrientNote(nutrients.changes)].filter((line) => line !== null)
  return {
    budget: withWorkoutCalories(nutrients.budget, workoutShare),
    offPlanCalories,
    note: notes.length === 0 ? null : notes.join(' '),
    workoutCalories: workoutShare,
  }
}
