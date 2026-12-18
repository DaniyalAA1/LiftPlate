// Treat days: a planned dessert, such as soft serve or a cookie, inside a meal's calories.
// The treat is chosen first, and the rest of the plate is built from what is left.

import { sugarTowardLimit } from '../foods/addedSugar.ts'
import { isUnwanted, predictLike, type LikeModel } from '../likes/learning.ts'
import type { Meal, MenuItem, Nutrition, Station } from '../menuTypes.ts'
import { addMore, scaleMore, type MoreInfo, type MoreKey } from '../tracker/moreNutrients.ts'
import { MEAL_NAMES, type MealName } from '../profile/profileTypes.ts'
import { AVOIDABLE_TAGS, restrictionProblems, type Restrictions } from '../profile/restrictions.ts'
import { plateMore, totalsOf, type MealBudget, type Plate, type PlatePart } from './plateBuilder.ts'

export type TreatMode = 'off' | 'anytime' | 'days' | 'perWeek'
export type TreatSize = 'small' | 'medium' | 'large'
export type Weekday = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun'

export type TreatSettings = {
  mode: TreatMode
  /** For "days": the days of the week with a treat. */
  days: Weekday[]
  /** For "perWeek": how many treats a week, counted from meals logged with one. */
  perWeek: number
  size: TreatSize
}

// Daniyal chose medium as the size a student starts with.
export const NO_TREATS: TreatSettings = { mode: 'off', days: [], perWeek: 2, size: 'medium' }

export const TREAT_MODES: { value: TreatMode; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'anytime', label: 'Whenever I want, at any meal' },
  { value: 'days', label: 'On days I choose' },
  { value: 'perWeek', label: 'A number of times a week' },
]

export const TREAT_SIZES: { value: TreatSize; label: string; calories: number }[] = [
  { value: 'small', label: 'Small (about 150 calories)', calories: 150 },
  { value: 'medium', label: 'Medium (about 250 calories)', calories: 250 },
  { value: 'large', label: 'Large (about 350 calories)', calories: 350 },
]

export const WEEKDAYS: Weekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const MAX_TREATS_PER_WEEK = 7

// A treat may land this far from its size: a cookie is not exactly 250 calories.
const TREAT_CALORIE_RANGE = { low: 0.6, high: 1.3 }
// When nothing lands in that range, a smaller treat down to this share beats none: one soft
// serve (110 calories) on a medium day, when two would pass the day's sugar share.
const SMALLER_TREAT_LOW = 0.4
// What a treat's sodium and saturated fat cost its score, per milligram and gram. Both crowd
// protein out of the day: on ISR 2026-12-15, a peach pie (300 mg, 7 g) cost 38 g of protein
// where a brownie (70 mg, 0.5 g) cost little.
const TREAT_SODIUM_COST = 1 / 500
const TREAT_SATURATED_FAT_COST = 1 / 10
const TREAT_SERVING_CHOICES = [1, 2, 3]
// A treat may use at most this share of the day's added-sugar and saturated-fat limits.
// Two soft serves (32 g of sugar) left a 36 g day 4 g for both plates, so the plates shrank
// by 400 calories and 30 g of protein to stay under it (Daniyal, 2026-12-17: "I need to
// hit my protein, hit my carbs, hit my fats, hit my cals").
export const TREAT_LIMIT_SHARE = 0.5

/** The day's limits a treat counts against; it may use only part of each. */
export type TreatLimits = { sugarGrams: number; saturatedFatGrams: number }
const NO_TREAT_LIMITS: TreatLimits = { sugarGrams: Infinity, saturatedFatGrams: Infinity }
// The dining hall lists desserts under this category; soft serve is in the ice cream bar.
const DESSERT_CATEGORY = 'Desserts'
const ICE_CREAM_BAR = 'Ice Cream'
const ICE_CREAM_BAR_LABEL = 'Ice cream bar (self-serve)'
// Daniyal: ISR's machine serves vanilla, chocolate, and a swirl of both. The bar's list
// also has Dole flavors that are not out, so only these two are used.
const VANILLA = /\bvanilla soft serve\b/i
const CHOCOLATE = /\bchocolate soft serve\b/i
const SWIRL_NAME = 'Vanilla and Chocolate Swirl Soft Serve'

/** Half of one amount and half of another; unknown if either label leaves it out. */
function halfAndHalf(first: number | null, second: number | null): number | null {
  return first === null || second === null ? null : (first + second) / 2
}

/** Half of each flavor's extra nutrients, for the ones both labels list. */
function halfMore(first: Nutrition, second: Nutrition): MoreInfo {
  if (!first.more || !second.more) return {}
  const { more, moreMissing = [] } = addMore([{ more: first.more }, { more: second.more }])
  const both = Object.entries(more ?? {}).filter(
    ([key]) => !moreMissing.some((missing) => missing === key),
  )
  const half = scaleMore(Object.fromEntries(both), 0.5)
  // An amount either flavor's label leaves out is still an estimate in the swirl.
  const estimated = [...(first.moreEstimated ?? []), ...(second.moreEstimated ?? [])].filter(
    (key, index, keys) => half[key] !== undefined && keys.indexOf(key) === index,
  )
  return { more: half, ...(estimated.length > 0 ? { moreEstimated: estimated } : {}) }
}

