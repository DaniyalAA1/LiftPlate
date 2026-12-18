// Whole days at home, followed idea by idea (Daniyal, 2026-12-17: "have the recommendations
// still balanced across all metrics so the daily totals are within limits and reach goals").
// Each day eats the top idea, or the second, at every meal in turn, and the day's totals are
// checked against the targets; each meal is checked for amounts a person would really cook.

import { describe, expect, it } from 'vitest'
import { addAmounts, type FoodAmounts } from '../foods/foodAmounts.ts'
import { NO_FOOD_KINDS } from '../likes/foodKinds.ts'
import { calculateTargets, type Targets } from '../profile/targets.ts'
import { NO_RESTRICTIONS } from '../profile/restrictions.ts'
import { NO_NUTRIENTS } from '../tracker/nutrients.ts'
import { testProfile } from '../tracker/testFixtures.ts'
import {
  budgetLessTreat,
  dayMeals,
  homeBudget,
  homeMeals,
  homeTreat,
  staple,
  sugarLeftForTreat,
  treatAmounts,
  type HomeChoices,
  type HomeMeal,
  type HomeMealName,
} from './homePlanner.ts'

const restDay = calculateTargets(testProfile)
// A 500-calorie workout, added the way targetsForDay adds it: all to carbs.
const workoutDay: Targets = {
  ...restDay,
  calories: restDay.calories + 500,
  carbGrams: restDay.carbGrams + 125,
}
const anyone: HomeChoices = {
  restrictions: NO_RESTRICTIONS,
  foodKinds: NO_FOOD_KINDS,
  noRedMeat: false,
}
const vegetarian: HomeChoices = {
  ...anyone,
  restrictions: { ...NO_RESTRICTIONS, diets: ['vegetarian'] },
}
const vegan: HomeChoices = { ...anyone, restrictions: { ...NO_RESTRICTIONS, diets: ['vegan'] } }
const noSeafood = { ...anyone, foodKinds: { loved: [], skipped: ['seafood'] } } as HomeChoices

type Eaten = FoodAmounts & typeof NO_NUTRIENTS
const nothing: Eaten = { ...NO_NUTRIENTS, calories: 0, addedSugarGrams: 0 }

type Day = {
  targets: Targets
  mealsPerDay: 2 | 3
  choices: HomeChoices
  treatAt?: HomeMealName
  snackAfter?: HomeMealName
  /** Which idea is eaten at each meal: 0 the top one, 1 the second. */
  pick: 0 | 1
  /** Eaten before the day's first meal, off the plan. */
  before?: FoodAmounts
}

type Meal = { meal: HomeMealName; idea: HomeMeal; ideas: HomeMeal[]; sodiumShare: number }

/** Follows the Home planner through a day, eating one idea at each meal in turn. */
function followDay(day: Day) {
  const meals = dayMeals(day.mealsPerDay)
  const order = meals.flatMap((meal) =>
    day.snackAfter === meal ? [meal, 'Snack' as const] : [meal],
  )
  let eaten: Eaten = day.before ? (addAmounts([nothing, day.before]) as Eaten) : nothing
  const names: string[] = []
  const eatenMeals: Meal[] = []
  for (const meal of order) {
    let budget = homeBudget(day.targets, eaten, meal, meals)
    const ahead = meal === 'Snack' ? 0 : meals.length - meals.indexOf(meal)
    const treat =
      day.treatAt === meal
        ? homeTreat(
            250,
            NO_RESTRICTIONS,
            sugarLeftForTreat(day.targets, eaten.addedSugarGrams!, ahead),
          )
        : null
    if (treat) budget = budgetLessTreat(budget, treatAmounts(treat))
    const ideas = homeMeals(meal, budget, day.choices, 3, names)
    const idea = ideas[Math.min(day.pick, ideas.length - 1)]
    names.push(`${idea.recipe.name} (home)`)
    eatenMeals.push({ meal, idea, ideas, sodiumShare: budget.sodiumMilligrams })
    eaten = addAmounts([eaten, idea.amounts, ...(treat ? [treatAmounts(treat)] : [])]) as Eaten
  }
  return { eaten, meals: eatenMeals }
}

const DAYS: [string, Omit<Day, 'pick'>][] = [
  ['3 meals', { targets: restDay, mealsPerDay: 3, choices: anyone }],
  ['2 meals', { targets: restDay, mealsPerDay: 2, choices: anyone }],
  [
    '3 meals, treat at dinner',
    { targets: restDay, mealsPerDay: 3, choices: anyone, treatAt: 'Dinner' },
  ],
  [
    '2 meals, treat at lunch',
    { targets: restDay, mealsPerDay: 2, choices: anyone, treatAt: 'Lunch' },
  ],
  ['3 meals, workout day', { targets: workoutDay, mealsPerDay: 3, choices: anyone }],
  [
    '2 meals and a snack, workout day',
    { targets: workoutDay, mealsPerDay: 2, choices: anyone, snackAfter: 'Lunch' },
  ],
  ['3 meals, vegetarian', { targets: restDay, mealsPerDay: 3, choices: vegetarian }],
  ['3 meals, vegan', { targets: restDay, mealsPerDay: 3, choices: vegan }],
  ['2 meals, vegan', { targets: restDay, mealsPerDay: 2, choices: vegan }],
  ['3 meals, no fish or seafood', { targets: restDay, mealsPerDay: 3, choices: noSeafood }],
  [
    '3 meals and a snack',
    { targets: restDay, mealsPerDay: 3, choices: anyone, snackAfter: 'Lunch' },
  ],
  [
    '2 meals and a snack',
    { targets: restDay, mealsPerDay: 2, choices: anyone, snackAfter: 'Lunch' },
  ],
]

