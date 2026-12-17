import { describe, expect, it } from 'vitest'
import type { Meal, MenuItem } from '../menuTypes.ts'
import { learnLikes } from '../likes/learning.ts'
import { NO_RESTRICTIONS } from '../profile/restrictions.ts'
import { suggestPlates, type MealBudget } from './plateBuilder.ts'
import { redMeatAllowance } from './redMeat.ts'
import { BOX_SECTION, SECTION_GRAMS, fitsSection, isLiquid } from './toGo.ts'

function dish(
  id: number,
  name: string,
  category: string,
  calories: number,
  protein: number,
  fiber: number,
  servingGrams: number | null,
): MenuItem {
  return {
    id,
    name,
    category,
    servingSize: 'Serving',
    traits: [],
    nutrition: {
      calories,
      proteinGrams: protein,
      fiberGrams: fiber,
      sugarGrams: 1,
      sodiumMilligrams: 200,
      totalFatGrams: 5,
      saturatedFatGrams: 1,
      carbGrams: 15,
      servingGrams,
    },
  }
}

const soup = dish(1, 'Chicken Tortellini Soup', 'Soups', 200, 30, 2, 240)
const lunch: Meal = {
  name: 'Lunch',
  stations: [
    {
      name: 'Grillworks',
      items: [
        soup,
        dish(2, 'Grilled Chicken Breast', 'Proteins', 160, 30, 0, 110),
        dish(3, 'Turkey Burger', 'Entrees', 250, 24, 1, 150),
        dish(4, 'Baked Cod', 'Proteins', 120, 22, 0, 120),
        dish(5, 'Roasted Green Beans', 'Vegetables', 50, 2, 4, 90),
        dish(6, 'Brown Rice', 'Starches', 120, 3, 2, 100),
      ],
    },
  ],
}

const budget: MealBudget = {
  calories: 800,
  proteinGrams: 80,
  carbGrams: 80,
  fatGrams: 22,
  fiberGrams: 15,
  sodiumGoalMilligrams: 1150,
  sugarLimitGrams: 30,
  saturatedFatLimitGrams: 14,
  more: {},
}

function platesFor(toGo: boolean) {
  return suggestPlates(lunch, budget, {
    restrictions: NO_RESTRICTIONS,
    likes: { model: learnLikes([]), enjoymentWeight: 1.5 },
    redMeat: redMeatAllowance('noLimit', 0),
    toGo,
  })
}

describe('to-go plates', () => {
  it('can offer soup when eating in, but never to go', () => {
    expect(isLiquid(soup)).toBe(true)
    const names = (toGo: boolean) =>
      platesFor(toGo).flatMap((plate) => plate.parts.map((part) => part.item.name))
    expect(names(false)).toContain(soup.name)
    expect(names(true)).not.toContain(soup.name)
  })

  it('keeps every dish within its section of the box', () => {
    const plates = platesFor(true)
    expect(plates.length).toBeGreaterThan(0)
    for (const plate of plates) {
      const gramsIn = (section: string) =>
        plate.parts
          .filter((part) => BOX_SECTION[part.role] === section)
          .reduce((sum, part) => sum + part.item.nutrition!.servingGrams! * part.servings, 0)
      expect(gramsIn('half')).toBeLessThanOrEqual(SECTION_GRAMS.half)
      expect(gramsIn('quarter')).toBeLessThanOrEqual(SECTION_GRAMS.quarter)
      expect(gramsIn('otherQuarter')).toBeLessThanOrEqual(SECTION_GRAMS.otherQuarter)
    }
  })

  it('allows only one serving when a label gives no weight', () => {
    const noWeight = dish(7, 'Mystery Bowl', 'Entrees', 300, 20, 2, null)
    expect(fitsSection(noWeight, 1, 'half')).toBe(true)
    expect(fitsSection(noWeight, 2, 'half')).toBe(false)
  })

  it('leaves out Inclusive Solutions, whose staff cannot fill a to-go box', () => {
    const withInclusive: Meal = {
      name: 'Lunch',
      stations: [
        ...lunch.stations,
        {
          name: 'Inclusive Solutions Kitchen at ISR',
          // The best main on the menu, so eating in picks it.
          items: [dish(20, 'Herb Roasted Chicken', 'Proteins', 150, 40, 0, 110)],
        },
      ],
    }
    const stationsUsed = (toGo: boolean) =>
      suggestPlates(withInclusive, budget, {
        restrictions: NO_RESTRICTIONS,
        likes: { model: learnLikes([]), enjoymentWeight: 1.5 },
        redMeat: redMeatAllowance('noLimit', 0),
        toGo,
      }).flatMap((plate) => plate.parts.map((part) => part.stationName))
    expect(stationsUsed(false)).toContain('Inclusive Solutions Kitchen at ISR')
    expect(stationsUsed(true).length).toBeGreaterThan(0)
    expect(stationsUsed(true)).not.toContain('Inclusive Solutions Kitchen at ISR')
  })
})
