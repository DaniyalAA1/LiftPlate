import { describe, expect, it } from 'vitest'
import type { Meal, MenuItem } from '../menuTypes.ts'
import { NO_RESTRICTIONS, type Restrictions } from '../profile/restrictions.ts'
import { redMeatAllowance, type RedMeatAllowance } from './redMeat.ts'
import { learnLikes } from '../likes/learning.ts'
import {
  FIBER_WEIGHTS,
  mealBudget,
  scorePlate,
  suggestPlate,
  suggestPlates,
  type LikeSettings,
  type MealBudget,
} from './plateBuilder.ts'
import type { Targets } from '../profile/targets.ts'

function dish(
  id: number,
  name: string,
  category: string,
  calories: number,
  protein: number,
  fiber: number,
  traits: string[] = [],
): MenuItem {
  return {
    id,
    name,
    category,
    servingSize: 'Serving',
    traits,
    nutrition: {
      calories,
      proteinGrams: protein,
      fiberGrams: fiber,
      sugarGrams: 1,
      sodiumMilligrams: 200,
      totalFatGrams: 5,
      saturatedFatGrams: 1,
      carbGrams: 10,
    },
  }
}

// Numbers from real ISR dishes on 2026-10-19.
const dinner: Meal = {
  name: 'Dinner',
  stations: [
    {
      name: 'Fusion 48',
      items: [
        dish(1, 'Mongolian Beef', 'Entrees', 180, 19, 1),
        dish(2, 'Fried Egg Rolls', 'Appetizers & Sides', 210, 5, 2, ['Eggs', 'Wheat', 'Gluten']),
        dish(3, 'White Rice', 'Starches', 110, 2, 0),
      ],
    },
    {
      name: 'Saporito Pasta',
      items: [
        dish(4, 'Halal Julienned Chicken', 'Proteins', 100, 18, 0, ['Halal']),
        dish(5, 'Steamed Broccoli Florets', 'Vegetables', 40, 5, 5, ['Vegan', 'Vegetarian']),
        dish(6, 'Marinara Sauce', 'Sauces', 30, 0, 1, ['Vegan', 'Vegetarian']),
      ],
    },
  ],
}

const budget: MealBudget = {
  calories: 700,
  proteinGrams: 60,
  carbGrams: 70,
  fatGrams: 20,
  fiberGrams: 12,
  sodiumGoalMilligrams: 1150,
  sugarLimitGrams: 30,
  saturatedFatLimitGrams: 14,
  more: {},
}

const noLikesYet: LikeSettings = { model: learnLikes([]), enjoymentWeight: 1.5 }

/** Suggests a plate with no red meat limit, so other rules can be tested on their own. */
function plateFor(
  meal: Meal,
  mealBudgetToUse: MealBudget,
  restrictions: Restrictions,
  likes: LikeSettings,
  redMeat: RedMeatAllowance = redMeatAllowance('noLimit', 0),
) {
  return suggestPlate(meal, mealBudgetToUse, { restrictions, likes, redMeat })
}

describe('mealBudget', () => {
  it('splits the daily targets evenly across the meals eaten', () => {
    const targets = {
      calories: 2530,
      proteinGrams: 187,
      carbGrams: 260,
      fatGrams: 70,
      fiberGrams: 35,
      sodiumGoalMilligrams: 1500,
      sodiumLimitMilligrams: 2000,
      addedSugarLimitGrams: 63,
      saturatedFatLimitGrams: 28,
    } as Targets
    expect(mealBudget(targets, 2)).toMatchObject({
      calories: 1265,
      proteinGrams: 93.5,
      carbGrams: 130,
      fatGrams: 35,
      // Half of the FDA's 300 mg a day.
      more: { cholesterolMilligrams: 150 },
    })
  })
})

