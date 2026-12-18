// The plates suggested for one meal, with the student's restrictions, likes, red meat
// limit, and treat days. Shared by the meal's Suggested plates and the Whole day plan, so
// the two always suggest the same plate.

import type { LikeModel } from '../likes/learning.ts'
import {
  type LikesData,
  redMeatMealsInWeek,
  treatChoiceFor,
  treatMealsInWeek,
} from '../likes/likesStorage.ts'
import type { Meal, Station } from '../menuTypes.ts'
import type { EnjoymentBalance, Profile } from '../profile/profileTypes.ts'
import {
  FIBER_WEIGHTS,
  suggestPlates,
  type LineChoices,
  type MealBudget,
  type Plate,
} from './plateBuilder.ts'
import { calculateTargets } from '../profile/targets.ts'
import { redMeatAllowance, weekStart } from './redMeat.ts'
import { budgetAfterTreat, chooseTreat, treatIsDue, withTreat } from './treats.ts'

// How much a fully loved or hated plate moves its score, next to up to about 4 points
// for nutrition.
export const ENJOYMENT_WEIGHTS: Record<EnjoymentBalance, number> = {
  nutrition: 0.5,
  balanced: 1.5,
  enjoyment: 3,
}

export type MealPlatesInput = {
  meal: Meal
  /** The ice cream bar's soft serve can be a treat. */
  selfServeBars: Station[]
  menuDate: string
  profile: Profile
  budget: MealBudget
  likesData: LikesData
  likesModel: LikeModel
  /** Food logged on Today; red meat among it counts toward the week's limit. */
  foods: { date: string; name: string }[]
  toGo: boolean
  /** How many plates, each around a different main; three when left out. */
  count?: number
  /** Expected lines and time left; left out (as on the Whole day) to ignore lines. */
  lines?: LineChoices
  /**
   * Builds the plate on the meal's whole budget and adds the treat on top, for a day planned
   * together, where another meal can make the room instead.
   */
  treatOnTop?: boolean
}

export type MealPlates = {
  plates: Plate[]
  redMeatMealsSoFar: number
  treatsSoFar: number
  treatDue: boolean
  /** The student's own choice for this meal: a treat added (true), skipped (false), or none. */
  treatChoice: boolean | null
  /** True when the plates include the treat; false when nothing fit around it. */
  treatOnPlate: boolean
}

/** The dishes eaten in the day's other logged meals, in lowercase. */
export function dishesEatenToday(likesData: LikesData, date: string, mealName: string): string[] {
  return likesData.meals
    .filter((meal) => meal.date === date && meal.mealName !== mealName)
    .flatMap((meal) => meal.dishes.map((dish) => dish.name.toLowerCase()))
}

/** The best plates for a meal, best first, with how the week's red meat and treats stand. */
export function platesForMeal(input: MealPlatesInput): MealPlates {
  const { meal, menuDate, profile, budget, likesData, likesModel, toGo } = input
  const redMeatMealsSoFar = redMeatMealsInWeek(
    likesData,
    weekStart(menuDate),
    weekStart,
    { date: menuDate, mealName: meal.name },
    input.foods,
  )
  const choices = {
    restrictions: profile.restrictions,
    likes: { model: likesModel, enjoymentWeight: ENJOYMENT_WEIGHTS[profile.enjoymentBalance] },
    redMeat: redMeatAllowance(profile.redMeatLimit, redMeatMealsSoFar),
    toGo,
    fiberWeight: FIBER_WEIGHTS[profile.fiberPriority],
    lines: input.lines,
    eatenToday: dishesEatenToday(likesData, menuDate, meal.name),
  }
  const treatsSoFar = treatMealsInWeek(likesData, weekStart(menuDate), weekStart, {
    date: menuDate,
    mealName: meal.name,
  })
  const treatChoice = treatChoiceFor(likesData, menuDate, meal.name)
  const treatDue = treatIsDue(
    profile.sweetTreats,
    meal.name,
    profile.mealsEaten,
    menuDate,
    treatsSoFar,
    treatChoice,
  )
  const targets = calculateTargets(profile)
  const treat = treatDue
    ? chooseTreat(
        meal,
        input.selfServeBars,
        profile.sweetTreats.size,
        profile.restrictions,
        likesModel,
        toGo,
        {
          sugarGrams: targets.addedSugarLimitGrams,
          saturatedFatGrams: targets.saturatedFatLimitGrams,
        },
      )
    : null
  // The treat is set aside first; if nothing else fits around it, the plate goes without.
  const platesAroundTreat = treat
    ? suggestPlates(
        meal,
        input.treatOnTop ? budget : budgetAfterTreat(budget, treat),
        choices,
        input.count,
      ).map((plate) => withTreat(plate, treat))
    : []
  const treatOnPlate = platesAroundTreat.length > 0
  return {
    plates: treatOnPlate ? platesAroundTreat : suggestPlates(meal, budget, choices, input.count),
    redMeatMealsSoFar,
    treatsSoFar,
    treatDue,
    treatChoice,
    treatOnPlate,
  }
}
