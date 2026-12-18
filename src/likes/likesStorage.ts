// Keeps the meals the student logged with "I'm eating this" and the ratings they gave,
// in this browser's storage, like the profile. A signed-in student's copy also syncs to
// their account (see src/account/).

import { normalizeDishName, type DishRating } from './learning.ts'

import { loggedFoodIsRedMeat, type MeatKind } from '../plan/redMeat.ts'
import { withSafeMore, type MoreInfo } from '../tracker/moreNutrients.ts'
import type { NewFood } from '../tracker/foodLog.ts'
import { readNutrients, type Nutrients } from '../tracker/nutrients.ts'

export type LoggedDish = {
  name: string
  stationName: string
  /** Red or processed meat, remembered so the weekly red-meat count needs no menu. */
  meat?: MeatKind | null
  /** True for a planned treat, so "times a week" treats can be counted. */
  treat?: boolean
  /** How many servings were taken, so the plate can be edited later. Missing on older logs. */
  servings?: number
  /** A food from somewhere else, with its numbers, so the plate can be edited later. */
  food?: NewFood
}

export type LoggedMeal = MoreInfo & {
  id: string
  /** The menu day, as YYYY-MM-DD. */
  date: string
  mealName: string
  /** When "I'm eating this" was tapped, as an ISO timestamp. */
  loggedAt: string
  dishes: LoggedDish[]
  /** The plate's calories, so the day's total can count it. Missing on older logs. */
  calories?: number
  /** The plate's other nutrients, so the Today tab can show them. Missing on older logs. */
  nutrients?: Nutrients
  /** True when some nutrients were unknown and counted as 0, so the day's totals may be low. */
  nutrientsIncomplete?: boolean
  /** Waiting for a rating, rated, or skipped by the student. */
  status: 'waiting' | 'rated' | 'skipped'
  /** Stations whose line the student said was long, so line estimates can learn. */
  longLines?: string[]
}

/** What a screen gives when the student logs a meal. */
export type NewLoggedMeal = MoreInfo & {
  date: string
  mealName: string
  dishes: LoggedDish[]
  calories?: number
  nutrients?: Nutrients
  nutrientsIncomplete?: boolean
}

/** A treat added to a meal, or a planned one skipped, by the student. */
export type TreatChoice = { date: string; mealName: string; want: boolean }

export type LikesData = {
  meals: LoggedMeal[]
  ratings: DishRating[]
  /** Dishes never to suggest, by name as the menu shows it, oldest first. */
  blocked: string[]
  /** Treats added to or taken off meals; missing on older saves. */
  treatChoices?: TreatChoice[]
}

export const NO_LIKES: LikesData = { meals: [], ratings: [], blocked: [] }

export const LIKES_STORAGE_KEY = 'likes-v1'
const MIN_RATING = 0
const MAX_RATING = 10

function isValidRating(value: unknown): value is DishRating {
  const rating = value as DishRating
  return (
    typeof rating?.dishName === 'string' &&
    rating.dishName.trim() !== '' &&
    Number.isInteger(rating.rating) &&
    rating.rating >= MIN_RATING &&
    rating.rating <= MAX_RATING &&
    typeof rating.date === 'string'
  )
}

function isValidMeal(value: unknown): value is LoggedMeal {
  const meal = value as LoggedMeal
  return (
    typeof meal?.id === 'string' &&
    typeof meal.date === 'string' &&
    typeof meal.mealName === 'string' &&
    typeof meal.loggedAt === 'string' &&
    Array.isArray(meal.dishes) &&
    ['waiting', 'rated', 'skipped'].includes(meal.status)
  )
}

/** Drops a meal's nutrients if any are damaged, keeping the meal itself. */
function withSafeNutrients(meal: LoggedMeal): LoggedMeal {
  if (meal.nutrients === undefined) return meal
  const nutrients = readNutrients(meal.nutrients)
  if (nutrients !== null) return { ...meal, nutrients }
  const { nutrients: _damaged, ...rest } = meal
  return rest
}

/** Keeps the meals and ratings that make sense, from storage or an account. */
export function readLikes(stored: unknown): LikesData {
  const likes = (stored ?? {}) as Partial<LikesData>
  return {
    meals: Array.isArray(likes.meals)
      ? likes.meals.filter(isValidMeal).map(withSafeNutrients).map(withSafeMore)
      : [],
    ratings: Array.isArray(likes.ratings) ? likes.ratings.filter(isValidRating) : [],
    blocked: readBlocked(likes.blocked),
    ...(Array.isArray(likes.treatChoices)
      ? { treatChoices: likes.treatChoices.filter(isValidTreatChoice) }
      : {}),
  }
}

const DATE_TEXT = /^\d{4}-\d{2}-\d{2}$/
// Choices older than this are dropped when a new one is made, so the list stays short.
const TREAT_CHOICE_DAYS_KEPT = 60

function isValidTreatChoice(value: unknown): value is TreatChoice {
  const choice = value as TreatChoice
  return (
    typeof choice?.date === 'string' &&
    DATE_TEXT.test(choice.date) &&
    typeof choice.mealName === 'string' &&
    choice.mealName !== '' &&
    typeof choice.want === 'boolean'
  )
}

