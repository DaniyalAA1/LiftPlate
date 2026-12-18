// Plans the day's meals together, so lunch and dinner add up (Daniyal, 2026-12-15: "if you
// recommend something for lunch there should be a connected dinner recommendation that
// will allow me to hit ALL goals", staying under limits that are harmful to pass). Each
// meal brings its best plates, one per main dish; every combination is scored as one day
// against what is left of the day, and each meal's plates are ranked by the best day they
// can be part of.

import type { LikeModel } from '../likes/learning.ts'
import type { LikesData } from '../likes/likesStorage.ts'
import type { Meal, Station } from '../menuTypes.ts'
import { MEAL_NAMES, type Profile } from '../profile/profileTypes.ts'
import { calculateTargets } from '../profile/targets.ts'
import { mealBudgetForDay, type DayLogs, type MealBudgetForDay } from '../tracker/dayPlan.ts'
import type { FoodEntry } from '../tracker/foodLog.ts'
import { ENJOYMENT_WEIGHTS, platesForMeal, type MealPlates } from './mealPlates.ts'
import { weeklyRedMeatMeals } from './redMeat.ts'
import {
  DAY_PROTEIN_FLOOR_SHARE,
  FIBER_WEIGHTS,
  plateMore,
  scorePlate,
  totalsOf,
  type HarmLines,
  type MealBudget,
  type Plate,
  type PlatePart,
} from './plateBuilder.ts'

// Plates each meal brings to the pairing: one per main dish, best first. Twelve each for
// lunch and dinner is 144 days to score, quick next to building the plates themselves.
export const PAIRING_CANDIDATES = 12

export type DaySlot = {
  meal: Meal
  toGo: boolean
  /** The ice cream bar of this meal's hall, when it differs from the day's usual hall. */
  selfServeBars?: Station[]
  /**
   * Narrows the meal's plates before the day is put together, such as to a main the student
   * picked; the meal's full list stays in `mealPlates`.
   */
  narrow?: (plates: Plate[]) => Plate[]
  /** Mains eaten in the last meals, which cost a plate a little, for variety. */
  recentMains?: string[]
}

export type DayPairingInput = {
  /** The meals still to plan today, in the order they are eaten. */
  slots: DaySlot[]
  selfServeBars: Station[]
  menuDate: string
  profile: Profile
  likesData: LikesData
  likesModel: LikeModel
  foods: FoodEntry[]
  logs: DayLogs
  snacksPerDay?: number
}

/** Another meal's plate in the best day a plate can be part of. */
export type DayPartner = { mealName: string; plate: Plate }

export type PairedMeal = {
  mealName: string
  /** The meal's plates, best day first; the first is part of the best day. */
  plates: Plate[]
  /** For each plate, the other meals' plates that make the best day with it. */
  partners: Map<Plate, DayPartner[]>
  /** What is left of the day for all the meals planned together. */
  dayBudget: MealBudget
  mealPlates: MealPlates
  forDay: MealBudgetForDay
}

/** Several meals' budgets added into one: what is left of the day for all of them. */
export function addBudgets(budgets: MealBudget[]): MealBudget {
  const total: MealBudget = {
    calories: 0,
    proteinGrams: 0,
    carbGrams: 0,
    fatGrams: 0,
    fiberGrams: 0,
    sodiumGoalMilligrams: 0,
    sugarLimitGrams: 0,
    saturatedFatLimitGrams: 0,
    more: {},
  }
  for (const budget of budgets) {
    total.calories += budget.calories
    total.proteinGrams += budget.proteinGrams
    total.carbGrams += budget.carbGrams
    total.fatGrams += budget.fatGrams
    total.fiberGrams += budget.fiberGrams
    total.sodiumGoalMilligrams += budget.sodiumGoalMilligrams
    total.sugarLimitGrams += budget.sugarLimitGrams
    total.saturatedFatLimitGrams += budget.saturatedFatLimitGrams
    for (const [key, amount] of Object.entries(budget.more) as [keyof MealBudget['more'], number][])
      total.more[key] = (total.more[key] ?? 0) + amount
  }
  return total
}