describe('suggestPlate', () => {
  it('builds a plate with a main, a side, and room for a starch, within the calorie share', () => {
    const plate = plateFor(dinner, budget, NO_RESTRICTIONS, noLikesYet)!
    expect(plate.parts.map((part) => part.role)).toContain('main')
    expect(plate.parts.map((part) => part.role)).toContain('side')
    expect(plate.totals.calories).toBeLessThanOrEqual(budget.calories * 1.05)
    expect(plate.totals.calories).toBeGreaterThanOrEqual(budget.calories * 0.6)
  })

  it('reaches the protein share when the menu allows it', () => {
    const plate = plateFor(dinner, budget, NO_RESTRICTIONS, noLikesYet)!
    expect(plate.totals.proteinGrams).toBeGreaterThanOrEqual(budget.proteinGrams)
  })

  it('never uses sauces, and never a dish that breaks a restriction', () => {
    const plate = plateFor(
      dinner,
      budget,
      { ...NO_RESTRICTIONS, diets: ['vegetarian'] },
      noLikesYet,
    )
    // Neither main fits a vegetarian, so there is no plate rather than a wrong one.
    expect(plate).toBeNull()

    const noEggs = plateFor(dinner, budget, { ...NO_RESTRICTIONS, avoid: ['Eggs'] }, noLikesYet)!
    const names = noEggs.parts.map((part) => part.item.name)
    expect(names).not.toContain('Fried Egg Rolls')
    expect(names).not.toContain('Marinara Sauce')
  })

  it('returns no plate when nothing comes close to the calorie share', () => {
    expect(plateFor(dinner, { ...budget, calories: 5000 }, NO_RESTRICTIONS, noLikesYet)).toBeNull()
  })
})

describe('scorePlate', () => {
  it('scores a plate that reaches its protein share above one that falls short', () => {
    const chicken = dinner.stations[1].items[0]
    const broccoli = dinner.stations[1].items[1]
    const lowProtein = [{ role: 'side' as const, item: broccoli, stationName: '', servings: 2 }]
    const highProtein = [
      { role: 'main' as const, item: chicken, stationName: '', servings: 3 },
      ...lowProtein,
    ]
    expect(scorePlate(highProtein, budget, 1.5)).toBeGreaterThan(
      scorePlate(lowProtein, budget, 1.5),
    )
  })
})

describe('suggestPlate with likes', () => {
  const rated = (dishName: string, rating: number) => ({ dishName, rating, date: '2026-10-19' })

  it('prefers the plate closer to its carb and fat shares when protein is the same', () => {
    const chicken = dinner.stations[1].items[0]
    const withFat = (fatGrams: number, carbGrams: number) => [
      { role: 'main' as const, item: chicken, stationName: 'Saporito Pasta', servings: 1 },
      {
        role: 'side' as const,
        item: {
          ...chicken,
          name: 'Side',
          nutrition: { ...chicken.nutrition!, proteinGrams: 0, totalFatGrams: fatGrams, carbGrams },
        },
        stationName: 'Saporito Pasta',
        servings: 1,
      },
    ]
    // Same calories and protein; one is close to 20 g fat and 70 g carbs, one is far off.
    const balanced = scorePlate(withFat(15, 60), budget, 0)
    const fatty = scorePlate(withFat(40, 10), budget, 0)
    expect(balanced).toBeGreaterThan(fatty)
  })

  it('never suggests a dish the student rated 0', () => {
    const hatesChicken: LikeSettings = {
      model: learnLikes([rated('Halal Julienned Chicken', 0)]),
      enjoymentWeight: 1.5,
    }
    const plate = plateFor(dinner, budget, NO_RESTRICTIONS, hatesChicken)!
    expect(plate.parts.map((part) => part.item.name)).not.toContain('Halal Julienned Chicken')
  })

  it('never suggests a dish on the never-suggest list', () => {
    const noChicken: LikeSettings = {
      model: learnLikes([], ['Halal Julienned Chicken']),
      enjoymentWeight: 1.5,
    }
    const plate = plateFor(dinner, budget, NO_RESTRICTIONS, noChicken)!
    expect(plate.parts.map((part) => part.item.name)).not.toContain('Halal Julienned Chicken')
  })

  it('switches to a liked main when enjoyment counts for more', () => {
    const lovesChicken: LikeSettings = {
      model: learnLikes([
        rated('Halal Julienned Chicken', 10),
        rated('Halal Julienned Chicken', 10),
        rated('Mongolian Beef', 2),
      ]),
      enjoymentWeight: 3,
    }
    const plate = plateFor(dinner, budget, NO_RESTRICTIONS, lovesChicken)!
    expect(plate.parts.find((part) => part.role === 'main')?.item.name).toBe(
      'Halal Julienned Chicken',
    )
  })
})

