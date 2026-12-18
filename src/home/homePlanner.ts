// Meals to make at home, for break or any day away from the dining halls (Daniyal,
// 2026-12-17: "some structure over winter break"). Each idea is a simple recipe of home
// staples; the planner sizes its portions to what is left of the student's day, the same
// way plates are sized at the dining hall, and ranks the ideas by how well they fit.

import { addAmounts, scaleAmounts, type FoodAmounts } from '../foods/foodAmounts.ts'
import { foundFoodEntry } from '../foods/foundFood.ts'
import type { FoodKindChoices, LovableKind } from '../likes/foodKinds.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { restrictionProblems, type Restrictions } from '../profile/restrictions.ts'
import type { Targets } from '../profile/targets.ts'
import type { NewFood } from '../tracker/foodLog.ts'
import type { Nutrients } from '../tracker/nutrients.ts'
import homeFoods from './data/homeFoods.json' with { type: 'json' }
import { HOME_STAPLES, type HomeRole, type HomeStaple } from './homeStaples.ts'

export type HomeMealName = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack'
export const HOME_MEALS: HomeMealName[] = ['Breakfast', 'Lunch', 'Dinner', 'Snack']

/** A part of a recipe and how many portions it may take. */
type Part = { key: string; min: number; max: number; step: number }

type Recipe = {
  id: string
  name: string
  meals: HomeMealName[]
  parts: Part[]
  /** Kinds of food it is, for the student's loved and never-suggest kinds. */
  kinds: (LovableKind | 'seafood')[]
  /** How to make it, in one line. */
  how: string
}

const p = (key: string, min: number, max: number, step = 0.5): Part => ({ key, min, max, step })

