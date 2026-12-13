// Builds the suggested plate for one meal: a main, a side, and, if there is room, a
// starch, with how many servings of each. It tries the most promising dishes in every
// combination and keeps the one that best fits that meal's share of the daily targets.

import type { Meal, MenuItem, Nutrition } from '../menuTypes.ts'
import { isUnwanted, predictLike, type LikeModel } from '../likes/learning.ts'
import { restrictionProblems, type Restrictions } from '../profile/restrictions.ts'
import { meatKind, type MeatKind, type RedMeatAllowance } from './redMeat.ts'
import type { Targets } from '../profile/targets.ts'
import { BOX_SECTION, SECTION_GRAMS, fitsSection, isLiquid, staffServedOnly } from './toGo.ts'

/**
 * "extraProtein" tops up a plate whose red-meat main is held to a small portion.
 * "treat" is a planned dessert on treat days, chosen apart from the rest (see treats.ts).
 */
export type PlateRole = 'main' | 'extraProtein' | 'side' | 'vegetable' | 'starch' | 'treat'
/** The parts this file chooses; the treat is chosen on its own. */
type BuiltRole = Exclude<PlateRole, 'treat'>

export type PlatePart = {
  role: PlateRole
  item: MenuItem
  stationName: string
  servings: number
  /** Predicted like, 0 to 10; neutral (5) when left out. */
  like?: number
  meat?: MeatKind | null
}

export type PlateTotals = {
  calories: number
  proteinGrams: number
  carbGrams: number
  fatGrams: number
  fiberGrams: number
  sugarGrams: number
  sodiumMilligrams: number
}

export type Plate = {
  parts: PlatePart[]
  totals: PlateTotals
}

/** One meal's share of the daily targets. */
export type MealBudget = {
  calories: number
  proteinGrams: number
  carbGrams: number
  fatGrams: number
  fiberGrams: number
  sodiumGoalMilligrams: number
  sugarLimitGrams: number
  saturatedFatLimitGrams: number
}

// Which of the dining hall's categories can fill each part of the plate. Sauces,
// toppings, drinks, and desserts are left off; desserts return with treat days.
const ROLE_CATEGORIES: Record<BuiltRole, string[]> = {
  main: ['Entrees', 'Proteins', 'Soups'],
  extraProtein: ['Entrees', 'Proteins'],
  side: ['Vegetables', 'Salads & Salad Bar', 'Fruits', 'Appetizers & Sides'],
  // An extra vegetable next to the side, for fiber: one side alone tends to be whatever
  // fills the calories (a potato salad over broccoli), leaving plates far under fiber.
  vegetable: ['Vegetables'],
  starch: ['Starches', 'Breads'],
}
const SERVING_CHOICES: Record<BuiltRole, number[]> = {
  main: [1, 2, 3],
  extraProtein: [1, 2],
  side: [1, 2],
  vegetable: [1, 2],
  starch: [1, 2],
}
// Only the best dishes for each role are combined, which keeps the search quick. The
// list is ranked by nutrition and likes together, so a favorite is not cut early.
const CANDIDATES_PER_ROLE = 10
// Fewer choices for the top-up protein: it only joins red-meat mains, and keeps the
// search quick.
const EXTRA_PROTEIN_CANDIDATES = 5
const VEGETABLE_CANDIDATES = 4
const MIN_VEGETABLE_FIBER_GRAMS = 1
// A plate may run slightly over its calorie share; anything more is not suggested.
const CALORIE_OVERSHOOT_ALLOWED = 1.05
// A plate far below its calorie share leaves the student hungry.
const CALORIE_FLOOR_SHARE = 0.6

type Candidate = {
  item: MenuItem
  stationName: string
  nutrition: Nutrition & { calories: number }
  /** Predicted like, 0 to 10. */
  like: number
  meat: MeatKind | null
}

/** Everything about the student that decides which dishes may go on the plate. */
export type PlateChoices = {
  restrictions: Restrictions
  likes: LikeSettings
  redMeat: RedMeatAllowance
  /** True when the plate goes in a to-go box, which limits how much fits and leaves out liquids. */
  toGo?: boolean
  /** How much reaching the fiber share counts; 1 is standard (see FIBER_WEIGHTS). */
  fiberWeight?: number
  /** Expected waits in line, so plates fit the time left and avoid long lines. */
  lines?: LineChoices
}

export type LineChoices = {
  /** Expected minutes in line at a station. */
  minutesAt: (stationName: string) => number
  /** Minutes left to get food, or null when the meal is not being served right now. */
  minutesLeft: number | null
}