describe('suggestPlate with a red meat limit', () => {
  // Real serving weights: 1 cup of Mongolian Beef is about 140 g.
  const withWeights: Meal = {
    ...dinner,
    stations: dinner.stations.map((station) => ({
      ...station,
      items: station.items.map((item) =>
        item.name === 'Mongolian Beef'
          ? { ...item, nutrition: { ...item.nutrition!, servingGrams: 140 } }
          : item,
      ),
    })),
  }
  const lovesBeef: LikeSettings = {
    model: learnLikes([
      { dishName: 'Mongolian Beef', rating: 10, date: '2026-10-19' },
      { dishName: 'Mongolian Beef', rating: 10, date: '2026-10-19' },
    ]),
    enjoymentWeight: 3,
  }

  it('keeps red meat to about 6 oz on a plate, even for a favorite', () => {
    const plate = plateFor(
      withWeights,
      budget,
      NO_RESTRICTIONS,
      lovesBeef,
      redMeatAllowance('guideline', 0),
    )!
    const beef = plate.parts.find((part) => part.item.name === 'Mongolian Beef')
    expect(beef?.servings ?? 0).toBeLessThanOrEqual(1)
  })

  it("leaves red meat off once the week's red-meat meals are used up", () => {
    const plate = plateFor(
      withWeights,
      budget,
      NO_RESTRICTIONS,
      lovesBeef,
      redMeatAllowance('guideline', 3),
    )!
    expect(plate.parts.map((part) => part.item.name)).not.toContain('Mongolian Beef')
  })

  it('allows only one serving of red meat when the label gives no weight', () => {
    const plate = plateFor(
      dinner,
      budget,
      NO_RESTRICTIONS,
      lovesBeef,
      redMeatAllowance('guideline', 0),
    )!
    const beef = plate.parts.find((part) => part.item.name === 'Mongolian Beef')
    expect(beef?.servings ?? 0).toBeLessThanOrEqual(1)
  })
})

describe('suggestPlates', () => {
  const lunch: Meal = {
    name: 'Lunch',
    stations: [
      {
        name: 'Grillworks',
        items: [
          dish(10, 'Grilled Chicken Breast', 'Proteins', 160, 30, 0),
          dish(11, 'Turkey Burger', 'Entrees', 250, 24, 1),
          dish(12, 'Black Bean Burger', 'Entrees', 230, 12, 6, ['Vegan', 'Vegetarian']),
          dish(13, 'Baked Cod', 'Proteins', 120, 22, 0),
          dish(14, 'Roasted Green Beans', 'Vegetables', 50, 2, 4),
          dish(15, 'Brown Rice', 'Starches', 120, 3, 2),
        ],
      },
      {
        // The same dish at a second station is still the same main.
        name: 'Saporito',
        items: [dish(16, 'Grilled Chicken Breast', 'Proteins', 160, 30, 0)],
      },
    ],
  }

  it('offers three plates, best first, each with a different main', () => {
    const plates = suggestPlates(lunch, budget, {
      restrictions: NO_RESTRICTIONS,
      likes: noLikesYet,
      redMeat: redMeatAllowance('noLimit', 0),
    })
    expect(plates).toHaveLength(3)
    const mains = plates.map((plate) => plate.parts.find((part) => part.role === 'main')!.item.name)
    expect(new Set(mains).size).toBe(3)
    // The first is the same plate the single suggestion gives.
    const single = plateFor(lunch, budget, NO_RESTRICTIONS, noLikesYet)!
    expect(plates[0].parts.map((part) => part.item.id)).toEqual(
      single.parts.map((part) => part.item.id),
    )
    for (const plate of plates) {
      expect(plate.totals.calories).toBeLessThanOrEqual(budget.calories * 1.05)
      expect(plate.totals.calories).toBeGreaterThanOrEqual(budget.calories * 0.6)
    }
  })

  it('puts a plate around a main already eaten today after every other plate', () => {
    const plates = suggestPlates(lunch, budget, {
      restrictions: NO_RESTRICTIONS,
      likes: noLikesYet,
      redMeat: redMeatAllowance('noLimit', 0),
      eatenToday: ['grilled chicken breast'],
    })
    const mains = plates.map((plate) => plate.parts.find((part) => part.role === 'main')!.item.name)
    expect(mains[0]).not.toBe('Grilled Chicken Breast')
  })

  it('offers fewer plates when fewer mains fit', () => {
    const plates = suggestPlates(dinner, budget, {
      restrictions: NO_RESTRICTIONS,
      likes: noLikesYet,
      redMeat: redMeatAllowance('noLimit', 0),
    })
    expect(plates.length).toBeLessThanOrEqual(2)
    expect(plates.length).toBeGreaterThan(0)
  })
})