/**
 * What the day leaves for one plate once the plates planned with it are counted, so its bars
 * show its part of the day rather than an even share. Never below 1, so a bar always has a
 * target to measure against.
 */
export function budgetBeside(dayBudget: MealBudget, partners: Plate[]): MealBudget {
  const parts = partners.flatMap((plate) => plate.parts)
  const totals = totalsOf(parts)
  const more = plateMore(parts)
  const left = (target: number, used: number) => Math.max(1, target - used)
  return {
    calories: left(dayBudget.calories, totals.calories),
    proteinGrams: left(dayBudget.proteinGrams, totals.proteinGrams),
    carbGrams: left(dayBudget.carbGrams, totals.carbGrams),
    fatGrams: left(dayBudget.fatGrams, totals.fatGrams),
    fiberGrams: left(dayBudget.fiberGrams, totals.fiberGrams),
    sodiumGoalMilligrams: left(dayBudget.sodiumGoalMilligrams, totals.sodiumMilligrams),
    sugarLimitGrams: left(dayBudget.sugarLimitGrams, totals.sugarGrams),
    saturatedFatLimitGrams: left(dayBudget.saturatedFatLimitGrams, totals.saturatedFatGrams),
    more: Object.fromEntries(
      (Object.entries(dayBudget.more) as [keyof MealBudget['more'], number][]).map(
        ([key, target]) => [key, left(target, more[key] ?? 0)],
      ),
    ),
  }
}

/** Where a whole day's harm starts: at each limit, and for sodium at the cap above the aim. */
export function dayHarmLines(profile: Profile): HarmLines {
  const targets = calculateTargets(profile)
  return {
    limits: 1,
    proteinFloor: DAY_PROTEIN_FLOOR_SHARE,
    sodium: Math.max(1, targets.sodiumLimitMilligrams / targets.sodiumGoalMilligrams),
  }
}

/**
 * The usual meals not logged yet today that the hall serves, in the order they are eaten,
 * each to go if the profile says so.
 */
export function dayAheadSlots(
  menu: { meals: Meal[] },
  profile: Profile,
  logged: { mealName: string }[],
): DaySlot[] {
  return MEAL_NAMES.filter(
    (name) => profile.mealsEaten.includes(name) && !logged.some((meal) => meal.mealName === name),
  ).flatMap((name) => {
    const meal = menu.meals.find((served) => served.name === name)
    return meal ? [{ meal, toGo: profile.toGoMeals.includes(name) }] : []
  })
}

// A main from the last couple of meals costs a plate this much: about a sixth of a meal's
// protein, so a repeat wins only when the other mains fall well short.
const REPEAT_COST = 1

// A day that breaks a rule (red meat past the week's limit, or the same main twice) loses
// to any day that keeps them, but is still planned when no day can.
const RULE_BROKEN = 100

// A day over a firm limit (the sodium cap, added sugar, or saturated fat) loses to any day
// under all of them, as "Chosen together: under each limit when the menu allows it" says;
// when no day fits, the one least over wins. Less than a broken rule, more than any goal.
// Cholesterol is a soft aim and is not one of them (Daniyal, 2026-12-16).
const LIMIT_BROKEN = 20

/** How badly a day's dishes go over the day's firm limits: 0 when under all of them. */
function limitsBroken(parts: PlatePart[], dayBudget: MealBudget, harm: HarmLines): number {
  const totals = totalsOf(parts)
  const over = (amount: number, limit: number) =>
    // Compared as shown, so a day that reads "2,000 of 2,000 mg" is not over.
    limit > 0 && Math.round(amount) > Math.round(limit) ? 1 + (amount - limit) / limit : 0
  return (
    over(totals.sodiumMilligrams, dayBudget.sodiumGoalMilligrams * harm.sodium) +
    over(totals.sugarGrams, dayBudget.sugarLimitGrams) +
    over(totals.saturatedFatGrams, dayBudget.saturatedFatLimitGrams)
  )
}