/** The student's own choice about a treat with this meal, or null for none. */
export function treatChoiceFor(likes: LikesData, date: string, mealName: string): boolean | null {
  return (
    likes.treatChoices?.find((choice) => choice.date === date && choice.mealName === mealName)
      ?.want ?? null
  )
}

/**
 * Adds a treat to a meal (want true), skips a planned one (false), or goes back to what
 * the profile plans (null). Choices from more than two months before are let go.
 */
export function chooseTreatFor(
  likes: LikesData,
  date: string,
  mealName: string,
  want: boolean | null,
): LikesData {
  const [year, month, day] = date.split('-').map(Number)
  const oldest = new Date(Date.UTC(year, month - 1, day - TREAT_CHOICE_DAYS_KEPT))
    .toISOString()
    .slice(0, 10)
  const others = (likes.treatChoices ?? []).filter(
    (choice) => !(choice.date === date && choice.mealName === mealName) && choice.date >= oldest,
  )
  return {
    ...likes,
    treatChoices: want === null ? others : [...others, { date, mealName, want }],
  }
}

/** Keeps the blocked dish names that are real text, once each. Missing on older saves. */
function readBlocked(stored: unknown): string[] {
  if (!Array.isArray(stored)) return []
  const names = stored.filter(
    (name): name is string => typeof name === 'string' && name.trim() !== '',
  )
  return names.reduce<string[]>((kept, name) => addBlocked(kept, name), [])
}

function addBlocked(blocked: string[], dishName: string): string[] {
  const key = normalizeDishName(dishName)
  if (key === '' || blocked.some((name) => normalizeDishName(name) === key)) return blocked
  return [...blocked, dishName.trim()]
}

/** Puts a dish on the never-suggest list, on every day and at every hall. */
export function blockDish(likes: LikesData, dishName: string): LikesData {
  return { ...likes, blocked: addBlocked(likes.blocked, dishName) }
}

/** Takes a dish off the never-suggest list, so it can be suggested again. */
export function unblockDish(likes: LikesData, dishName: string): LikesData {
  const key = normalizeDishName(dishName)
  return { ...likes, blocked: likes.blocked.filter((name) => normalizeDishName(name) !== key) }
}

/** Combines two never-suggest lists, such as a device's and an account's. */
export function mergeBlocked(first: string[], second: string[]): string[] {
  return second.reduce<string[]>((kept, name) => addBlocked(kept, name), first)
}

/** Loads the saved meals and ratings, dropping anything damaged. */
export function loadLikes(): LikesData {
  try {
    const saved = localStorage.getItem(LIKES_STORAGE_KEY)
    return saved === null ? NO_LIKES : readLikes(JSON.parse(saved))
  } catch {
    return NO_LIKES
  }
}

/** Saves meals and ratings. Returns false if the browser refused, such as in private mode. */
export function saveLikes(likes: LikesData): boolean {
  try {
    localStorage.setItem(LIKES_STORAGE_KEY, JSON.stringify(likes))
    return true
  } catch {
    return false
  }
}

/** Records that the student is eating these dishes now. */
export function logMeal(likes: LikesData, meal: NewLoggedMeal, now: Date): LikesData {
  // Logging the same meal again replaces the earlier choice, keeping any long lines the
  // student marked, for stations still on the plate.
  const replaced = waitingMealFor(likes, meal.date, meal.mealName)
  const stations = new Set(meal.dishes.map((dish) => dish.stationName))
  const longLines = replaced?.longLines?.filter((station) => stations.has(station)) ?? []
  const logged: LoggedMeal = {
    id: `${meal.date}-${meal.mealName}-${now.getTime()}`,
    loggedAt: now.toISOString(),
    status: 'waiting',
    ...meal,
    ...(longLines.length > 0 ? { longLines } : {}),
  }
  const others = likes.meals.filter((existing) => existing !== replaced)
  return { ...likes, meals: [...others, logged] }
}

/**
 * Changes what a logged meal was, such as after editing it. It stays the same meal, eaten
 * at the same time, so it is never counted twice or asked about again once rated.
 */
export function changeMeal(likes: LikesData, mealId: string, changed: NewLoggedMeal): LikesData {
  const stations = new Set(changed.dishes.map((dish) => dish.stationName))
  return {
    ...likes,
    meals: likes.meals.map((meal) => {
      if (meal.id !== mealId) return meal
      const longLines = meal.longLines?.filter((station) => stations.has(station)) ?? []
      return {
        ...changed,
        id: meal.id,
        loggedAt: meal.loggedAt,
        status: meal.status,
        ...(longLines.length > 0 ? { longLines } : {}),
      }
    }),
  }
}

/** Marks or unmarks a station's line as long for a logged meal. */
export function markLongLine(
  likes: LikesData,
  mealId: string,
  stationName: string,
  long: boolean,
): LikesData {
  return {
    ...likes,
    meals: likes.meals.map((meal) => {
      if (meal.id !== mealId) return meal
      const others = (meal.longLines ?? []).filter((station) => station !== stationName)
      return { ...meal, longLines: long ? [...others, stationName] : others }
    }),
  }
}

