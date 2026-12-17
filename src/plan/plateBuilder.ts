// Builds the suggested plate for one meal: a main, a side, and, if there is room, a
// starch, with how many servings of each. It tries the most promising dishes in every
// combination and keeps the one that best fits that meal's share of the daily targets.

import { sugarTowardLimit } from '../foods/addedSugar.ts'
import { richInSolubleFiber } from '../foods/solubleFiber.ts'
import type { Meal, MenuItem, Nutrition } from '../menuTypes.ts'
import { isUnwanted, predictLike, type LikeModel } from '../likes/learning.ts'
import { restrictionProblems, type Restrictions } from '../profile/restrictions.ts'
import { meatKind, type MeatKind, type RedMeatAllowance } from './redMeat.ts'
import type { Targets } from '../profile/targets.ts'
import { MORE_WITH_DAILY, type MoreKey } from '../tracker/moreNutrients.ts'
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
  /**
   * The meal's share of each vitamin, mineral, and other nutrient with a daily amount, such
   * as cholesterol's 300 mg limit or calcium's 1,300 mg goal.
   */
  more: Partial<Record<MoreKey, number>>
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
// A scoop from the salad bar such as tuna or chicken salad is a protein, not a side, when a
// serving has real protein for its calories: ISR files both under salads, which left them
// out of the mains.
const PROTEIN_SALAD_CATEGORY = 'Salads & Salad Bar'
const PROTEIN_SALAD_MIN_GRAMS = 10
const PROTEIN_SALAD_MIN_GRAMS_PER_100_CALORIES = 5

function isProteinSalad(item: MenuItem): boolean {
  const protein = item.nutrition?.proteinGrams ?? 0
  const calories = item.nutrition?.calories ?? 0
  return (
    item.category === PROTEIN_SALAD_CATEGORY &&
    calories > 0 &&
    protein >= PROTEIN_SALAD_MIN_GRAMS &&
    (protein / calories) * 100 >= PROTEIN_SALAD_MIN_GRAMS_PER_100_CALORIES
  )
}

function isProteinDense(item: MenuItem): boolean {
  const protein = item.nutrition?.proteinGrams ?? 0
  const calories = item.nutrition?.calories ?? 0
  return calories > 0 && protein >= 10 && (protein / calories) * 100 >= 10
}

/** Whether a dish can fill a part of the plate, by its category (and protein, for salads). */
function fitsRole(role: BuiltRole, item: MenuItem): boolean {
  if (role === 'extraProtein' && isProteinDense(item)) return true
  if (role === 'main' || role === 'extraProtein') {
    return ROLE_CATEGORIES[role].includes(item.category) || isProteinSalad(item)
  }
  return ROLE_CATEGORIES[role].includes(item.category) && !isProteinSalad(item)
}
// A main served in portions this small (grams) may be taken four times.
const SMALL_SCOOP_GRAMS = 90
// How much reaching the protein share counts, next to about 1 for each of calories, carbs,
// fat, and fiber. Doubled to 6 when carbs and fat were added, so they never cost the protein
// share; raised to 10 when a third scoop of a starch made full carbs reachable, since 6 let a
// day trade 12 g of protein for carbs (Daniyal, 2026-12-17: "I need to hit my protein, hit
// my carbs, hit my fats, hit my cals", and protein comes first).
const PROTEIN_WEIGHT = 10
// Going over sodium, sugar, and saturated fat costs as much more as protein counts, so the
// raise moves protein ahead of calories, carbs, and fat but never ahead of harmful excess
// (Daniyal, 2026-12-16: protein wins, but not with "a crap ton of sodium").
const LIMIT_WEIGHT = PROTEIN_WEIGHT / 6