/**
 * The soft serve the machine pours: vanilla, chocolate, and, when both are listed, a
 * swirl that is half of each. The swirl contains every allergen either one does, and
 * fits a diet only when both do.
 */
export function softServeChoices(iceCreamBar: Station): MenuItem[] {
  const vanilla = iceCreamBar.items.find((item) => VANILLA.test(item.name))
  const chocolate = iceCreamBar.items.find((item) => CHOCOLATE.test(item.name))
  const flavors = [vanilla, chocolate].filter((item) => item !== undefined)
  if (!vanilla || !chocolate || !vanilla.nutrition || !chocolate.nutrition) return flavors
  const allergens: readonly string[] = AVOIDABLE_TAGS
  const traits = [
    ...new Set([
      ...[...vanilla.traits, ...chocolate.traits].filter((tag) => allergens.includes(tag)),
      ...vanilla.traits.filter((tag) => chocolate.traits.includes(tag)),
    ]),
  ]
  // The label numbers are averaged; the extra nutrients and their estimates on their own.
  const {
    more: _vanillaMore,
    moreEstimated: _vanillaEstimated,
    estimatedFrom: _vanillaFrom,
    ...vanillaLabel
  } = vanilla.nutrition
  const {
    more: _chocolateMore,
    moreEstimated: _chocolateEstimated,
    estimatedFrom: _chocolateFrom,
    ...chocolateLabel
  } = chocolate.nutrition
  const nutrition = {
    ...Object.fromEntries(
      Object.keys(vanillaLabel).map((key) => [
        key,
        halfAndHalf(
          vanillaLabel[key as keyof typeof vanillaLabel] ?? null,
          chocolateLabel[key as keyof typeof chocolateLabel] ?? null,
        ),
      ]),
    ),
    ...halfMore(vanilla.nutrition, chocolate.nutrition),
  } as Nutrition
  const swirl: MenuItem = { ...vanilla, id: -vanilla.id, name: SWIRL_NAME, traits, nutrition }
  return [...flavors, swirl]
}

export function treatCalories(size: TreatSize): number {
  return TREAT_SIZES.find((option) => option.value === size)!.calories
}

/** The day of the week of a menu date (YYYY-MM-DD). */
export function weekdayOf(date: string): Weekday {
  const [year, month, day] = date.split('-').map(Number)
  const sundayFirst = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return WEEKDAYS[(sundayFirst + 6) % 7]
}

/** The treat goes with the last meal of the day the student eats, as Daniyal chose. */
export function treatMealName(mealsEaten: MealName[]): MealName | null {
  const eaten = MEAL_NAMES.filter((meal) => mealsEaten.includes(meal))
  return eaten.length > 0 ? eaten[eaten.length - 1] : null
}

/**
 * Whether this meal gets a treat, given the treats already logged this week. The student's
 * own choice for this meal wins: a treat added to any meal, or a planned one skipped
 * (Daniyal, 2026-12-17: "sometimes I dont want it sometimes I do"). Without one, "anytime"
 * plans none, and the schedules put it with the last meal of the day.
 */
export function treatIsDue(
  settings: TreatSettings,
  mealName: string,
  mealsEaten: MealName[],
  date: string,
  treatsThisWeek: number,
  chosen: boolean | null = null,
): boolean {
  if (settings.mode === 'off') return false
  if (chosen !== null) return chosen
  if (settings.mode === 'anytime' || mealName !== treatMealName(mealsEaten)) return false
  if (settings.mode === 'days') return settings.days.includes(weekdayOf(date))
  return treatsThisWeek < settings.perWeek
}

const WEEKDAY_NAMES: Record<Weekday, string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
  Sun: 'Sunday',
}

/**
 * On a meal without a treat, says when the next one is, so "no treat" does not look
 * like a mistake. Null when treats are off or this meal has its treat.
 */
export function nextTreatNote(
  settings: TreatSettings,
  mealName: string,
  mealsEaten: MealName[],
  date: string,
  treatsThisWeek: number,
  chosen: boolean | null = null,
): string | null {
  const treatMeal = treatMealName(mealsEaten)
  if (settings.mode === 'off' || settings.mode === 'anytime' || treatMeal === null) return null
  if (chosen === false) return 'Treat skipped this time.'
  if (treatIsDue(settings, mealName, mealsEaten, date, treatsThisWeek, chosen)) return null
  const meal = treatMeal.toLowerCase()
  if (settings.mode === 'perWeek') {
    const count = `Treats this week: ${treatsThisWeek} of ${settings.perWeek}`
    return treatsThisWeek >= settings.perWeek
      ? `${count}, so none until next week.`
      : `${count}. The next one comes with ${meal}.`
  }
  const today = WEEKDAYS.indexOf(weekdayOf(date))
  // Today still counts when this meal comes before the treat meal.
  const firstOffset = mealName === treatMeal ? 1 : 0
  for (let offset = firstOffset; offset <= WEEKDAYS.length; offset++) {
    const day = WEEKDAYS[(today + offset) % WEEKDAYS.length]
    if (!settings.days.includes(day)) continue
    if (offset === 0) return `Treat today with ${meal}.`
    if (offset === 1) return `Next treat: tomorrow with ${meal}.`
    return `Next treat: ${WEEKDAY_NAMES[day]} with ${meal}.`
  }
  return null
}

