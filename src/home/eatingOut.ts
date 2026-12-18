// Eating out and tips for days away from the dining halls: the best orders at a chain
// restaurant for what is left of the day, and a few plain tips from the day's numbers.

import type { FoundFood } from '../foods/foundFood.ts'
import type { Profile } from '../profile/profileTypes.ts'
import type { Targets } from '../profile/targets.ts'
import type { Nutrients } from '../tracker/nutrients.ts'
import { homeMealCost, type HomeBudget } from './homePlanner.ts'

// Sauces, sides, and drinks are left out of a meal's picks.
const SMALLEST_MEAL_CALORIES = 250
const SMALLEST_SNACK_CALORIES = 80
const DRINK = /\b(coffee|latte|tea|soda|cola|lemonade|shake|smoothie|juice|frappuccino|water)\b/i

export type RestaurantPick = { food: FoundFood; cost: number }

/**
 * The restaurant's items that best fit this meal, best first, scored like a home meal:
 * protein first, then calories, the limits, and fiber.
 */
export function restaurantPicks(
  foods: FoundFood[],
  budget: HomeBudget,
  snack: boolean,
  count = 5,
): RestaurantPick[] {
  const smallest = snack ? SMALLEST_SNACK_CALORIES : SMALLEST_MEAL_CALORIES
  const seen = new Set<string>()
  return foods
    .filter((food) => food.amounts.calories >= smallest && !DRINK.test(food.name))
    .filter((food) => {
      const key = food.name.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map((food) => ({ food, cost: homeMealCost(food.amounts, budget) }))
    .sort((first, second) => first.cost - second.cost)
    .slice(0, count)
}

/** Plain tips for the rest of the day, from what was eaten and what is left. */
export function homeTips(
  profile: Pick<Profile, 'conditions'>,
  targets: Targets,
  eaten: Nutrients & { calories: number; omega3Grams: number },
  mealsLeft: number,
): string[] {
  const tips: string[] = []
  const careful = profile.conditions.includes('disorderedEating')
  const proteinLeft = targets.proteinGrams - eaten.proteinGrams
  const fiberLeft = targets.fiberGrams - eaten.fiberGrams
  const round = (amount: number) => Math.round(amount).toLocaleString('en-US')

  if (proteinLeft > 0 && mealsLeft > 0) {
    tips.push(
      `${round(proteinLeft)} g of protein to go${mealsLeft > 1 ? `, about ${round(proteinLeft / mealsLeft)} g a meal` : ''}. Build each meal around a lean protein first: chicken, fish, Greek yogurt, eggs, tofu, or lentils.`,
    )
  }
  if (fiberLeft >= 10) {
    tips.push(
      `${round(fiberLeft)} g of fiber to go. Beans, lentils, berries, oats, and chia close it fastest.`,
    )
  }
  if (eaten.sodiumMilligrams >= targets.sodiumGoalMilligrams * 0.7) {
    tips.push(
      `Sodium is at ${round(eaten.sodiumMilligrams)} of ${round(targets.sodiumLimitMilligrams)} mg. Cook without added salt, and go easy on soy sauce, deli meat, and canned soup.`,
    )
  }
  if (eaten.sugarGrams >= targets.addedSugarLimitGrams * 0.75) {
    tips.push(
      `Added sugar is at ${round(eaten.sugarGrams)} of ${round(targets.addedSugarLimitGrams)} g, so keep any treat later today small.`,
    )
  }
  if (eaten.omega3Grams < 1) {
    tips.push(
      'Omega-3s: fish twice a week covers them (salmon has about 3 g a fillet); walnuts and chia help on other days.',
    )
  }
  if (!careful && eaten.calories >= targets.calories * 0.9 && mealsLeft > 0) {
    tips.push(
      'Most of today’s calories are used. Vegetables and lean protein fill you up for few calories.',
    )
  }
  tips.push(
    'Eating out: grilled over fried, sauce and dressing on the side, double the protein if you can, and vegetables or a salad instead of fries. Restaurant meals often carry 1,500 mg of sodium or more.',
  )
  tips.push(
    'On break, three meals at about the same times each day makes it easier: plan tomorrow’s protein tonight and keep Greek yogurt, eggs, and frozen vegetables in the fridge.',
  )
  return tips
}