/** Removes a logged meal that has not been rated yet, if the student changes their mind. */
export function unlogMeal(likes: LikesData, mealId: string): LikesData {
  return { ...likes, meals: likes.meals.filter((meal) => meal.id !== mealId) }
}

/** The meal logged for this day and meal name that is still waiting for a rating. */
export function waitingMealFor(
  likes: LikesData,
  date: string,
  mealName: string,
): LoggedMeal | null {
  return (
    likes.meals.find(
      (meal) => meal.date === date && meal.mealName === mealName && meal.status === 'waiting',
    ) ?? null
  )
}

// About how long a dining hall meal takes; after this, the app asks how it was.
export const MINUTES_TO_EAT = 20

/** When the app last looked at the clock, and which meals the student asked to rate now. */
export type RatingMoment = {
  /** When the app was opened. Meals logged before then have been eaten. */
  openedAt: Date
  /** The last time the app came back onto the screen. */
  checkedAt: Date
  /** Meals the student tapped "Rate it now" on. */
  rateNowIds: ReadonlySet<string>
}

/**
 * Meals waiting for a rating that are ready to ask about: logged before the app was
 * opened, logged long enough ago to have been eaten, or ones the student asked to rate
 * now. A meal logged a moment ago has not been eaten yet, so it waits.
 */
export function mealsToRate(likes: LikesData, moment: RatingMoment): LoggedMeal[] {
  const eatenBy = moment.checkedAt.getTime() - MINUTES_TO_EAT * 60_000
  return likes.meals.filter((meal) => {
    if (meal.status !== 'waiting') return false
    const loggedAt = new Date(meal.loggedAt).getTime()
    return (
      loggedAt < moment.openedAt.getTime() || loggedAt <= eatenBy || moment.rateNowIds.has(meal.id)
    )
  })
}

/**
 * Saves the ratings for a logged meal. Dishes rated null were not eaten and are left
 * out, so they teach the model nothing.
 */
export function rateMeal(
  likes: LikesData,
  mealId: string,
  ratingsByDish: Record<string, number | null>,
): LikesData {
  const meal = likes.meals.find((candidate) => candidate.id === mealId)
  if (!meal) return likes
  const newRatings: DishRating[] = meal.dishes.flatMap((dish) => {
    const rating = ratingsByDish[dish.name]
    return rating === null || rating === undefined
      ? []
      : [{ dishName: dish.name, rating, date: meal.date }]
  })
  return {
    ...likes,
    meals: likes.meals.map((candidate) =>
      candidate.id === mealId ? { ...candidate, status: 'rated' } : candidate,
    ),
    ratings: [...likes.ratings, ...newRatings],
  }
}

export function skipMeal(likes: LikesData, mealId: string): LikesData {
  return {
    ...likes,
    meals: likes.meals.map((meal) => (meal.id === mealId ? { ...meal, status: 'skipped' } : meal)),
  }
}

/** Rates one dish straight from the menu, without logging a meal. */
export function rateDish(
  likes: LikesData,
  dishName: string,
  rating: number,
  date: string,
): LikesData {
  return { ...likes, ratings: [...likes.ratings, { dishName, rating, date }] }
}

/**
 * How many logged meals in the same Monday-to-Sunday week included red or processed
 * meat, not counting one meal (the one a plate is being built for).
 */
/** How many meals logged in a week, other than this one, have a dish that passes the test. */
function mealsInWeekWith(
  likes: LikesData,
  weekStartDate: string,
  weekOf: (date: string) => string,
  except: { date: string; mealName: string },
  test: (dish: LoggedDish) => boolean,
): number {
  return likes.meals.filter(
    (meal) =>
      weekOf(meal.date) === weekStartDate &&
      !(meal.date === except.date && meal.mealName === except.mealName) &&
      meal.dishes.some(test),
  ).length
}

/**
 * Meals in a week, other than this one, with red or processed meat. Each food logged on
 * Today with red meat in its name (a steak burrito from outside the hall) counts as one too.
 */
export function redMeatMealsInWeek(
  likes: LikesData,
  weekStartDate: string,
  weekOf: (date: string) => string,
  except: { date: string; mealName: string },
  foods: { date: string; name: string }[] = [],
): number {
  const meals = mealsInWeekWith(
    likes,
    weekStartDate,
    weekOf,
    except,
    (dish) => dish.meat === 'red' || dish.meat === 'processed',
  )
  const redFoods = foods.filter(
    (food) => weekOf(food.date) === weekStartDate && loggedFoodIsRedMeat(food),
  )
  return meals + redFoods.length
}

/** How many meals logged in a week, other than this one, included a planned treat. */
export function treatMealsInWeek(
  likes: LikesData,
  weekStartDate: string,
  weekOf: (date: string) => string,
  except: { date: string; mealName: string },
): number {
  return mealsInWeekWith(likes, weekStartDate, weekOf, except, (dish) => dish.treat === true)
}