describe('protein from the salad bar', () => {
  // ISR files tuna and chicken salad under salads, next to plain greens.
  const lunch: Meal = {
    name: 'Lunch',
    stations: [
      {
        name: 'Grains & Greens',
        items: [
          dish(30, 'Tuna Salad', 'Salads & Salad Bar', 220, 18, 0),
          dish(31, 'Caprese Salad', 'Salads & Salad Bar', 140, 6, 1),
          dish(32, 'Kale Chickpea Burgers', 'Entrees', 500, 16, 6),
          dish(33, 'Steamed Broccoli', 'Vegetables', 40, 3, 3),
          dish(34, 'Brown Rice', 'Starches', 120, 3, 2),
        ],
      },
    ],
  }

  it('builds a plate around tuna salad, but not around a light salad', () => {
    const plates = suggestPlates(lunch, budget, {
      restrictions: NO_RESTRICTIONS,
      likes: noLikesYet,
      redMeat: redMeatAllowance('noLimit', 0),
    })
    const mains = plates.map((plate) => plate.parts.find((part) => part.role === 'main')!.item.name)
    expect(mains[0]).toBe('Tuna Salad')
    expect(mains).not.toContain('Caprese Salad')
  })
})

describe('fiber priority', () => {
  // Two mains with the same calories; one comes with beans. One vegetable dish only, so
  // fiber has to come from the main.
  const lunch: Meal = {
    name: 'Lunch',
    stations: [
      {
        name: 'Grillworks',
        items: [
          dish(11, 'Grilled Chicken Breast', 'Proteins', 300, 40, 0),
          dish(12, 'Chicken and Black Bean Chili', 'Entrees', 300, 25, 12),
          dish(14, 'Roasted Broccoli', 'Vegetables', 120, 4, 6),
        ],
      },
    ],
  }
  const choices = (fiberWeight: number) => ({
    restrictions: NO_RESTRICTIONS,
    likes: { model: learnLikes([]), enjoymentWeight: 0 },
    redMeat: redMeatAllowance('noLimit', 0),
    fiberWeight,
  })

  it('keeps the chicken as the main, and the bean chili brings the fiber either way', () => {
    const standard = suggestPlate(lunch, budget, choices(FIBER_WEIGHTS.standard))
    const high = suggestPlate(lunch, budget, choices(FIBER_WEIGHTS.high))
    expect(standard?.parts[0].item.name).toBe('Grilled Chicken Breast')
    // The chili joins as a second protein, so even the standard plate reaches its fiber share.
    expect(standard!.totals.fiberGrams).toBeGreaterThanOrEqual(budget.fiberGrams)
    expect(high!.totals.fiberGrams).toBeGreaterThanOrEqual(standard!.totals.fiberGrams)
  })
})