function mainName(plate: Plate): string {
  return plate.parts.find((part) => part.role === 'main')?.item.name ?? ''
}

/**
 * How many rules a day breaks: each plate with red meat past what the week still allows,
 * and each main eaten twice in the day, counting meals already logged. Each meal checked the
 * week's red meat alone, so two plates could each take the last red-meat meal.
 */
function rulesBroken(day: Plate[], redMeatMealsLeft: number, eatenToday: Set<string>): number {
  const redMeat = day.filter((plate) =>
    plate.parts.some((part) => part.meat === 'red' || part.meat === 'processed'),
  ).length
  const mains = day.map((plate) => mainName(plate).toLowerCase())
  const eatenAgain = mains.filter((main) => eatenToday.has(main)).length
  return Math.max(0, redMeat - redMeatMealsLeft) + (mains.length - new Set(mains).size) + eatenAgain
}

// How much bigger the protein-heavy plates are: their protein share, and the calories, carbs,
// and fat that come with it. Limits stay the same.
const HEAVIER_PROTEIN = 1.35
const HEAVIER_ENERGY = 1.15

function proteinHeavier(budget: MealBudget): MealBudget {
  return {
    ...budget,
    calories: budget.calories * HEAVIER_ENERGY,
    proteinGrams: budget.proteinGrams * HEAVIER_PROTEIN,
    carbGrams: budget.carbGrams * HEAVIER_ENERGY,
    fatGrams: budget.fatGrams * HEAVIER_ENERGY,
  }
}

// How much less sodium the lighter plates aim for. On ISR 2026-12-16, with a 2,000 mg aim,
// every lunch plate had at least 1,260 mg and every dinner 1,230, so no day fit the cap.
const LIGHTER_SODIUM = 0.5

function lighterInSodium(budget: MealBudget): MealBudget {
  return { ...budget, sodiumGoalMilligrams: budget.sodiumGoalMilligrams * LIGHTER_SODIUM }
}

/** The same dishes and servings make the same plate, whichever budget built it. */
function plateKey(plate: Plate): string {
  return plate.parts.map((part) => `${part.item.id}x${part.servings}`).join(',')
}

/** Every way to pick one plate from each list. */
function* combinations(lists: Plate[][], picked: Plate[] = []): Generator<Plate[]> {
  if (picked.length === lists.length) {
    yield picked
    return
  }
  for (const plate of lists[picked.length]) yield* combinations(lists, [...picked, plate])
}