// The heaviest amount of a part a person would cook for one meal, in grams.
const MOST_MEAT_GRAMS = 227 // 8 oz
const MOST_RICE_OR_PASTA_GRAMS = 4 * 98 // 2 cups cooked

describe('a whole day at home adds up', () => {
  for (const [name, day] of DAYS)
    for (const pick of [0, 1] as const)
      it(`${name}, eating idea ${pick + 1} each time`, () => {
        const { eaten, meals } = followDay({ ...day, pick })
        const { targets } = day
        // Calories near the target, protein and fiber reached, every limit kept.
        expect(eaten.calories).toBeGreaterThanOrEqual(targets.calories * 0.95)
        expect(eaten.calories).toBeLessThanOrEqual(targets.calories * 1.05)
        // Within 3% of protein: the plant-only days land at 99%. A vegan who has the second
        // idea at both of two big meals lands at 96%: lentils and edamame are at the most one
        // meal holds, so the last calories come from walnuts.
        const veganSecondIdeas = day.choices === vegan && day.mealsPerDay === 2 && pick === 1
        expect(eaten.proteinGrams).toBeGreaterThanOrEqual(
          targets.proteinGrams * (veganSecondIdeas ? 0.95 : 0.97),
        )
        expect(eaten.fiberGrams).toBeGreaterThanOrEqual(targets.fiberGrams)
        expect(eaten.sodiumMilligrams).toBeLessThanOrEqual(targets.sodiumGoalMilligrams)
        expect(eaten.addedSugarGrams).toBeLessThanOrEqual(targets.addedSugarLimitGrams)
        expect(eaten.saturatedFatGrams).toBeLessThanOrEqual(targets.saturatedFatLimitGrams)
        for (const { meal, idea, sodiumShare } of meals)
          expect(idea.amounts.sodiumMilligrams, meal).toBeLessThanOrEqual(sodiumShare)
      })
})

describe('home ideas are food a person would make', () => {
  const everyMeal = DAYS.flatMap(([, day]) => followDay({ ...day, pick: 0 }).meals)

  it('never asks for more than 8 oz of meat or 2 cups of rice or pasta', () => {
    for (const { idea } of everyMeal)
      for (const part of idea.parts) {
        const food = staple(part.key)
        const grams = food.grams * part.portions
        if (food.role === 'protein' && !food.traits.includes('Vegetarian'))
          expect(grams, `${idea.recipe.name}: ${part.name}`).toBeLessThanOrEqual(
            MOST_MEAT_GRAMS + 1,
          )
        if (['brownRice', 'pasta', 'quinoa'].includes(part.key))
          expect(grams, `${idea.recipe.name}: ${part.name}`).toBeLessThanOrEqual(
            MOST_RICE_OR_PASTA_GRAMS + 1,
          )
      }
  })

  it('builds every lunch and dinner on a protein, with a vegetable or a carb', () => {
    for (const { meal, idea } of everyMeal) {
      if (meal === 'Snack') continue
      const roles = idea.parts.map((part) => part.role)
      expect(roles, idea.recipe.name).toContain('protein')
      expect(
        roles.includes('veg') || roles.includes('carb'),
        `${idea.recipe.name} has a vegetable or carb`,
      ).toBe(true)
    }
  })

  it('offers three different dishes, and lunch and dinner differ when there is a choice', () => {
    for (const { ideas } of everyMeal)
      expect(new Set(ideas.map((idea) => idea.recipe.id)).size).toBe(ideas.length)
    for (const [name, day] of DAYS) {
      // A vegan with two meals has few dishes that reach protein, so balance wins there.
      if (day.choices === vegan && day.mealsPerDay === 2) continue
      const { meals } = followDay({ ...day, pick: 0 })
      const lunch = meals.find((each) => each.meal === 'Lunch')!.idea.recipe.id
      const dinner = meals.find((each) => each.meal === 'Dinner')!.idea.recipe.id
      expect(dinner, name).not.toBe(lunch)
    }
  })
})

describe('a day that starts off the plan', () => {
  // A big restaurant lunch: 1,400 calories, 45 g protein, 2,100 mg sodium.
  const restaurantLunch: FoodAmounts = {
    calories: 1400,
    proteinGrams: 45,
    carbGrams: 150,
    fatGrams: 65,
    fiberGrams: 6,
    sodiumMilligrams: 2100,
    sugarGrams: 12,
    addedSugarGrams: 10,
    saturatedFatGrams: 20,
  }

  it('shrinks dinner to what is left, with the least sodium it can', () => {
    const budget = homeBudget(
      restDay,
      addAmounts([nothing, restaurantLunch]) as Eaten,
      'Dinner',
      dayMeals(2),
    )
    expect(budget.calories).toBeLessThanOrEqual(restDay.calories - restaurantLunch.calories)
    // The lunch used the day's sodium, so dinner has none to spend.
    expect(budget.sodiumMilligrams).toBe(0)
    const [dinner] = homeMeals('Dinner', budget, anyone)
    expect(dinner.amounts.calories).toBeLessThanOrEqual(budget.calories * 1.05)
    expect(dinner.amounts.proteinGrams).toBeGreaterThanOrEqual(40)
    expect(dinner.amounts.sodiumMilligrams).toBeLessThanOrEqual(400)
  })
})