// A third scoop of a starch: two of quinoa or rice give about 80 g of carbs, and a student
// eating 2,700 calories in two meals needs about 156 g a meal. With two, Daniyal's days came
// in 60 to 80 g short of carbs.
const SERVING_CHOICES: Record<BuiltRole, number[]> = {
  main: [1, 2, 3],
  extraProtein: [1, 2],
  side: [1, 2],
  vegetable: [1, 2],
  starch: [1, 2, 3],
}
// Only the best dishes for each role are combined, which keeps the search quick. Protein
// dishes are ranked by nutrition; the others by nutrition and likes together, so a favorite
// side is not cut early. The top-up protein decides much of a day's protein, so it gets more
// choices, and sides and starches, which mostly add fiber and calories, fewer: on ISR's
// 2026-12-15 menu that took the day from 118 g to 139 g of protein and planned faster.
const CANDIDATES_PER_ROLE = 10
const SIDE_CANDIDATES = 6
const EXTRA_PROTEIN_CANDIDATES = 8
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
  /**
   * Dishes already eaten in another meal today, in lowercase. A plate built around one comes
   * after every other plate, so the same main is not suggested twice in a day.
   */
  eatenToday?: string[]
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
    more: Object.fromEntries(MORE_WITH_DAILY.map(({ key, daily }) => [key, share(daily)])),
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
      if (!fitsRole(role, item)) continue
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
        like: predictLike(likes.model, item.name, item.category).score,
        meat,
      })
    }
  }
  // Mains are judged by protein for their calories, sides and starches by fiber; sides and
  // starches are nudged up or down by how much the student is expected to like them.
  const isProtein = role === 'main' || role === 'extraProtein'
  const nutritionValue = (candidate: Candidate) => {
    const { calories, proteinGrams, fiberGrams, sodiumMilligrams } = candidate.nutrition
    // When fiber comes first, a main with beans or whole grains also ranks higher.
    const fiberBonus = isProtein ? (fiberGrams ?? 0) * 4 * (fiberWeight - 1) : 0
    const main = (isProtein ? (proteinGrams ?? 0) * 4 : (fiberGrams ?? 0) * 8) + fiberBonus
    return (main - (sodiumMilligrams ?? 0) / 100) / calories
  }
  const value = (candidate: Candidate) =>
    nutritionValue(candidate) + (likes.enjoymentWeight * likeShift(candidate.like)) / 4
  // The top-up protein is never red meat, so the plate's one red-meat portion is the only one.
  const usable = role === 'extraProtein' ? candidates.filter((c) => c.meat === null) : candidates
  const count =
    role === 'extraProtein'
      ? EXTRA_PROTEIN_CANDIDATES
      : role === 'vegetable'
        ? VEGETABLE_CANDIDATES
        : role === 'main'
          ? CANDIDATES_PER_ROLE
          : SIDE_CANDIDATES
  // Protein dishes make the list by nutrition alone, so liking a dish never pushes a better
  // protein off it (Daniyal, 2026-12-16: "if it's between flavor and protein, protein
  // wins"). Flavor still chooses among them when the plate is scored.
  const rank = isProtein ? nutritionValue : value
  return [...usable].sort((first, second) => rank(second) - rank(first)).slice(0, count)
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
    // What counts against the added-sugar limit, as everywhere plates are shown.
    sugarGrams: sum(sugarTowardLimit),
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

// Later meals make up for one that goes over its share, down to half of theirs (see
// mealAdjustment.ts), so a meal can take up to 1.5 shares and the day still stays under.
// Past that, the day goes over whatever comes later, which is where the real harm is.
const HARMFUL_SHARE = 1.5
const HARM_WEIGHT = 3

// Below this share of the meal's protein, a plate costs points steeply, like going far over
// a limit: on a cut, too little protein costs muscle (Daniyal, 2026-12-15: undereating can
// be harmful too). So a salty menu trades some protein for sodium, but not most of it. A
// whole day planned together holds a firmer floor, so liked dishes cannot pull it far short
// of protein either (Daniyal, 2026-12-16: being short on protein is "unacceptable").
const MEAL_PROTEIN_FLOOR_SHARE = 0.6
export const DAY_PROTEIN_FLOOR_SHARE = 0.85

/** The steep cost of a plate far short of its protein share (0 at or above the floor). */
function proteinShortCost(protein: number, share: number, floorShare: number): number {
  const floor = share * floorShare
  const short = floor > 0 ? Math.max(0, floor - protein) / floor : 0
  return HARM_WEIGHT * (short + short * short)
}

