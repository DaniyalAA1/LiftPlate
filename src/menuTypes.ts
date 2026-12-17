// The shape of the menu data file. The gathering script writes it and the app reads it,
// so both import these types and cannot drift apart.

import type { MoreKey, MoreNutrients } from './tracker/moreNutrients.js'

/** Amounts for one serving. A value is null when the dining label does not list it. */
export type Nutrition = {
  calories: number | null
  proteinGrams: number | null
  fiberGrams: number | null
  sugarGrams: number | null
  sodiumMilligrams: number | null
  totalFatGrams: number | null
  saturatedFatGrams: number | null
  carbGrams: number | null
  /** What one serving weighs, from the label, such as 31 for "1/96 Slice (31g)". */
  servingGrams?: number | null
  /** The rest of the label, where it lists them. Missing on menus gathered before 2026-12-13. */
  more?: MoreNutrients
  /** Amounts in `more` the label leaves out, estimated from a similar USDA food. */
  moreEstimated?: MoreKey[]
  /** The USDA food the estimates came from, such as "Beef, ground, cooked". */
  estimatedFrom?: string
}

export type MenuItem = {
  id: number
  name: string
  /** The group the dining hall lists the item under, such as "Entrees" or "Sides". */
  category: string
  servingSize: string
  /** Allergens and diet labels, such as "Milk" or "Vegetarian". */
  traits: string[]
  /** Null when the label could not be read. */
  nutrition: Nutrition | null
}

export type Station = {
  name: string
  items: MenuItem[]
}

export type Meal = {
  /** "Breakfast", "Lunch", "Dinner", or whatever else the hall serves that day. */
  name: string
  stations: Station[]
}

/**
 * When a meal is served, from the university's hours page, as 24-hour campus times such
 * as "10:30" and "14:00". `meal` is the page's name for it, such as "Lunch" or
 * "Continental Breakfast".
 */
export type MealHours = {
  meal: string
  start: string
  end: string
}

export type HallDayMenu = {
  hall: string
  /** The day the menu is for, as YYYY-MM-DD. */
  date: string
  /** When the gathering script ran, as an ISO timestamp. */
  gatheredAt: string
  meals: Meal[]
  /** Bars students serve themselves from, such as the salad bar. Not tied to one meal. */
  selfServeBars: Station[]
  /** When each meal is served that day. Missing on menus gathered before 2026-12-05. */
  hours?: MealHours[]
}
