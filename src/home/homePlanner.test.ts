import { describe, expect, it } from 'vitest'
import { NO_FOOD_KINDS } from '../likes/foodKinds.ts'
import { calculateTargets } from '../profile/targets.ts'
import { NO_RESTRICTIONS } from '../profile/restrictions.ts'
import { NO_NUTRIENTS } from '../tracker/nutrients.ts'
import { testProfile } from '../tracker/testFixtures.ts'
import { homeTips, restaurantPicks } from './eatingOut.ts'
import {
  HOME_MEALS,
  dayMeals,
  homeBudget,
  homeMealFood,
  homeMeals,
  homeTreat,
  portionText,
  RECIPES,
  staple,
  type HomeChoices,
} from './homePlanner.ts'
import { HOME_STAPLES } from './homeStaples.ts'

const targets = calculateTargets(testProfile)
const anyone: HomeChoices = {
  restrictions: NO_RESTRICTIONS,
  foodKinds: NO_FOOD_KINDS,
  noRedMeat: false,
}
const nothingEaten = { ...NO_NUTRIENTS, calories: 0 }

/** Plans breakfast, lunch, and dinner in turn, eating the best idea each time. */
function planDay(choices: HomeChoices) {
  let eaten = { ...nothingEaten }
  for (const meal of HOME_MEALS.filter((each) => each !== 'Snack')) {
    const [best] = homeMeals(meal, homeBudget(targets, eaten, meal), choices)
    const add = (key: keyof typeof NO_NUTRIENTS) => eaten[key] + (best.amounts[key] ?? 0)
    eaten = {
      calories: eaten.calories + best.amounts.calories,
      proteinGrams: add('proteinGrams'),
      carbGrams: add('carbGrams'),
      fatGrams: add('fatGrams'),
      fiberGrams: add('fiberGrams'),
      sugarGrams: add('sugarGrams'),
      saturatedFatGrams: add('saturatedFatGrams'),
      sodiumMilligrams: add('sodiumMilligrams'),
    }
  }
  return eaten
}

describe('the home staples', () => {
  it('each has its USDA numbers, and every recipe uses known staples', () => {
    for (const food of HOME_STAPLES) {
      const numbers = staple(food.key).amounts
      expect(numbers.calories, food.key).toBeGreaterThan(0)
      expect(numbers.proteinGrams, food.key).toBeTypeOf('number')
    }
    for (const recipe of RECIPES)
      for (const part of recipe.parts) expect(() => staple(part.key)).not.toThrow()
  })
})

describe('a day at home', () => {
  it('reaches protein and fiber, near calories, and under the sodium cap', () => {
    const day = planDay(anyone)
    expect(day.proteinGrams).toBeGreaterThanOrEqual(targets.proteinGrams)
    expect(day.fiberGrams).toBeGreaterThanOrEqual(targets.fiberGrams)
    expect(day.calories).toBeGreaterThan(targets.calories * 0.9)
    expect(day.calories).toBeLessThan(targets.calories * 1.08)
    expect(day.sodiumMilligrams).toBeLessThanOrEqual(targets.sodiumLimitMilligrams)
    expect(day.sugarGrams).toBeLessThanOrEqual(targets.addedSugarLimitGrams * 1.5)
  })

  it('still reaches protein for a vegan, with only plant foods', () => {
    const vegan = { ...anyone, restrictions: { ...NO_RESTRICTIONS, diets: ['vegan' as const] } }
    for (const meal of HOME_MEALS) {
      for (const idea of homeMeals(meal, homeBudget(targets, nothingEaten, meal), vegan))
        for (const part of idea.parts) expect(staple(part.key).traits, part.key).toContain('Vegan')
    }
    expect(planDay(vegan).proteinGrams).toBeGreaterThan(targets.proteinGrams * 0.8)
  })

  it('leaves out never-suggest fish and seafood, allergens, and red meat past the limit', () => {
    const choices: HomeChoices = {
      restrictions: { ...NO_RESTRICTIONS, avoid: ['Eggs', 'Peanuts'] },
      foodKinds: { loved: [], skipped: ['seafood'] },
      noRedMeat: true,
    }
    for (const meal of HOME_MEALS)
      for (const idea of homeMeals(meal, homeBudget(targets, nothingEaten, meal), choices, 20)) {
        const keys = idea.parts.map((part) => part.key)
        for (const key of ['salmon', 'cod', 'tuna', 'shrimp', 'eggs', 'peanutButter', 'beef'])
          expect(keys, idea.recipe.name).not.toContain(key)
      }
  })

  it('shares what is left over the meals still ahead, and a full day leaves nothing', () => {
    const lunch = homeBudget(targets, nothingEaten, 'Lunch', dayMeals(2))
    expect(lunch.calories).toBeCloseTo(targets.calories / 2)
    const full = { ...nothingEaten, calories: targets.calories + 300, proteinGrams: 300 }
    expect(homeBudget(targets, full, 'Dinner').calories).toBe(0)
    expect(homeBudget(targets, full, 'Snack').calories).toBe(0)
    // A snack is small, even early in the day.
    expect(homeBudget(targets, nothingEaten, 'Snack').calories).toBeLessThanOrEqual(
      targets.calories * 0.12 + 1,
    )
  })

  it('never hands one meal the whole day when nothing was logged before it', () => {
    // Daniyal, 2026-12-17: dinner with nothing logged was sized to the whole day, and the
    // meal they picked held 2,100 mg of sodium.
    const dinner = homeBudget(targets, nothingEaten, 'Dinner')
    expect(dinner.calories).toBeLessThanOrEqual((targets.calories / 3) * 1.25 + 1)
    expect(dinner.sodiumMilligrams).toBeLessThanOrEqual(targets.sodiumGoalMilligrams / 3 + 1)
    for (const idea of homeMeals('Dinner', dinner, anyone, 20))
      expect(idea.amounts.sodiumMilligrams, idea.recipe.name).toBeLessThanOrEqual(
        dinner.sodiumMilligrams,
      )
  })

  it('logs a meal with every nutrient, a treat included', () => {
    const [idea] = homeMeals('Dinner', homeBudget(targets, nothingEaten, 'Dinner'), anyone)
    const treat = homeTreat(250, NO_RESTRICTIONS)!
    const food = homeMealFood(idea, '2026-12-20', staple(treat.key).amounts)
    expect(food.name).toBe(`${idea.recipe.name} (home)`)
    expect(food.calories).toBe(
      Math.round(idea.amounts.calories + staple(treat.key).amounts.calories),
    )
    expect(food.more?.omega3Grams).toBeTypeOf('number')
    expect(food.sodiumMilligrams).toBeTypeOf('number')
  })

  it('finds a treat near the size that fits the restrictions', () => {
    const treat = homeTreat(250, { ...NO_RESTRICTIONS, avoid: ['Milk'] })
    // Every home treat has milk but the cookie, which does too; none is left.
    expect(treat).toBeNull()
    const any = homeTreat(150, NO_RESTRICTIONS)!
    expect(Math.abs(staple(any.key).amounts.calories * any.portions - 150)).toBeLessThan(40)
  })
})