/**
 * The cost of going over a limit: a little for going over the meal's share, as always, and
 * a steep cost, growing faster the further over, past the point the day cannot recover
 * from (Daniyal, 2026-12-15: calories and macros first, but not at the expense of
 * nutrients that are harmful in excess).
 */
function overLimitCost(
  total: number,
  limit: number,
  weight: number,
  harmfulShare: number = HARMFUL_SHARE,
): number {
  const harmful = overShare(total, limit * harmfulShare)
  return weight * overShare(total, limit) + HARM_WEIGHT * (harmful + harmful * harmful)
}

/**
 * The plate's amount of each nutrient that has a daily amount (see MORE_WITH_DAILY). Only
 * dishes that list or estimate one count; a nutrient no dish gives is left out.
 */
export function plateMore(parts: PlatePart[]): Partial<Record<MoreKey, number>> {
  const totals: Partial<Record<MoreKey, number>> = {}
  for (const part of parts) {
    const more = part.item.nutrition?.more
    if (!more) continue
    for (const { key } of MORE_WITH_DAILY) {
      const amount = more[key]
      if (amount !== undefined) totals[key] = (totals[key] ?? 0) + amount * part.servings
    }
  }
  return totals
}

// Fiber from soluble-fiber foods earns up to this many points, when it reaches this share
// of the meal's fiber: about what soluble fiber makes up of a diet rich in oats, beans, and
// fruit. Small, like the vitamins', so these foods win only plates that are otherwise close.
const SOLUBLE_FIBER_WEIGHT = 0.5
const SOLUBLE_FIBER_SHARE = 0.4

// Vitamins and minerals reached, on average, add up to this many points: enough to choose
// between plates that are close on calories and macros, never enough to outweigh protein.
const VITAMIN_MINERAL_WEIGHT = 1.5

// The extra limits that steer plates. Trans fat is shown but does not steer: what labels
// list now is the natural kind in beef and dairy, since the US banned the industrial kind
// in 2018, and counting it would push out lean beef for little reason.
const STEERING_LIMITS: MoreKey[] = ['cholesterolMilligrams']

// Cholesterol in food is a soft aim, not a firm limit (Daniyal, 2026-12-16: "eat less than
// 300 mg if possible", but follow the science). The Dietary Guidelines dropped their 300 mg
// limit in 2015, and saturated fat, kept firmly under the AHA's 6% of calories, raises blood
// cholesterol more. So going over costs a little and never steeply: a scoop of chicken (18 g
// protein, 60 mg) is still worth taking when protein is short, shrimp (11 g, 105 mg) is not,
// and of two plates with the same protein the one with less cholesterol wins.
const CHOLESTEROL_WEIGHT = 1
// Daniyal (2026-12-16): protein must not come with "a crap ton of" cholesterol. Past this
// share of the aim (450 mg of 300 a day), going over costs steeply.
export const CHOLESTEROL_HARMFUL_SHARE = 1.5

// Flavor counts only once a plate reaches this share of its protein goal: between flavor and
// protein, protein wins (Daniyal, 2026-12-16). Liked and disliked dishes alike.
const PROTEIN_BEFORE_FLAVOR = 0.95
const GOAL_KEYS: MoreKey[] = MORE_WITH_DAILY.filter(({ kind }) => kind === 'goal').map(
  ({ key }) => key,
)
// The extra nutrients scoring looks at, goals first, in a fixed order.
const SCORED_KEYS: MoreKey[] = [...GOAL_KEYS, ...STEERING_LIMITS]

// Each dish's scored amounts for one serving, NaN where unknown, read once per dish: a
// meal's plates are scored tens of thousands of times, and reading every label each time
// made building plates three times slower.
const scoredAmountsByItem = new WeakMap<MenuItem, Float64Array>()

function scoredAmounts(item: MenuItem): Float64Array {
  let amounts = scoredAmountsByItem.get(item)
  if (amounts === undefined) {
    const more = item.nutrition?.more
    amounts = Float64Array.from(SCORED_KEYS, (key) => more?.[key] ?? Number.NaN)
    scoredAmountsByItem.set(item, amounts)
  }
  return amounts
}