export const RECIPES: Recipe[] = [
  {
    id: 'yogurtBowl',
    name: 'Greek yogurt bowl',
    meals: ['Breakfast', 'Snack'],
    parts: [
      p('greekYogurt', 0.5, 2),
      p('oats', 0, 2, 1),
      p('blueberries', 0, 1, 1),
      p('chia', 0, 1, 1),
    ],
    kinds: ['fruit'],
    how: 'Yogurt in a bowl, oats and berries on top, chia stirred in.',
  },
  {
    id: 'eggsToast',
    name: 'Eggs, toast, and fruit',
    meals: ['Breakfast'],
    parts: [p('eggs', 2, 4, 1), p('toast', 1, 2, 1), p('spinach', 0, 1, 1), p('orange', 0, 1, 1)],
    kinds: ['fruit', 'vegetables'],
    how: 'Scramble or boil the eggs with a handful of spinach; toast on the side.',
  },
  {
    id: 'proteinOats',
    name: 'Protein oatmeal',
    meals: ['Breakfast'],
    parts: [
      p('oats', 2, 4, 1),
      p('milk', 0.5, 1),
      p('greekYogurt', 0.5, 1.5),
      p('banana', 0, 1),
      p('peanutButter', 0, 1, 1),
    ],
    kinds: ['fruit'],
    how: 'Cook the oats in the milk, then stir in yogurt; banana and peanut butter on top.',
  },
  {
    id: 'tofuScramble',
    name: 'Tofu scramble and toast',
    meals: ['Breakfast'],
    parts: [
      p('tofu', 1, 2),
      p('toast', 1, 2, 1),
      p('spinach', 1, 1, 1),
      p('peppers', 0, 1, 1),
      p('blueberries', 0, 1, 1),
    ],
    kinds: ['tofu', 'vegetables'],
    how: 'Crumble the tofu into a hot pan with turmeric, spinach, and peppers; toast on the side.',
  },
  {
    id: 'chickenRice',
    name: 'Chicken, brown rice, and broccoli',
    meals: ['Lunch', 'Dinner'],
    parts: [
      p('chicken', 1, 2),
      p('brownRice', 1, 4, 1),
      p('broccoli', 1, 2, 1),
      p('oliveOil', 0, 2, 1),
    ],
    kinds: ['chicken', 'grilled', 'vegetables'],
    how: 'Bake or grill the chicken; roast the broccoli with the oil.',
  },
  {
    id: 'salmonPotato',
    name: 'Salmon, sweet potato, and green beans',
    meals: ['Lunch', 'Dinner'],
    parts: [p('salmon', 1, 2), p('sweetPotato', 1, 2, 1), p('greenBeans', 1, 2, 1)],
    kinds: ['fish', 'vegetables'],
    how: 'Bake the salmon and sweet potato together at 400°F for about 20 minutes.',
  },
  {
    id: 'turkeyBowl',
    name: 'Turkey taco bowl',
    meals: ['Lunch', 'Dinner'],
    parts: [
      p('turkey', 1, 2.5),
      p('brownRice', 0, 2, 1),
      p('blackBeans', 0.5, 1.5),
      p('peppers', 1, 1, 1),
      p('salsa', 0, 1, 1),
      p('avocado', 0, 1, 1),
    ],
    kinds: ['turkey', 'vegetables'],
    how: 'Brown the turkey with taco spices; layer over rice and beans with peppers and salsa.',
  },
  {
    id: 'tunaSandwich',
    name: 'Tuna sandwich and carrots',
    meals: ['Lunch'],
    parts: [
      p('tuna', 1, 2, 1),
      p('toast', 2, 2, 1),
      p('salad', 0, 1, 1),
      p('carrots', 1, 1, 1),
      p('apple', 0, 1, 1),
    ],
    kinds: ['fish', 'vegetables', 'fruit'],
    how: 'Tuna with a spoon of Greek yogurt instead of mayo, greens on whole wheat.',
  },
  {
    id: 'chickenWrap',
    name: 'Chicken hummus wrap',
    meals: ['Lunch'],
    parts: [
      p('chicken', 1, 2),
      p('tortilla', 1, 2, 1),
      p('hummus', 1, 2, 1),
      p('salad', 1, 1, 1),
      p('peppers', 0, 1, 1),
    ],
    kinds: ['chicken', 'mediterranean', 'vegetables'],
    how: 'Spread hummus on the tortilla, add sliced chicken, greens, and peppers, and roll.',
  },
  {
    id: 'lentilBowl',
    name: 'Lentil and quinoa bowl',
    meals: ['Lunch', 'Dinner'],
    parts: [
      p('lentils', 1, 2),
      p('quinoa', 0, 2, 1),
      p('spinach', 1, 1, 1),
      p('chickpeas', 0, 1, 1),
      p('edamame', 0, 2, 1),
      p('oliveOil', 0, 2, 1),
    ],
    kinds: ['mediterranean', 'vegetables'],
    how: 'Warm lentils and quinoa over spinach, with olive oil and lemon.',
  },
  {
    id: 'shrimpStirFry',
    name: 'Shrimp stir-fry',
    meals: ['Lunch', 'Dinner'],
    parts: [
      p('shrimp', 1, 2.5),
      p('brownRice', 1, 4, 1),
      p('mixedVeg', 1, 2, 1),
      p('edamame', 0, 1, 1),
      p('oliveOil', 0, 2, 1),
    ],
    kinds: ['seafood', 'vegetables'],
    how: 'Stir-fry shrimp and vegetables in the oil; go light on soy sauce, which is salty.',
  },
  {
    id: 'tofuStirFry',
    name: 'Tofu stir-fry',
    meals: ['Lunch', 'Dinner'],
    parts: [
      p('tofu', 1, 3),
      p('brownRice', 1, 4, 1),
      p('mixedVeg', 1, 2, 1),
      p('edamame', 0, 2, 1),
    ],
    kinds: ['tofu', 'vegetables'],
    how: 'Press and cube the tofu, crisp it in a pan, then add the vegetables.',
  },
  {
    id: 'tofuBurritoBowl',
    name: 'Tofu burrito bowl',
    meals: ['Lunch', 'Dinner'],
    parts: [
      p('tofu', 1, 3),
      p('brownRice', 0, 3, 1),
      p('blackBeans', 0.5, 2),
      p('peppers', 1, 1, 1),
      p('salsa', 0, 1, 1),
      p('avocado', 0, 1, 1),
    ],
    kinds: ['tofu', 'vegetables'],
    how: 'Crumble the tofu into a hot pan with cumin and chili; serve over rice and beans.',
  },
  {
    id: 'lentilPasta',
    name: 'Lentil pasta with greens',
    meals: ['Lunch', 'Dinner'],
    parts: [
      p('lentils', 1, 2.5),
      p('pasta', 1, 4, 1),
      p('spinach', 1, 1, 1),
      p('broccoli', 0, 1, 1),
      p('edamame', 0, 2, 1),
    ],
    kinds: ['vegetables'],
    how: 'Simmer cooked lentils in a no-salt-added tomato sauce; toss with the pasta and greens.',
  },
  {
    id: 'codTacos',
    name: 'Fish tacos',
    meals: ['Lunch', 'Dinner'],
    parts: [
      p('cod', 1, 2),
      p('tortilla', 1, 2, 1),
      p('salad', 0, 1, 1),
      p('salsa', 0, 1, 1),
      p('avocado', 0, 1, 1),
      p('blackBeans', 0, 1),
    ],
    kinds: ['fish', 'grilled'],
    how: 'Bake the cod with chili and lime; serve in warm tortillas with greens and salsa.',
  },
  {
    id: 'beefPotato',
    name: 'Lean burger bowl',
    meals: ['Dinner'],
    parts: [p('beef', 1, 2.5), p('potato', 1, 3, 1), p('salad', 1, 1, 1), p('brussels', 0, 1, 1)],
    kinds: ['beef', 'grilled', 'vegetables'],
    how: 'Pan-cook a 93% lean patty; baked potato and a side salad.',
  },
  {
    id: 'turkeyPasta',
    name: 'Turkey pasta',
    meals: ['Dinner'],
    parts: [p('turkey', 1, 2), p('pasta', 1, 4, 1), p('spinach', 1, 1, 1), p('broccoli', 0, 1, 1)],
    kinds: ['turkey'],
    how: 'Whole grain pasta with browned turkey, wilted spinach, and a no-salt-added sauce.',
  },
  {
    id: 'appleButter',
    name: 'Apple and peanut butter',
    meals: ['Snack'],
    parts: [p('apple', 1, 1, 1), p('peanutButter', 1, 2, 1)],
    kinds: ['fruit'],
    how: 'Slice the apple and dip.',
  },
  {
    id: 'hummusCarrots',
    name: 'Hummus and carrots',
    meals: ['Snack'],
    parts: [p('carrots', 1, 1, 1), p('hummus', 1, 2, 1)],
    kinds: ['mediterranean', 'vegetables'],
    how: 'Dip and go.',
  },
  {
    id: 'edamameSnack',
    name: 'Edamame',
    meals: ['Snack'],
    parts: [p('edamame', 1, 2, 1)],
    kinds: ['vegetables'],
    how: 'Microwave a cup from frozen; a pinch of salt at most.',
  },
  {
    id: 'eggsSnack',
    name: 'Hard-boiled eggs and fruit',
    meals: ['Snack'],
    parts: [p('eggs', 2, 3, 1), p('orange', 0, 1, 1)],
    kinds: ['fruit'],
    how: 'Boil a batch for the week.',
  },
]