describe('the vegetable next to the side', () => {
  // As at ISR on 2026-12-05: a filling potato salad wins the side, so fiber falls short
  // unless a vegetable can come too.
  const dinner: Meal = {
    name: 'Dinner',
    stations: [
      {
        name: 'Grillworks',
        items: [
          dish(21, 'Julienned Chicken', 'Proteins', 100, 18, 0),
          dish(22, 'Twice Baked Potato Salad', 'Salads & Salad Bar', 190, 5, 1),
          dish(23, 'Steamed Broccoli Florets', 'Vegetables', 40, 3, 4),
        ],
      },
    ],
  }

  it('adds a vegetable for fiber, never the same dish as the side', () => {
    const plate = suggestPlate(dinner, budget, {
      restrictions: NO_RESTRICTIONS,
      likes: noLikesYet,
      redMeat: redMeatAllowance('noLimit', 0),
    })
    const roles = plate!.parts.map((part) => `${part.role}: ${part.item.name}`)
    expect(roles).toContain('vegetable: Steamed Broccoli Florets')
    expect(roles).not.toContain('side: Steamed Broccoli Florets')
    expect(plate!.totals.fiberGrams).toBeGreaterThanOrEqual(4)
  })
})

describe('every nutrient', () => {
  // A meal's share of a 300 mg cholesterol limit, and of calcium's 1,300 mg goal.
  const withShares: MealBudget = {
    ...budget,
    more: { cholesterolMilligrams: 150, calciumMilligrams: 650 },
  }

  /** A dish with its label's cholesterol, sodium, and calcium. */
  function labeled(
    item: MenuItem,
    { cholesterol, sodium, calcium }: { cholesterol?: number; sodium?: number; calcium?: number },
  ): MenuItem {
    return {
      ...item,
      nutrition: {
        ...item.nutrition!,
        sodiumMilligrams: sodium ?? item.nutrition!.sodiumMilligrams,
        more: {
          ...(cholesterol === undefined ? {} : { cholesterolMilligrams: cholesterol }),
          ...(calcium === undefined ? {} : { calciumMilligrams: calcium }),
        },
      },
    }
  }

  const sides = [
    dish(5, 'Steamed Broccoli Florets', 'Vegetables', 40, 5, 5),
    dish(3, 'White Rice', 'Starches', 110, 2, 0),
  ]
  const mealOf = (mains: MenuItem[]): Meal => ({
    name: 'Lunch',
    stations: [{ name: 'Grillworks', items: [...mains, ...sides] }],
  })
  const mainOf = (meal: Meal) =>
    plateFor(meal, withShares, NO_RESTRICTIONS, noLikesYet)!.parts.find(
      (part) => part.role === 'main',
    )!.item.name

  it('passes up a main that would take the day far past its cholesterol limit', () => {
    // A little more protein, but each serving is most of a meal's cholesterol share.
    const eggs = labeled(dish(10, 'Scrambled Eggs', 'Proteins', 140, 21, 0), { cholesterol: 120 })
    const chicken = labeled(dish(11, 'Grilled Chicken', 'Proteins', 140, 19, 0), {
      cholesterol: 40,
    })
    expect(mainOf(mealOf([eggs, chicken]))).toBe('Grilled Chicken')
  })

  it('keeps most of the protein rather than drop it to dodge a salty main', () => {
    // A bit over the sodium share, against a low-sodium main with a third of the protein.
    const salty = labeled(dish(12, 'Salty Chicken', 'Proteins', 150, 20, 0), { sodium: 450 })
    const light = labeled(dish(13, 'Cheese Pizza', 'Entrees', 150, 6, 1), { sodium: 150 })
    expect(mainOf(mealOf([salty, light]))).toBe('Salty Chicken')
  })

  it('chooses the richer side in vitamins and minerals when the rest is close', () => {
    const chicken = dish(11, 'Grilled Chicken', 'Proteins', 140, 19, 0)
    // Listed as sides, so only one of them fits on the plate.
    const kale = labeled(dish(20, 'Kale', 'Appetizers & Sides', 45, 3, 3), { calcium: 200 })
    const corn = labeled(dish(21, 'Corn', 'Appetizers & Sides', 45, 3, 3), { calcium: 5 })
    const meal: Meal = {
      name: 'Lunch',
      stations: [{ name: 'Grillworks', items: [chicken, corn, kale, sides[1]] }],
    }
    const names = plateFor(meal, withShares, NO_RESTRICTIONS, noLikesYet)!.parts.map(
      (part) => part.item.name,
    )
    expect(names).toContain('Kale')
    expect(names).not.toContain('Corn')
  })
})