describe('portionText', () => {
  it('says amounts the way a person measures them', () => {
    expect(portionText({ portions: 1.5, portion: '4 oz cooked', name: 'chicken breast' })).toBe(
      '6 oz cooked chicken breast',
    )
    expect(portionText({ portions: 2, portion: '1 cup', name: 'Greek yogurt' })).toBe(
      '2 cups Greek yogurt',
    )
    expect(portionText({ portions: 2, portion: '¼ cup dry', name: 'oats' })).toBe('½ cup dry oats')
    expect(portionText({ portions: 3, portion: '1 egg', name: 'eggs' })).toBe('3 eggs')
    expect(portionText({ portions: 1.5, portion: '½ cup cooked', name: 'rice' })).toBe(
      '¾ cup cooked rice',
    )
  })

  it('never says the food twice', () => {
    const text = (portions: number, portion: string, name: string) =>
      portionText({ portions, portion, name })
    expect(text(1, '¼ avocado', 'avocado')).toBe('¼ avocado')
    expect(text(2, '1 tortilla', 'whole wheat tortilla')).toBe('2 whole wheat tortillas')
    expect(text(2, '1 small baked', 'sweet potato')).toBe('2 small baked sweet potatoes')
    expect(text(1, '1 large cookie', 'chocolate chip cookie')).toBe('1 large chocolate chip cookie')
    expect(text(1, '½ oz', 'walnuts')).toBe('½ oz walnuts')
  })
})

describe('eating out', () => {
  const item = (name: string, calories: number, protein: number, sodium: number) => ({
    id: name,
    name,
    source: 'restaurant' as const,
    sourceNote: '',
    portions: [{ label: '1 serving', factor: 1 }],
    amounts: {
      calories,
      proteinGrams: protein,
      carbGrams: (calories - protein * 4) / 8,
      fatGrams: (calories - protein * 4) / 18,
      fiberGrams: 4,
      sodiumMilligrams: sodium,
      sugarGrams: 5,
      saturatedFatGrams: 4,
    },
  })

  it('puts the protein-rich, sensible-sodium meal first and skips sides and drinks', () => {
    const budget = homeBudget(targets, nothingEaten, 'Dinner', dayMeals(2))
    const picks = restaurantPicks(
      [
        item('Mac and Cheese Bowl', 980, 30, 2400),
        item('Grilled Chicken Salad', 520, 45, 900),
        item('Chocolate Shake', 800, 15, 400),
        item('Side of Ranch', 140, 1, 300),
      ],
      budget,
      false,
    )
    expect(picks.map((pick) => pick.food.name)).toEqual([
      'Grilled Chicken Salad',
      'Mac and Cheese Bowl',
    ])
  })

  it('tips follow the day: protein to go, and no "eat less" for disordered eating', () => {
    const eaten = {
      ...nothingEaten,
      calories: targets.calories,
      sodiumMilligrams: 1800,
      omega3Grams: 0,
    }
    const tips = homeTips({ conditions: [] }, targets, eaten, 1)
    expect(tips[0]).toMatch(/g of protein to go/)
    expect(tips.some((tip) => tip.startsWith('Sodium is at 1,800'))).toBe(true)
    expect(tips.some((tip) => tip.includes('calories are used'))).toBe(true)
    const careful = homeTips({ conditions: ['disorderedEating'] }, targets, eaten, 1)
    expect(careful.some((tip) => tip.includes('calories are used'))).toBe(false)
  })
})