/**
 * Points a plate loses per minute of lines: 30 minutes costs about a tenth of reaching
 * the protein share, enough to prefer one quick station when the plates are otherwise close.
 */
const LINE_COST_PER_MINUTE = 0.02

/** Minutes in line for a plate: one wait per station, since the student visits each once. */
export function lineMinutes(
  parts: PlatePart[],
  minutesAt: (stationName: string) => number,
): number {
  return [...new Set(parts.map((part) => part.stationName))].reduce(
    (sum, station) => sum + minutesAt(station),
    0,
  )
}

/**
 * How much reaching the meal's fiber share adds to a plate's score, next to 6 for
 * protein. On four real ISR and Ikenberry menus, "high" kept protein within about 2 g of
 * its goal while adding 4 to 8 g of fiber; higher weights gave up 13 g of protein.
 */
export const FIBER_WEIGHTS = { standard: 1, high: 2 } as const

/** What the student likes, and how much that should count against nutrition. */
export type LikeSettings = {
  model: LikeModel
  /** 0 ignores likes; higher values let likes outweigh nutrition more. */
  enjoymentWeight: number
}

/** Splits the day's targets evenly across the meals the student eats. */
export function mealBudget(targets: Targets, mealsPerDay: number): MealBudget {
  const share = (amount: number) => amount / mealsPerDay
  return {
    calories: share(targets.calories),
    proteinGrams: share(targets.proteinGrams),
    carbGrams: share(targets.carbGrams),
    fatGrams: share(targets.fatGrams),
    fiberGrams: share(targets.fiberGrams),
    sodiumGoalMilligrams: share(targets.sodiumGoalMilligrams),
    sugarLimitGrams: share(targets.addedSugarLimitGrams),
    saturatedFatLimitGrams: share(targets.saturatedFatLimitGrams),
  }
}

/** A like from 0 to 10 as a shift from -1 (hated) through 0 (neutral) to 1 (loved). */
function likeShift(like: number): number {
  return (like - 5) / 5
}

function candidatesFor(role: BuiltRole, meal: Meal, choices: PlateChoices): Candidate[] {
  const { restrictions, likes, redMeat } = choices
  const fiberWeight = choices.fiberWeight ?? FIBER_WEIGHTS.standard
  const candidates: Candidate[] = []
  for (const station of meal.stations) {
    if (choices.toGo && staffServedOnly(station.name)) continue
    for (const item of station.items) {
      const nutrition = item.nutrition
      if (!ROLE_CATEGORIES[role].includes(item.category)) continue
      if (nutrition === null || nutrition.calories === null || nutrition.calories <= 0) continue
      if (restrictionProblems(item.traits, restrictions).length > 0) continue
      // Hated dishes, and ones rated low again and again, are never suggested.
      if (isUnwanted(likes.model, item.name)) continue
      if (choices.toGo && isLiquid(item)) continue
      // The vegetable is there for fiber, so one without any (sautéed mushrooms) is left out.
      if (role === 'vegetable' && (nutrition.fiberGrams ?? 0) < MIN_VEGETABLE_FIBER_GRAMS) continue
      const meat = meatKind(item)
      if (meat === 'processed' && !redMeat.allowProcessed) continue
      if (meat === 'red' && !redMeat.allowRed) continue
      candidates.push({
        item,
        stationName: station.name,
        nutrition: { ...nutrition, calories: nutrition.calories },
        like: predictLike(likes.model, item.name).score,
        meat,
      })
    }
  }
  // Mains are judged by protein for their calories, sides and starches by fiber, each
  // nudged up or down by how much the student is expected to like it.
  const value = (candidate: Candidate) => {
    const { calories, proteinGrams, fiberGrams, sodiumMilligrams } = candidate.nutrition
    const isProtein = role === 'main' || role === 'extraProtein'
    // When fiber comes first, a main with beans or whole grains also ranks higher.
    const fiberBonus = isProtein ? (fiberGrams ?? 0) * 4 * (fiberWeight - 1) : 0
    const main = (isProtein ? (proteinGrams ?? 0) * 4 : (fiberGrams ?? 0) * 8) + fiberBonus
    const nutritionValue = (main - (sodiumMilligrams ?? 0) / 100) / calories
    return nutritionValue + (likes.enjoymentWeight * likeShift(candidate.like)) / 4
  }
  // The top-up protein is never red meat, so the plate's one red-meat portion is the only one.
  const usable = role === 'extraProtein' ? candidates.filter((c) => c.meat === null) : candidates
  return usable
    .sort((first, second) => value(second) - value(first))
    .slice(
      0,
      role === 'extraProtein'
        ? EXTRA_PROTEIN_CANDIDATES
        : role === 'vegetable'
          ? VEGETABLE_CANDIDATES
          : CANDIDATES_PER_ROLE,
    )
}