/** Plans the meals still ahead together; each meal's plates come ranked by the best day. */
export function pairDay(input: DayPairingInput): PairedMeal[] {
  const { profile } = input
  const built = input.slots.map((slot) => {
    const forDay = mealBudgetForDay(profile, slot.meal.name, input.logs, input.snacksPerDay)
    const mealPlates = platesForMeal({
      meal: slot.meal,
      selfServeBars: slot.selfServeBars ?? input.selfServeBars,
      menuDate: input.menuDate,
      profile,
      budget: forDay.adjusted.budget,
      likesData: input.likesData,
      likesModel: input.likesModel,
      foods: input.foods,
      toGo: slot.toGo,
      count: PAIRING_CANDIDATES,
    })
    const platesFor = (budget: MealBudget, treatOnTop = false) =>
      platesForMeal({
        treatOnTop,
        meal: slot.meal,
        selfServeBars: slot.selfServeBars ?? input.selfServeBars,
        menuDate: input.menuDate,
        profile,
        budget,
        likesData: input.likesData,
        likesModel: input.likesModel,
        foods: input.foods,
        toGo: slot.toGo,
        count: PAIRING_CANDIDATES,
      }).plates
    // Plates sized for a bigger share of the day's protein too, so one meal can make up
    // for another that can't reach its share without going over the sodium cap; and plates
    // with less sodium, so a salty meal always has a lighter one to pair with under the cap.
    const seen = new Set<string>()
    const both = [
      ...mealPlates.plates,
      ...platesFor(proteinHeavier(forDay.adjusted.budget)),
      ...platesFor(lighterInSodium(forDay.adjusted.budget)),
      // A treat's meal may also keep its usual plate with the treat on top, so another meal
      // makes the room: built inside the treat's meal alone, dinner on ISR 2026-12-15 traded
      // chicken for pizza and the day lost 22 g of protein.
      ...(mealPlates.treatOnPlate ? platesFor(forDay.adjusted.budget, true) : []),
    ].filter((plate) => {
      const key = plateKey(plate)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    const candidates = slot.narrow ? slot.narrow(both) : both
    return { slot, forDay, mealPlates, candidates }
  })
  // A meal with no plate that fits is left out of the day, not allowed to sink the rest.
  const planned = built.filter((meal) => meal.candidates.length > 0)
  const dayBudget = addBudgets(planned.map((meal) => meal.forDay.adjusted.budget))
  const harm = dayHarmLines(profile)
  const enjoyment = ENJOYMENT_WEIGHTS[profile.enjoymentBalance]
  const fiber = FIBER_WEIGHTS[profile.fiberPriority]
  const redMeatMealsLeft = Math.max(
    0,
    weeklyRedMeatMeals(profile.redMeatLimit) - (planned[0]?.mealPlates.redMeatMealsSoFar ?? 0),
  )

  const eatenToday = new Set(
    input.likesData.meals
      .filter((meal) => meal.date === input.menuDate)
      .flatMap((meal) => meal.dishes.map((dish) => dish.name.toLowerCase())),
  )

  // The best day each plate can be part of, and that day's other plates.
  const bestFor = new Map<Plate, { score: number; day: Plate[] }>()
  // The single best day, so every meal puts its part first even when two days tie: a lunch
  // tab and a dinner tab picking from different tied days would not add up.
  let bestDay: Plate[] = []
  let bestScore = -Infinity
  for (const day of combinations(planned.map((meal) => meal.candidates))) {
    const repeats = day.filter((plate, index) =>
      planned[index].slot.recentMains?.includes(mainName(plate)),
    ).length
    const parts = day.flatMap((plate) => plate.parts)
    const score =
      scorePlate(parts, dayBudget, enjoyment, fiber, harm) -
      RULE_BROKEN * rulesBroken(day, redMeatMealsLeft, eatenToday) -
      LIMIT_BROKEN * limitsBroken(parts, dayBudget, harm) -
      REPEAT_COST * repeats
    if (score > bestScore) {
      bestScore = score
      bestDay = day
    }
    for (const plate of day) {
      const best = bestFor.get(plate)
      if (best === undefined || score > best.score) bestFor.set(plate, { score, day })
    }
  }

  return built.map(({ slot, forDay, mealPlates, candidates }) => {
    const inBestDay = (plate: Plate) => (bestDay.includes(plate) ? 1 : 0)
    // One plate per main, its best: the plates sized for more protein can share a main with
    // the usual ones, and the options say each is built around a different main.
    const mainsShown = new Set<string>()
    const ranked = [...candidates]
      .sort(
        (first, second) =>
          inBestDay(second) - inBestDay(first) ||
          bestFor.get(second)!.score - bestFor.get(first)!.score,
      )
      .filter((plate) => {
        const main = mainName(plate)
        if (mainsShown.has(main)) return false
        mainsShown.add(main)
        return true
      })
    const partners = new Map(
      ranked.map((plate) => [
        plate,
        (bestDay.includes(plate) ? bestDay : bestFor.get(plate)!.day)
          .map((other, index) => ({ mealName: planned[index].slot.meal.name, plate: other }))
          .filter((partner) => partner.plate !== plate),
      ]),
    )
    return { mealName: slot.meal.name, plates: ranked, partners, dayBudget, mealPlates, forDay }
  })
}
