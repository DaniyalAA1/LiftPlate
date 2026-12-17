// Red and processed meat, and how much of them the student's chosen limit allows.
//
// The guideline option follows the World Cancer Research Fund and the American
// Institute for Cancer Research: no more than about three portions of red meat a week,
// 350–500 g cooked in total, and very little, if any, processed meat.

import type { MenuItem } from '../menuTypes.ts'

export type MeatKind = 'red' | 'processed'

export type RedMeatLimit = 'noLimit' | 'guideline' | 'stricter' | 'none'

export const RED_MEAT_LIMITS: { value: RedMeatLimit; label: string }[] = [
  { value: 'guideline', label: 'Follow the cancer-research guideline (up to 3 meals a week)' },
  { value: 'stricter', label: 'Stricter: up to 1 meal a week' },
  { value: 'none', label: 'No red meat' },
  { value: 'noLimit', label: 'No limit' },
]

/** Red-meat meals allowed each week, for limits that allow some. */
const WEEKLY_RED_MEAT_MEALS: Record<RedMeatLimit, number> = {
  noLimit: Infinity,
  guideline: 3,
  stricter: 1,
  none: 0,
}
// 500 g cooked a week over three portions is about 170 g (6 oz) a portion.
export const RED_MEAT_GRAMS_PER_MEAL = 170

// Processed meat is any meat preserved by curing, salting, or smoking, whatever the animal.
const PROCESSED_WORDS = [
  'bacon',
  'ham',
  'sausage',
  'sausages',
  'pepperoni',
  'salami',
  'hot dog',
  'frank',
  'franks',
  'frankfurter',
  'bratwurst',
  'chorizo',
  'pastrami',
  'bologna',
  'prosciutto',
  'pancetta',
  'kielbasa',
  'corned beef',
  'capicola',
]
const RED_WORDS = [
  'beef',
  'pork',
  'lamb',
  'veal',
  'goat',
  'mutton',
  'bison',
  'venison',
  'steak',
  'brisket',
  'bulgogi',
  'burger',
  'cheeseburger',
  'meatball',
  'meatballs',
  'meatloaf',
  'carnitas',
  'barbacoa',
  'gyro',
  'kalbi',
  'galbi',
  'short rib',
  'pot roast',
  // Seen on ISR's December menus: carne asada is beef, al pastor is pork.
  'carne asada',
  'asada',
  'al pastor',
  'sirloin',
  'ribeye',
  'oxtail',
  'kofta',
  'keema',
]
// Words that mean the dish is not made from red meat even if a red-meat word appears,
// such as a plant-based burger or turkey meatballs.
const NOT_RED_WORDS = [
  'plant',
  'impossible',
  'beyond',
  'vegan',
  'veggie',
  'meatless',
  'tofu',
  'chickpea',
  'lentil',
  'turkey',
  'chicken',
  'fish',
  'salmon',
  'tuna',
  'shrimp',
]

const MEAT_STAND_IN_WORDS = [
  'plant',
  'plant-based',
  'vegan',
  'veggie',
  'vegetarian',
  'meatless',
  'impossible',
  'beyond',
]

function hasWord(name: string, words: string[]): boolean {
  return words.some((word) => new RegExp(`\\b${word}\\b`).test(name))
}

/** Whether a dish is red or processed meat, judged by its tags and the words in its name. */
export function meatKind(item: Pick<MenuItem, 'name' | 'traits'>): MeatKind | null {
  if (item.traits.includes('Vegetarian') || item.traits.includes('Vegan')) return null
  const name = item.name.toLowerCase()
  const meatFreeName = hasWord(name, NOT_RED_WORDS)
  // Foods typed in from outside the hall have no tags, so a stand-in says so by name.
  if (hasWord(name, MEAT_STAND_IN_WORDS)) return null
  if (hasWord(name, PROCESSED_WORDS)) return 'processed'
  if (item.traits.includes('Pork')) return 'red'
  if (hasWord(name, RED_WORDS) && !meatFreeName) return 'red'
  return null
}

/** What the plate builder may use, given the limit and this week's red-meat meals. */
export type RedMeatAllowance = {
  allowProcessed: boolean
  allowRed: boolean
  /** Most grams of red meat on one plate; Infinity for no limit. */
  maxRedGramsPerMeal: number
}

export function redMeatAllowance(
  limit: RedMeatLimit,
  redMeatMealsThisWeek: number,
): RedMeatAllowance {
  if (limit === 'noLimit') {
    return { allowProcessed: true, allowRed: true, maxRedGramsPerMeal: Infinity }
  }
  return {
    allowProcessed: false,
    allowRed: redMeatMealsThisWeek < WEEKLY_RED_MEAT_MEALS[limit],
    maxRedGramsPerMeal: RED_MEAT_GRAMS_PER_MEAL,
  }
}

export function weeklyRedMeatMeals(limit: RedMeatLimit): number {
  return WEEKLY_RED_MEAT_MEALS[limit]
}

/** The Monday that starts the week of a YYYY-MM-DD date. */
export function weekStart(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const utc = new Date(Date.UTC(year, month - 1, day))
  const daysSinceMonday = (utc.getUTCDay() + 6) % 7
  utc.setUTCDate(utc.getUTCDate() - daysSinceMonday)
  return utc.toISOString().slice(0, 10)
}

/** Whether a food logged by name, from outside the hall, is red or processed meat. */
export function loggedFoodIsRedMeat(food: { name: string }): boolean {
  return meatKind({ name: food.name, traits: [] }) !== null
}