/**
 * Sides a lunch or dinner may add when the recipe alone can't fill the meal (a day of two
 * meals needs bigger ones): a piece of fruit, and walnuts for omega-3s.
 * A recipe that already has one of them keeps its own amount.
 */
const SIDES: Part[] = [p('apple', 0, 1, 1), p('walnuts', 0, 3, 1)]

/** The recipe with the sides its meal may add. */
function withSides(recipe: Recipe, meal: HomeMealName): Recipe {
  if (meal !== 'Lunch' && meal !== 'Dinner') return recipe
  const has = new Set(recipe.parts.map((part) => part.key))
  return { ...recipe, parts: [...recipe.parts, ...SIDES.filter((side) => !has.has(side.key))] }
}

type StapleNumbers = { amounts: FoodAmounts; usdaName: string }
const NUMBERS = homeFoods as Record<string, StapleNumbers>
const STAPLES = new Map(HOME_STAPLES.map((staple) => [staple.key, staple]))

export function staple(key: string): HomeStaple & StapleNumbers {
  const found = STAPLES.get(key)
  const numbers = NUMBERS[key]
  if (!found || !numbers) throw new Error(`No home staple ${key}`)
  return { ...found, ...numbers }
}

/** What a meal at home should hold: its share of what is left of the day. */
export type HomeBudget = {
  calories: number
  proteinGrams: number
  carbGrams: number
  fatGrams: number
  fiberGrams: number
  sodiumMilligrams: number
  sugarGrams: number
  saturatedFatGrams: number
}

export type HomePart = {
  key: string
  name: string
  portions: number
  portion: string
  role: HomeRole
}

export type HomeMeal = {
  recipe: Recipe
  parts: HomePart[]
  amounts: FoodAmounts
  /** How well it fits; higher is better. */
  score: number
  /** Within the meal's sodium share; a meal over it comes after every meal under it. */
  underSodium: boolean
}