export function totalsOf(parts: PlatePart[]): PlateTotals & { saturatedFatGrams: number } {
  const sum = (pick: (nutrition: Nutrition) => number | null) =>
    parts.reduce((total, part) => total + (pick(part.item.nutrition!) ?? 0) * part.servings, 0)
  return {
    calories: sum((nutrition) => nutrition.calories),
    proteinGrams: sum((nutrition) => nutrition.proteinGrams),
    carbGrams: sum((nutrition) => nutrition.carbGrams),
    fatGrams: sum((nutrition) => nutrition.totalFatGrams),
    fiberGrams: sum((nutrition) => nutrition.fiberGrams),
    sugarGrams: sum((nutrition) => nutrition.sugarGrams),
    sodiumMilligrams: sum((nutrition) => nutrition.sodiumMilligrams),
    saturatedFatGrams: sum((nutrition) => nutrition.saturatedFatGrams),
  }
}

/** How far a total is from its goal, over or under, as a share of the goal. */
function missShare(total: number, goal: number): number {
  return goal > 0 ? Math.abs(total - goal) / goal : 0
}

/** How far over a limit a total is, as a share of the limit (0 when under). */
function overShare(total: number, limit: number): number {
  return limit > 0 ? Math.max(0, total - limit) / limit : 0
}

/**
 * Scores a plate against the meal's budget. Higher is better. Reaching the protein
 * share matters most, then fiber and landing near the calorie, carb, and fat shares
 * (protein comes first, as Daniyal chose); going over the
 * sodium, sugar, and saturated fat shares costs points. Liked dishes add points and
 * disliked ones cost points, by how much of the plate's calories they make up.
 */
export function scorePlate(
  parts: PlatePart[],
  budget: MealBudget,
  enjoymentWeight: number,
  fiberWeight: number = FIBER_WEIGHTS.standard,
): number {
  const totals = totalsOf(parts)
  const proteinReached = Math.min(totals.proteinGrams / budget.proteinGrams, 1)
  const fiberReached = Math.min(totals.fiberGrams / budget.fiberGrams, 1)
  const calorieMiss = Math.abs(totals.calories - budget.calories) / budget.calories
  const carbMiss = missShare(totals.carbGrams, budget.carbGrams)
  const fatMiss = missShare(totals.fatGrams, budget.fatGrams)
  const likeOfPlate =
    parts.reduce(
      (sum, part) =>
        sum + likeShift(part.like ?? 5) * (part.item.nutrition?.calories ?? 0) * part.servings,
      0,
    ) / Math.max(totals.calories, 1)
  return (
    // Doubled when carbs and fat were added, so they never cost the protein share.
    6 * proteinReached +
    fiberWeight * fiberReached -
    1.5 * calorieMiss -
    carbMiss -
    fatMiss -
    2 * overShare(totals.sodiumMilligrams, budget.sodiumGoalMilligrams) -
    // Labels give total sugar, not added sugar, so this is a cautious stand-in.
    overShare(totals.sugarGrams, budget.sugarLimitGrams) -
    overShare(totals.saturatedFatGrams, budget.saturatedFatLimitGrams) +
    enjoymentWeight * likeOfPlate
  )
}

/**
 * The serving counts to try for a dish. Red meat is held to the per-meal cap by weight;
 * when a label does not give a serving's weight, only one serving is allowed, to be safe.
 */
function servingChoices(
  role: BuiltRole,
  candidate: Candidate,
  redMeat: RedMeatAllowance,
  toGo: boolean,
): number[] {
  const choices = toGo
    ? SERVING_CHOICES[role].filter((servings) =>
        fitsSection(candidate.item, servings, BOX_SECTION[role]),
      )
    : SERVING_CHOICES[role]
  if (candidate.meat !== 'red' || redMeat.maxRedGramsPerMeal === Infinity) return choices
  const grams = candidate.nutrition.servingGrams
  if (grams === null || grams === undefined || grams <= 0) return [1]
  return choices.filter((servings) => servings * grams <= redMeat.maxRedGramsPerMeal)
}