// A plate's numbers in one array, so a plate is scored by adding its dishes' arrays rather
// than reading every label again: the search scores tens of thousands of plates a meal.
const AT_CALORIES = 0
const AT_PROTEIN = 1
const AT_CARBS = 2
const AT_FAT = 3
const AT_FIBER = 4
const AT_SUGAR = 5
const AT_SODIUM = 6
const AT_SATURATED_FAT = 7
// Each dish's like, weighted by its calories.
const AT_LIKE = 8
// Fiber from foods known for soluble fiber (solubleFiber.ts).
const AT_SOLUBLE_FIBER = 9
// Then each scored nutrient's amount, and how many dishes list it.
const AT_MORE = 10
const VECTOR_LENGTH = AT_MORE + 2 * SCORED_KEYS.length

const vectorByPart = new WeakMap<PlatePart, Float64Array>()

/** One part's numbers, for all its servings; read once per part. */
function partVector(part: PlatePart): Float64Array {
  let vector = vectorByPart.get(part)
  if (vector !== undefined) return vector
  vector = new Float64Array(VECTOR_LENGTH)
  const nutrition = part.item.nutrition
  const servings = part.servings
  const calories = (nutrition?.calories ?? 0) * servings
  vector[AT_CALORIES] = calories
  vector[AT_PROTEIN] = (nutrition?.proteinGrams ?? 0) * servings
  vector[AT_CARBS] = (nutrition?.carbGrams ?? 0) * servings
  vector[AT_FAT] = (nutrition?.totalFatGrams ?? 0) * servings
  vector[AT_FIBER] = (nutrition?.fiberGrams ?? 0) * servings
  vector[AT_SUGAR] = (nutrition ? (sugarTowardLimit(nutrition) ?? 0) : 0) * servings
  vector[AT_SODIUM] = (nutrition?.sodiumMilligrams ?? 0) * servings
  vector[AT_SATURATED_FAT] = (nutrition?.saturatedFatGrams ?? 0) * servings
  vector[AT_LIKE] = likeShift(part.like ?? 5) * calories
  if (richInSolubleFiber(part.item.name)) vector[AT_SOLUBLE_FIBER] = vector[AT_FIBER]
  const amounts = scoredAmounts(part.item)
  for (let index = 0; index < SCORED_KEYS.length; index++) {
    if (Number.isNaN(amounts[index])) continue
    vector[AT_MORE + 2 * index] = amounts[index] * servings
    vector[AT_MORE + 2 * index + 1] = 1
  }
  vectorByPart.set(part, vector)
  return vector
}

/** Puts first plus second (null adds nothing) into target. */
function addVectors(target: Float64Array, first: Float64Array, second: Float64Array | null) {
  if (second === null) target.set(first)
  else
    for (let index = 0; index < VECTOR_LENGTH; index++) target[index] = first[index] + second[index]
}

function plateVector(parts: PlatePart[]): Float64Array {
  const total = new Float64Array(VECTOR_LENGTH)
  for (const part of parts) addVectors(total, total, partVector(part))
  return total
}

/**
 * The vitamin and mineral points and the soft cholesterol cost of a plate. A goal counts up to
 * its full share; one no dish on the plate lists is left out of the average.
 */
function moreScore(vector: Float64Array, budget: MealBudget): number {
  let reachedTotal = 0
  let goalsKnown = 0
  let cost = 0
  for (let index = 0; index < SCORED_KEYS.length; index++) {
    const share = budget.more[SCORED_KEYS[index]]
    if (vector[AT_MORE + 2 * index + 1] === 0 || !share) continue
    const amount = vector[AT_MORE + 2 * index]
    if (index < GOAL_KEYS.length) {
      reachedTotal += Math.min(amount / share, 1)
      goalsKnown += 1
    } else {
      // Far over, past half again the aim, it costs steeply like the other harmful limits.
      const farOver = overShare(amount, share * CHOLESTEROL_HARMFUL_SHARE)
      cost +=
        CHOLESTEROL_WEIGHT * overShare(amount, share) + HARM_WEIGHT * (farOver + farOver * farOver)
    }
  }
  const reached = goalsKnown === 0 ? 0 : reachedTotal / goalsKnown
  return VITAMIN_MINERAL_WEIGHT * reached - cost
}