// The share of the day a snack at home aims for, at most.
const SNACK_SHARE = 0.12
// A meal may grow past its even share of the day by this much, to make up for a light meal
// earlier, and no more: with nothing logged by dinner, dinner was handed the whole day, one
// plate came to 2,100 mg of sodium (Daniyal, 2026-12-17: "it should be balanced").
const MAKE_UP = 1.25

/** The meals of a day at home, in order: three, or two for a student who has lunch and dinner. */
export function dayMeals(mealsPerDay: 2 | 3): HomeMealName[] {
  return mealsPerDay === 2 ? ['Lunch', 'Dinner'] : ['Breakfast', 'Lunch', 'Dinner']
}

/** How many of the day's meals are still ahead, this one included; a snack is outside them. */
export function mealsAhead(meal: HomeMealName, meals: HomeMealName[]): number {
  const index = meals.indexOf(meal)
  return index < 0 ? 0 : meals.length - index
}

/**
 * This meal's share of what is left of the day: the day's targets less what was eaten, split
 * over the meals still ahead, this one included, so following each meal's ideas adds up to the
 * day. No meal takes more than a quarter past its even share of the whole day, and the limits
 * (sodium, sugar, saturated fat) never go past their even share at all. A snack gets a small
 * share, never more than what is left.
 */
export function homeBudget(
  targets: Targets,
  eaten: Nutrients & { calories: number },
  meal: HomeMealName,
  meals: HomeMealName[] = dayMeals(3),
): HomeBudget {
  const snack = meal === 'Snack'
  const ahead = snack ? 1 : Math.max(1, mealsAhead(meal, meals))
  const evenShare = snack ? SNACK_SHARE : 1 / meals.length
  const growth = snack ? 1 : MAKE_UP
  // What is left of a goal, split over the meals ahead, at most its make-up share.
  // A number missing from what was eaten counts as none eaten, never as NaN.
  const goal = (target: number, used: number | undefined) =>
    Math.min(Math.max(0, target - (used ?? 0)) / ahead, target * evenShare * growth)
  const limit = (cap: number, used: number | undefined) =>
    Math.min(Math.max(0, cap - (used ?? 0)) / ahead, cap * evenShare)
  const calories = goal(targets.calories, eaten.calories)
  return {
    calories,
    proteinGrams: goal(targets.proteinGrams, eaten.proteinGrams),
    carbGrams: goal(targets.carbGrams, eaten.carbGrams),
    fatGrams: goal(targets.fatGrams, eaten.fatGrams),
    fiberGrams: goal(targets.fiberGrams, eaten.fiberGrams),
    sodiumMilligrams: limit(targets.sodiumGoalMilligrams, eaten.sodiumMilligrams),
    sugarGrams: limit(targets.addedSugarLimitGrams, eaten.sugarGrams),
    saturatedFatGrams: limit(targets.saturatedFatLimitGrams, eaten.saturatedFatGrams),
  }
}

// About a third of a usual day (2,300 mg sodium, 36 g added sugar, 20 g saturated fat, 70 g
// fat, 225 g carbs): the least a gap from a meal's budget is measured against, so a day whose
// fat or sodium is already used still ranks dinners by how much more they add, not all as
// endlessly off.
const TYPICAL_MEAL = { calories: 600, carbs: 75, fat: 23, sodium: 750, sugar: 12, saturatedFat: 6 }

/**
 * How far a meal is from its budget; 0 is a perfect fit. Protein short costs the most
 * (Daniyal: protein wins), then calories, going over the limits, and fiber short; carbs and
 * fat matter least. Omega-3s, which the dining halls rarely give, earn a little back.
 */
