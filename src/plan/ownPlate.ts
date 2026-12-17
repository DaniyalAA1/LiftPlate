// A plate the student put together themselves, for when they skip the suggestion (a long
// line, a craving, a friend's pick). They choose dishes from the same menu, so the
// numbers come from the dining hall's labels, or type in a meal from somewhere else.

import type { Meal, MenuItem, Station } from '../menuTypes.ts'
import { meatKind } from './redMeat.ts'
import type { LoggedDish, LoggedMeal } from '../likes/likesStorage.ts'
import type { NewFood } from '../tracker/foodLog.ts'
import { mealNutrition, type MealNutrition } from '../tracker/nutrients.ts'

export type MenuDish = { item: MenuItem; stationName: string }
/** A dish on the student's own plate. `treat` stays set on a planned treat kept while editing. */
export type OwnPick = MenuDish & { servings: number; treat?: boolean }

// Half servings are allowed, since a student often takes a small scoop.
export const SERVING_STEP = 0.5
export const MAX_SERVINGS = 6
const SEARCH_RESULTS_SHOWN = 8
/** What a typed-in meal's station says, so it reads clearly on Today and in ratings. */
export const NOT_FROM_MENU = 'Not from the menu'

/** Every dish in this meal and the self-serve bars that has a calorie count, each once. */
export function menuDishes(meal: Meal, selfServeBars: Station[]): MenuDish[] {
  const seen = new Set<number>()
  const dishes: MenuDish[] = []
  for (const station of [...meal.stations, ...selfServeBars]) {
    for (const item of station.items) {
      const calories = item.nutrition?.calories
      if (calories === null || calories === undefined || seen.has(item.id)) continue
      seen.add(item.id)
      dishes.push({ item, stationName: station.name })
    }
  }
  return dishes
}

/**
 * Dishes whose name or station has every word typed, such as "chick" or "pizza saporito",
 * closest matches first: names that start with the search, then the rest in menu order.
 */
export function searchDishes(dishes: MenuDish[], query: string): MenuDish[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const matches = dishes.filter((dish) => {
    const text = `${dish.item.name} ${dish.stationName}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
  // Names that start with the search come first, then names with it anywhere, then
  // dishes found only by their station (a salad at "Saporito Pizza").
  const rank = (dish: MenuDish) => {
    const name = dish.item.name.toLowerCase()
    if (name.startsWith(words[0])) return 0
    return words.every((word) => name.includes(word)) ? 1 : 2
  }
  return matches
    .map((dish, index) => ({ dish, index }))
    .sort((a, b) => rank(a.dish) - rank(b.dish) || a.index - b.index)
    .map(({ dish }) => dish)
    .slice(0, SEARCH_RESULTS_SHOWN)
}

/** Adds a dish with one serving, or one more serving if it is already on the plate. */
export function addPick(picks: OwnPick[], dish: MenuDish): OwnPick[] {
  if (picks.some((pick) => pick.item.id === dish.item.id))
    return changeServings(picks, dish.item.id, 1)
  return [...picks, { ...dish, servings: 1 }]
}

/** Changes a dish's servings by a step; at zero it comes off the plate. */
export function changeServings(picks: OwnPick[], itemId: number, change: number): OwnPick[] {
  return picks
    .map((pick) =>
      pick.item.id === itemId
        ? { ...pick, servings: Math.min(MAX_SERVINGS, pick.servings + change) }
        : pick,
    )
    .filter((pick) => pick.servings > 0)
}

/** Everything on the plate added up, as the log saves it. */
export function ownPlateNutrition(
  picks: OwnPick[],
  foods: NewFood[] = [],
): MealNutrition & { calories: number } {
  const calories =
    picks.reduce((sum, pick) => sum + (pick.item.nutrition?.calories ?? 0) * pick.servings, 0) +
    foods.reduce((sum, food) => sum + food.calories, 0)
  return {
    calories: Math.round(calories),
    ...mealNutrition(
      picks.flatMap(({ item, servings }) =>
        item.nutrition ? [{ nutrition: item.nutrition, servings }] : [],
      ),
      foods,
    ),
  }
}

/**
 * The dishes as the meal log keeps them, with red meat noted for the weekly count. Names
 * stay exactly as on the menu, so rating them later teaches the app about that dish.
 */
export function loggedDishes(picks: OwnPick[], foods: NewFood[] = []): LoggedDish[] {
  const dishes = picks.map((pick) => ({
    name: pick.item.name,
    stationName: pick.stationName,
    meat: meatKind(pick.item),
    servings: pick.servings,
    ...(pick.treat ? { treat: true } : {}),
  }))
  const outside = foods.map((food) => ({
    name: food.name,
    stationName: NOT_FROM_MENU,
    // Typed in by name, such as "Chipotle steak bowl": its name says if it is red meat.
    meat: meatKind({ name: food.name, traits: [] }),
    food,
  }))
  return [...dishes, ...outside]
}

/**
 * Turns a logged meal back into picks, so the student can edit what they ate. Each dish
 * is found on the menu by name, at the same station when it is served at more than one;
 * dishes no longer on the menu (or typed in by hand) are returned as missing.
 */
export function picksFromLogged(
  dishes: MenuDish[],
  logged: LoggedDish[],
): { picks: OwnPick[]; foods: NewFood[]; missing: string[] } {
  let picks: OwnPick[] = []
  const foods: NewFood[] = []
  const missing: string[] = []
  for (const loggedDish of logged) {
    if (loggedDish.food) {
      foods.push(loggedDish.food)
      continue
    }
    const sameName = dishes.filter((dish) => dish.item.name === loggedDish.name)
    const found =
      sameName.find((dish) => dish.stationName === loggedDish.stationName) ?? sameName[0]
    if (found === undefined) {
      missing.push(loggedDish.name)
      continue
    }
    const servings = Math.min(MAX_SERVINGS, Math.max(SERVING_STEP, loggedDish.servings ?? 1))
    picks = picks.some((pick) => pick.item.id === found.item.id)
      ? changeServings(picks, found.item.id, servings)
      : [...picks, { ...found, servings, ...(loggedDish.treat ? { treat: true } : {}) }]
  }
  return { picks, foods, missing }
}

/** A meal typed in as only a name and calories, whose other numbers are still to be found. */
export function typedWithoutNutrition(meal: LoggedMeal): NewFood | null {
  return meal.nutrients === undefined ? oldOutsideFood(meal) : null
}

/**
 * A meal logged as only a name and its numbers, before foods were saved with the dish, as a
 * food that can be edited. Null for any other meal.
 */
export function oldOutsideFood(meal: LoggedMeal): NewFood | null {
  const [only] = meal.dishes
  if (meal.dishes.length !== 1 || only.food || only.stationName !== NOT_FROM_MENU) return null
  if (meal.calories === undefined) return null
  return {
    date: meal.date,
    name: only.name,
    calories: meal.calories,
    ...(meal.nutrients ?? { proteinGrams: null, carbGrams: null, fatGrams: null }),
  }
}