function withServings(
  role: BuiltRole,
  candidate: Candidate,
  redMeat: RedMeatAllowance,
  toGo: boolean,
): PlatePart[] {
  return servingChoices(role, candidate, redMeat, toGo).map((servings) => ({
    role,
    item: candidate.item,
    stationName: candidate.stationName,
    servings,
    like: candidate.like,
    meat: candidate.meat,
  }))
}

/** A part's weight for all its servings, or 0 when the label does not give it. */
function gramsOf(part: PlatePart): number {
  return (part.item.nutrition?.servingGrams ?? 0) * part.servings
}

/** How many plates are offered for a meal, so the student can skip one they do not want. */
export const PLATE_OPTIONS = 3

function toPlate(parts: PlatePart[]): Plate {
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

/**
 * Suggests up to `count` plates, best first, each built around a different main dish,
 * using only dishes that fit the restrictions and are not unwanted. Each plate is the
 * best one that can be made around its main. Returns an empty list when no combination
 * comes close to the calorie share.
 */
export function suggestPlates(
  meal: Meal,
  budget: MealBudget,
  choices: PlateChoices,
  count: number = PLATE_OPTIONS,
): Plate[] {
  const options = (role: BuiltRole) =>
    candidatesFor(role, meal, choices).flatMap((candidate) =>
      withServings(role, candidate, choices.redMeat, choices.toGo === true),
    )
  const mains = options('main')
  const extraProteins = options('extraProtein')
  const sides = options('side')
  const starches: (PlatePart | null)[] = [null, ...options('starch')]
  const vegetables: (PlatePart | null)[] = [null, ...options('vegetable')]
  if (mains.length === 0) return []

  // The best plate found so far for each main dish, by name, so the same dish served at
  // two stations still counts as one main.
  const bestByMain = new Map<string, { parts: PlatePart[]; score: number }>()
  const sideChoices: (PlatePart | null)[] = sides.length > 0 ? sides : [null]
  for (const main of mains) {
    const mainKey = main.item.name.toLowerCase()
    // A red-meat main is held to a small portion, so it may be topped up with another protein.
    const extras: (PlatePart | null)[] =
      main.meat === 'red'
        ? [null, ...extraProteins.filter((extra) => extra.item.id !== main.item.id)]
        : [null]
    for (const extra of extras) {
      for (const side of sideChoices) {
        for (const vegetable of vegetables) {
          if (vegetable !== null && vegetable.item.id === side?.item.id) continue
          // To go, the side and the vegetable share a quarter of the box.
          if (
            choices.toGo &&
            vegetable !== null &&
            side !== null &&
            gramsOf(side) + gramsOf(vegetable) > SECTION_GRAMS.quarter
          ) {
            continue
          }
          for (const starch of starches) {
            const parts = [main, extra, side, vegetable, starch].filter(
              (part): part is PlatePart => part !== null,
            )
            // At most one red-meat dish, so the per-meal cap holds across the plate.
            if (parts.filter((part) => part.meat === 'red').length > 1) continue
            // To go, the main and a top-up protein share the box's big half.
            if (
              choices.toGo &&
              extra !== null &&
              gramsOf(main) + gramsOf(extra) > SECTION_GRAMS.half
            ) {
              continue
            }
            const calories = totalsOf(parts).calories
            if (calories > budget.calories * CALORIE_OVERSHOOT_ALLOWED) continue
            if (calories < budget.calories * CALORIE_FLOOR_SHARE) continue
            const waiting = choices.lines ? lineMinutes(parts, choices.lines.minutesAt) : 0
            // A plate whose lines take longer than the time left to get food is not realistic.
            const minutesLeft = choices.lines?.minutesLeft ?? null
            if (minutesLeft !== null && waiting > minutesLeft) continue
            const score =
              scorePlate(parts, budget, choices.likes.enjoymentWeight, choices.fiberWeight) -
              LINE_COST_PER_MINUTE * waiting
            const best = bestByMain.get(mainKey)
            if (best === undefined || score > best.score) bestByMain.set(mainKey, { parts, score })
          }
        }
      }
    }
  }
  return [...bestByMain.values()]
    .sort((first, second) => second.score - first.score)
    .slice(0, count)
    .map((best) => toPlate(best.parts))
}

/** The single best plate for the meal, or null when none fits. */
export function suggestPlate(meal: Meal, budget: MealBudget, choices: PlateChoices): Plate | null {
  return suggestPlates(meal, budget, choices, 1)[0] ?? null
}