export function homeMealCost(amounts: FoodAmounts, budget: HomeBudget): number {
  const short = (amount: number, target: number) =>
    target <= 0 ? 0 : Math.max(0, (target - amount) / target)
  // Going over a limit is measured against at least a typical meal's share, so a day whose
  // limit is already used still ranks dinners by how much more they add, not all as endless.
  const over = (amount: number, limit: number, typical: number) =>
    Math.max(0, (amount - limit) / Math.max(limit, typical))
  const off = (amount: number, target: number, typical: number) =>
    Math.abs(amount - target) / Math.max(target, typical)
  const calories = amounts.calories
  return (
    10 * short(amounts.proteinGrams ?? 0, budget.proteinGrams) +
    4 * off(calories, budget.calories, TYPICAL_MEAL.calories / 6) +
    2 * over(calories, budget.calories, TYPICAL_MEAL.calories) +
    1 * off(amounts.carbGrams ?? 0, budget.carbGrams, TYPICAL_MEAL.carbs) +
    1 * off(amounts.fatGrams ?? 0, budget.fatGrams, TYPICAL_MEAL.fat) +
    3 * short(amounts.fiberGrams ?? 0, budget.fiberGrams) +
    6 * over(amounts.sodiumMilligrams ?? 0, budget.sodiumMilligrams, TYPICAL_MEAL.sodium) +
    4 *
      over(
        amounts.addedSugarGrams ?? amounts.sugarGrams ?? 0,
        budget.sugarGrams,
        TYPICAL_MEAL.sugar,
      ) +
    4 * over(amounts.saturatedFatGrams ?? 0, budget.saturatedFatGrams, TYPICAL_MEAL.saturatedFat) -
    Math.min(0.5, (amounts.omega3Grams ?? 0) / 4)
  )
}

/** Every amount of each part a recipe allows, as lists of portions. */
function* portionChoices(parts: Part[], chosen: number[] = []): Generator<number[]> {
  if (chosen.length === parts.length) {
    yield chosen
    return
  }
  const { min, max, step } = parts[chosen.length]
  for (let portions = min; portions <= max + 1e-9; portions += step)
    yield* portionChoices(parts, [...chosen, Math.round(portions * 100) / 100])
}

/** The amounts in a recipe at these portions. */
function amountsOf(parts: Part[], portions: number[]): FoodAmounts {
  return addAmounts(
    parts.map((part, index) => scaleAmounts(staple(part.key).amounts, portions[index])),
  )
}

/** The recipe's portions that best fit the budget, or null when it has none to offer. */
export function sizeRecipe(recipe: Recipe, budget: HomeBudget): HomeMeal | null {
  // Sodium is a firm limit: the best portions under it win over any portions above it.
  let best: { portions: number[]; cost: number; underSodium: boolean } | null = null
  for (const portions of portionChoices(recipe.parts)) {
    const amounts = amountsOf(recipe.parts, portions)
    const cost = homeMealCost(amounts, budget)
    const underSodium = (amounts.sodiumMilligrams ?? 0) <= budget.sodiumMilligrams
    if (
      best === null ||
      (underSodium && !best.underSodium) ||
      (underSodium === best.underSodium && cost < best.cost)
    )
      best = { portions, cost, underSodium }
  }
  if (best === null) return null
  const parts = recipe.parts
    .map((part, index) => {
      const food = staple(part.key)
      return {
        key: part.key,
        name: food.name,
        portions: best.portions[index],
        portion: food.portion,
        role: food.role,
      }
    })
    .filter((part) => part.portions > 0)
  return {
    recipe,
    parts,
    amounts: amountsOf(recipe.parts, best.portions),
    score: -best.cost,
    underSodium: best.underSodium,
  }
}

export type HomeChoices = {
  restrictions: Restrictions
  foodKinds: FoodKindChoices
  /** No red meat suggested: the week's limit is reached, or the profile has none. */
  noRedMeat: boolean
}

// At home, halal and kosher depend on what is bought, so only these diets are checked.
const HOME_DIETS = ['vegetarian', 'vegan']

/** Whether a recipe fits the student: restrictions, never-suggest kinds, and red meat. */
export function recipeFits(recipe: Recipe, choices: HomeChoices): boolean {
  const restrictions = {
    ...choices.restrictions,
    diets: choices.restrictions.diets.filter((diet) => HOME_DIETS.includes(diet)),
  }
  const required = recipe.parts.filter((part) => part.max > 0)
  for (const part of required) {
    const food = staple(part.key)
    // An optional part that breaks a restriction is dropped below, not the whole recipe.
    if (part.min > 0 && restrictionProblems(food.traits, restrictions).length > 0) return false
    if (part.min > 0 && food.redMeat && choices.noRedMeat) return false
  }
  const skipped: string[] = choices.foodKinds.skipped
  // "Fish and seafood" in the never-suggest list covers both.
  const seafood = recipe.kinds.includes('seafood') || recipe.kinds.includes('fish')
  if (skipped.includes('seafood') && seafood) return false
  return true
}