/**
 * Where the steep cost of going over starts, as a share of each limit. One meal's plate can
 * take up to 1.5 shares, since later meals make up for it; a whole day has nothing after it,
 * so its harm starts at the limit itself, and for sodium at the day's cap above the aim.
 * Protein's floor is where falling short starts to cost steeply, as a share of the goal.
 */
export type HarmLines = { limits: number; sodium: number; proteinFloor: number }

export const MEAL_HARM_LINES: HarmLines = {
  limits: HARMFUL_SHARE,
  sodium: HARMFUL_SHARE,
  proteinFloor: MEAL_PROTEIN_FLOOR_SHARE,
}

/**
 * Scores a plate against the meal's budget. Higher is better. Reaching the protein
 * share matters most, then fiber and landing near the calorie, carb, and fat shares
 * (protein comes first, as Daniyal chose), and falling far short of protein costs points
 * steeply. Going over the sodium, sugar, and saturated fat shares costs points, steeply
 * past what the day can make up for; going over the cholesterol share costs a little.
 * Reaching the vitamin and mineral shares, and fiber from soluble-fiber foods, adds a few
 * points. Liked dishes add points and disliked ones cost points, by how much of the plate's
 * calories they make up.
 */
export function scorePlate(
  parts: PlatePart[],
  budget: MealBudget,
  enjoymentWeight: number,
  fiberWeight: number = FIBER_WEIGHTS.standard,
  harm: HarmLines = MEAL_HARM_LINES,
): number {
  return scoreVector(plateVector(parts), budget, enjoymentWeight, fiberWeight, harm)
}