/**
 * The best treat for this meal near the chosen size: a dessert from the meal's stations
 * or soft serve from the ice cream bar, with no restriction problems and not unwanted.
 * Well-liked treats win over ones that land closer to the size. To go, soft serve is left
 * out because it melts; a cookie or cake travels fine (Daniyal, 2026-11-02). A treat
 * leaves at least half of the day's added sugar and saturated fat for the meals.
 */
export function chooseTreat(
  meal: Meal,
  selfServeBars: Station[],
  size: TreatSize,
  restrictions: Restrictions,
  likes: LikeModel,
  toGo = false,
  dayLimits: TreatLimits = NO_TREAT_LIMITS,
): PlatePart | null {
  const target = treatCalories(size)
  const iceCreamBar = toGo ? undefined : selfServeBars.find((bar) => bar.name === ICE_CREAM_BAR)
  const sources = [
    ...meal.stations.map((station) => ({
      station,
      items: station.items.filter((item) => item.category === DESSERT_CATEGORY),
    })),
    ...(iceCreamBar
      ? [
          {
            station: { ...iceCreamBar, name: ICE_CREAM_BAR_LABEL },
            items: softServeChoices(iceCreamBar),
          },
        ]
      : []),
  ]
  const pick = (low: number) => {
    let best: { part: PlatePart; score: number } | null = null
    for (const { station, items } of sources) {
      for (const item of items) {
        const calories = item.nutrition?.calories
        if (calories === null || calories === undefined || calories <= 0) continue
        if (restrictionProblems(item.traits, restrictions).length > 0) continue
        if (isUnwanted(likes, item.name)) continue
        const like = predictLike(likes, item.name, item.category).score
        for (const servings of TREAT_SERVING_CHOICES) {
          const total = calories * servings
          if (total < target * low || total > target * TREAT_CALORIE_RANGE.high) continue
          const sugar = (sugarTowardLimit(item.nutrition!) ?? 0) * servings
          const saturatedFat = (item.nutrition!.saturatedFatGrams ?? 0) * servings
          const sodium = (item.nutrition!.sodiumMilligrams ?? 0) * servings
          if (
            sugar > dayLimits.sugarGrams * TREAT_LIMIT_SHARE ||
            saturatedFat > dayLimits.saturatedFatGrams * TREAT_LIMIT_SHARE
          ) {
            continue
          }
          // Likes from -1 to 1, minus up to about 0.6 for landing off the size, and what its
          // sodium and saturated fat take from the rest of the day.
          const score =
            (like - 5) / 5 -
            (2 * Math.abs(total - target)) / target -
            sodium * TREAT_SODIUM_COST -
            saturatedFat * TREAT_SATURATED_FAT_COST
          if (best === null || score > best.score) {
            best = {
              part: { role: 'treat', item, stationName: station.name, servings, like },
              score,
            }
          }
        }
      }
    }
    return best
  }
  const best = pick(TREAT_CALORIE_RANGE.low) ?? pick(SMALLER_TREAT_LOW)
  return best?.part ?? null
}

/** What is left of the meal's budget for the rest of the plate once the treat is set aside. */
export function budgetAfterTreat(budget: MealBudget, treat: PlatePart): MealBudget {
  const totals = totalsOf([treat])
  const treatMore = plateMore([treat])
  const left = (amount: number, used: number) => Math.max(0, amount - used)
  return {
    ...budget,
    calories: left(budget.calories, totals.calories),
    carbGrams: left(budget.carbGrams, totals.carbGrams),
    fatGrams: left(budget.fatGrams, totals.fatGrams),
    sodiumGoalMilligrams: left(budget.sodiumGoalMilligrams, totals.sodiumMilligrams),
    sugarLimitGrams: left(budget.sugarLimitGrams, totals.sugarGrams),
    saturatedFatLimitGrams: left(budget.saturatedFatLimitGrams, totals.saturatedFatGrams),
    // The treat uses up some of the limits (cholesterol, trans fat), and the vitamins and
    // minerals it brings count toward the goals.
    more: Object.fromEntries(
      Object.entries(budget.more).map(([key, amount]) => [
        key,
        left(amount, treatMore[key as MoreKey] ?? 0),
      ]),
    ),
  }
}

/** The plate with the treat added as its last part, and its totals updated. */
export function withTreat(plate: Plate, treat: PlatePart): Plate {
  const parts = [...plate.parts, treat]
  const totals = totalsOf(parts)
  return {
    parts,
    totals: {
      calories: totals.calories,
      proteinGrams: totals.proteinGrams,
      carbGrams: totals.carbGrams,
      fatGrams: totals.fatGrams,
      fiberGrams: totals.fiberGrams,
      sugarGrams: totals.sugarGrams,
      sodiumMilligrams: totals.sodiumMilligrams,
    },
  }
}