/** The recipe without optional parts the student can't have. */
function withoutProblemParts(recipe: Recipe, choices: HomeChoices): Recipe {
  const restrictions = {
    ...choices.restrictions,
    diets: choices.restrictions.diets.filter((diet) => HOME_DIETS.includes(diet)),
  }
  return {
    ...recipe,
    parts: recipe.parts.filter(
      (part) => restrictionProblems(staple(part.key).traits, restrictions).length === 0,
    ),
  }
}

// A loved kind of food moves a meal up by this much; a perfect fit scores 0.
const LOVED_BONUS = 0.4
// A recipe already eaten today moves down by this much, so the day is not one dish twice.
const REPEAT_COST = 3

/**
 * The best home meals for this meal, best first. Recipes already eaten today (by name, as
 * logged) come after the others that fit about as well.
 */
export function homeMeals(
  meal: HomeMealName,
  budget: HomeBudget,
  choices: HomeChoices,
  count = 3,
  eatenToday: string[] = [],
): HomeMeal[] {
  const loved: string[] = choices.foodKinds.loved
  const repeated = (recipe: Recipe) =>
    eatenToday.some((name) => name.startsWith(`${recipe.name} (home)`))
  return RECIPES.filter((recipe) => recipe.meals.includes(meal) && recipeFits(recipe, choices))
    .map((recipe) => sizeRecipe(withoutProblemParts(withSides(recipe, meal), choices), budget))
    .filter((sized): sized is HomeMeal => sized !== null)
    .map((sized) => ({
      ...sized,
      score:
        sized.score +
        (sized.recipe.kinds.some((kind) => loved.includes(kind)) ? LOVED_BONUS : 0) -
        (repeated(sized.recipe) ? REPEAT_COST : 0),
    }))
    .sort(
      (first, second) =>
        Number(second.underSodium) - Number(first.underSodium) || second.score - first.score,
    )
    .slice(0, count)
}

// What a gram of saturated fat costs a treat, against being 100% off its size: the dining
// hall treats weigh it the same way (plan/treats.ts), so chocolate does not crowd out the
// lean protein of the meal it comes with.
const TREAT_SATURATED_FAT_COST = 1 / 10

// Added sugar kept back for each meal still ahead (bread, a tortilla), when a treat is sized.
const MEAL_SUGAR_GRAMS = 3

/** The added sugar a treat may take: the day's limit less what was eaten and what meals need. */
export function sugarLeftForTreat(
  targets: Pick<Targets, 'addedSugarLimitGrams'>,
  eatenSugarGrams: number,
  mealsAheadCount: number,
): number {
  return Math.max(
    0,
    targets.addedSugarLimitGrams - eatenSugarGrams - MEAL_SUGAR_GRAMS * mealsAheadCount,
  )
}

// A treat past the day's added sugar left costs this much more than any treat inside it.
const TREAT_OVER_SUGAR_COST = 10

/**
 * The treat that fits a home meal: close to the size, with little saturated fat, and inside
 * the added sugar the day has left when one can be, in half-portion steps up to two portions.
 */
export function homeTreat(
  calories: number,
  restrictions: Restrictions,
  sugarLeftGrams = Infinity,
): HomePart | null {
  let best: { part: HomePart; cost: number } | null = null
  for (const food of HOME_STAPLES.filter((each) => each.role === 'treat')) {
    if (restrictionProblems(food.traits, { ...restrictions, diets: [] }).length > 0) continue
    const amounts = staple(food.key).amounts
    for (const portions of [0.5, 1, 1.5, 2]) {
      const cost =
        Math.abs(amounts.calories * portions - calories) / Math.max(calories, 1) +
        (amounts.saturatedFatGrams ?? 0) * portions * TREAT_SATURATED_FAT_COST +
        ((amounts.addedSugarGrams ?? 0) * portions > sugarLeftGrams ? TREAT_OVER_SUGAR_COST : 0)
      if (best === null || cost < best.cost)
        best = {
          part: { key: food.key, name: food.name, portions, portion: food.portion, role: 'treat' },
          cost,
        }
    }
  }
  return best?.part ?? null
}

/** A budget with the treat's calories and limits taken out first. */
export function budgetLessTreat(budget: HomeBudget, treat: FoodAmounts): HomeBudget {
  const left = (amount: number, used: number | undefined) => Math.max(0, amount - (used ?? 0))
  return {
    ...budget,
    calories: left(budget.calories, treat.calories),
    carbGrams: left(budget.carbGrams, treat.carbGrams),
    fatGrams: left(budget.fatGrams, treat.fatGrams),
    sugarGrams: left(budget.sugarGrams, treat.addedSugarGrams ?? treat.sugarGrams),
    saturatedFatGrams: left(budget.saturatedFatGrams, treat.saturatedFatGrams),
    sodiumMilligrams: left(budget.sodiumMilligrams, treat.sodiumMilligrams),
  }
}