function scoreVector(
  vector: Float64Array,
  budget: MealBudget,
  enjoymentWeight: number,
  fiberWeight: number,
  harm: HarmLines,
): number {
  const protein = vector[AT_PROTEIN]
  const calories = vector[AT_CALORIES]
  const proteinReached = Math.min(protein / budget.proteinGrams, 1)
  const fiberReached = Math.min(vector[AT_FIBER] / budget.fiberGrams, 1)
  const calorieMiss = Math.abs(calories - budget.calories) / budget.calories
  const carbMiss = missShare(vector[AT_CARBS], budget.carbGrams)
  const fatMiss = missShare(vector[AT_FAT], budget.fatGrams)
  const likeOfPlate = vector[AT_LIKE] / Math.max(calories, 1)
  return (
    PROTEIN_WEIGHT * proteinReached -
    proteinShortCost(protein, budget.proteinGrams, harm.proteinFloor) +
    fiberWeight * fiberReached +
    SOLUBLE_FIBER_WEIGHT *
      Math.min(vector[AT_SOLUBLE_FIBER] / (budget.fiberGrams * SOLUBLE_FIBER_SHARE), 1) -
    1.5 * calorieMiss -
    carbMiss -
    fatMiss -
    overLimitCost(vector[AT_SODIUM], budget.sodiumGoalMilligrams, 2 * LIMIT_WEIGHT, harm.sodium) -
    // Natural sugar in fruit, vegetables, and plain dairy does not count (addedSugar.ts).
    overLimitCost(vector[AT_SUGAR], budget.sugarLimitGrams, LIMIT_WEIGHT, harm.limits) -
    overLimitCost(
      vector[AT_SATURATED_FAT],
      budget.saturatedFatLimitGrams,
      LIMIT_WEIGHT,
      harm.limits,
    ) +
    moreScore(vector, budget) +
    (proteinReached >= PROTEIN_BEFORE_FLAVOR ? enjoymentWeight * likeOfPlate : 0)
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
  const grams = candidate.nutrition.servingGrams
  // A small lean scoop (3 oz of chicken) may be taken four times, as a lifter would.
  if (
    role === 'main' &&
    !toGo &&
    candidate.meat === null &&
    grams !== null &&
    grams !== undefined &&
    grams > 0 &&
    grams <= SMALL_SCOOP_GRAMS
  ) {
    return [...choices, 4]
  }
  if (candidate.meat !== 'red' || redMeat.maxRedGramsPerMeal === Infinity) return choices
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
  const calorieCap = budget.calories * CALORIE_OVERSHOOT_ALLOWED
  const calorieFloor = budget.calories * CALORIE_FLOOR_SHARE
  // Running totals as dishes are added, reused for every plate.
  const withExtra = new Float64Array(VECTOR_LENGTH)
  const withSide = new Float64Array(VECTOR_LENGTH)
  const withVegetable = new Float64Array(VECTOR_LENGTH)
  const whole = new Float64Array(VECTOR_LENGTH)
  const vectorOf = (part: PlatePart | null) => (part === null ? null : partVector(part))
  for (const main of mains) {
    const mainKey = main.item.name.toLowerCase()
    // Any main may be topped up with a lean protein (more chicken, Greek yogurt): a red-meat
    // main is held to a small portion, and a hall's lean mains are often too salty to take
    // more of.
    const extras: (PlatePart | null)[] = [
      null,
      ...extraProteins.filter((extra) => extra.item.id !== main.item.id),
    ]
    for (const extra of extras) {
      addVectors(withExtra, partVector(main), vectorOf(extra))
      // The main stays the center of the plate: a top-up with more protein than the main
      // would be the same plate as the one built around it, offered twice.
      if (extra !== null && partVector(extra)[AT_PROTEIN] > partVector(main)[AT_PROTEIN]) continue
      // Plates over the calorie cap are skipped as early as possible, to keep the search quick.
      if (withExtra[AT_CALORIES] > calorieCap) continue
      // To go, the main and a top-up protein share the box's big half.
      if (choices.toGo && extra !== null && gramsOf(main) + gramsOf(extra) > SECTION_GRAMS.half) {
        continue
      }
      for (const side of sideChoices) {
        addVectors(withSide, withExtra, vectorOf(side))
        if (withSide[AT_CALORIES] > calorieCap) continue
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
          addVectors(withVegetable, withSide, vectorOf(vegetable))
          if (withVegetable[AT_CALORIES] > calorieCap) continue
          for (const starch of starches) {
            addVectors(whole, withVegetable, vectorOf(starch))
            const calories = whole[AT_CALORIES]
            if (calories > calorieCap || calories < calorieFloor) continue
            const parts = [main, extra, side, vegetable, starch].filter(
              (part): part is PlatePart => part !== null,
            )
            // At most one red-meat dish, so the per-meal cap holds across the plate.
            if (parts.filter((part) => part.meat === 'red').length > 1) continue
            const waiting = choices.lines ? lineMinutes(parts, choices.lines.minutesAt) : 0
            // A plate whose lines take longer than the time left to get food is not realistic.
            const minutesLeft = choices.lines?.minutesLeft ?? null
            if (minutesLeft !== null && waiting > minutesLeft) continue
            const score =
              scoreVector(
                whole,
                budget,
                choices.likes.enjoymentWeight,
                choices.fiberWeight ?? FIBER_WEIGHTS.standard,
                MEAL_HARM_LINES,
              ) -
              LINE_COST_PER_MINUTE * waiting
            const best = bestByMain.get(mainKey)
            if (best === undefined || score > best.score) bestByMain.set(mainKey, { parts, score })
          }
        }
      }
    }
  }
  const eatenToday = new Set(choices.eatenToday ?? [])
  const repeat = (key: string) => (eatenToday.has(key) ? 1 : 0)
  const proteinSets = new Set<string>()
  return [...bestByMain.entries()]
    .sort(
      ([firstKey, first], [secondKey, second]) =>
        repeat(firstKey) - repeat(secondKey) || second.score - first.score,
    )
    .map(([, best]) => best)
    .filter((best) => {
      // Two plates with the same proteins, swapped between main and top-up, are one choice.
      const proteins = best.parts
        .filter((part) => part.role === 'main' || part.role === 'extraProtein')
        .map((part) => part.item.name.toLowerCase())
        .sort()
        .join('+')
      if (proteinSets.has(proteins)) return false
      proteinSets.add(proteins)
      return true
    })
    .slice(0, count)
    .map((best) => toPlate(best.parts))
}

/** The single best plate for the meal, or null when none fits. */
export function suggestPlate(meal: Meal, budget: MealBudget, choices: PlateChoices): Plate | null {
  return suggestPlates(meal, budget, choices, 1)[0] ?? null
}