/** A treat's amounts. */
export function treatAmounts(treat: HomePart): FoodAmounts {
  return scaleAmounts(staple(treat.key).amounts, treat.portions)
}

const FRACTIONS: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75 }
const PLURAL: Record<string, string> = {
  cup: 'cups',
  slice: 'slices',
  egg: 'eggs',
  tortilla: 'tortillas',
  can: 'cans',
  orange: 'oranges',
  'large cookie': 'large cookies',
}

/** "sweet potato" as "sweet potatoes" past one. */
function plural(name: string, amount: number): string {
  if (amount <= 1) return name
  return name.endsWith('o') ? `${name}es` : `${name}s`
}

/** 1.5 as "1½", 0.25 as "¼". */
function amountText(amount: number): string {
  const whole = Math.floor(amount + 1e-9)
  const rest = Math.round((amount - whole) * 4) / 4
  const fraction = Object.entries(FRACTIONS).find(([, value]) => value === rest)?.[0] ?? ''
  return whole === 0 && fraction !== '' ? fraction : `${whole}${fraction}`
}

/**
 * How much to make, as a person measures it: "6 oz cooked chicken breast", "2 cups plain
 * nonfat Greek yogurt", "½ cup dry oats".
 */
export function portionText(part: Pick<HomePart, 'portions' | 'portion' | 'name'>): string {
  const match = /^(\d+(?:\.\d+)?|[¼½¾])\s+(.*)$/.exec(part.portion)
  if (!match) return `${amountText(part.portions)} × ${part.portion} ${part.name}`
  const each = FRACTIONS[match[1]] ?? Number(match[1])
  const total = each * part.portions
  const rest = match[2]
  if (rest.startsWith('oz')) return `${amountText(total)} ${rest} ${part.name}`
  // "2 tortillas whole wheat tortilla" reads as "2 whole wheat tortillas", "¼ avocado avocado"
  // as "¼ avocado", and "2 small baked sweet potato" as "2 small baked sweet potatoes".
  if (part.name.endsWith(rest)) return `${amountText(total)} ${plural(part.name, total)}`
  // "1 large cookie chocolate chip cookie" reads as "1 large chocolate chip cookie".
  const unitWords = rest.split(' ')
  if (unitWords.length > 1 && part.name.endsWith(` ${unitWords.at(-1)}`))
    return `${amountText(total)} ${unitWords.slice(0, -1).join(' ')} ${plural(part.name, total)}`
  if (/^(small|medium)\b/.test(rest))
    return `${amountText(total)} ${rest} ${plural(part.name, total)}`
  // "cup cooked" → "cups cooked" past one; the unit is the first word or two.
  const unit = Object.keys(PLURAL).find((word) => rest === word || rest.startsWith(`${word} `))
  const words = unit && total > 1 ? `${PLURAL[unit]}${rest.slice(unit.length)}` : rest
  // "2 eggs eggs" reads as "2 eggs".
  const name = unit === 'egg' || unit === 'orange' ? '' : ` ${part.name}`
  return `${amountText(total)} ${words}${name}`
}

/** The meal as one food log entry, with every nutrient its staples have. */
export function homeMealFood(
  meal: Pick<HomeMeal, 'amounts'> & { recipe: Pick<Recipe, 'name'> },
  date: string,
  extra: FoodAmounts | null = null,
  name = meal.recipe.name,
): NewFood {
  const amounts = extra ? addAmounts([meal.amounts, extra]) : meal.amounts
  return foundFoodEntry(
    {
      id: 'home',
      name: `${name} (home)`,
      source: 'usda',
      sourceNote: 'USDA foods',
      portions: [],
      amounts,
    },
    { label: '', factor: 1 },
    1,
    date,
  )
}

/** The profile choices the Home planner follows. */
export function homeChoices(profile: Profile, redMeatLeft: number): HomeChoices {
  return {
    restrictions: profile.restrictions,
    foodKinds: profile.foodKinds,
    noRedMeat: profile.redMeatLimit === 'none' || redMeatLeft <= 0,
  }
}
