import { expect, it } from 'vitest'
import type { MenuItem } from '../menuTypes.ts'
import type { MealBudget, Plate } from './plateBuilder.ts'
import { plateGoals } from './plateGoals.ts'

const item: MenuItem = {
  id: 1,
  name: 'Chicken and rice',
  category: 'Entrees',
  servingSize: '1 Each',
  traits: [],
  nutrition: {
    calories: 1000,
    proteinGrams: 75,
    carbGrams: 60,
    totalFatGrams: 40,
    fiberGrams: 8,
    sugarGrams: 10.4,
    saturatedFatGrams: 9,
    sodiumMilligrams: 900,
  },
}
const plate = {
  parts: [{ role: 'main', item, stationName: 'Grillworks', servings: 1 }],
} as unknown as Plate
const budget: MealBudget = {
  calories: 1100,
  proteinGrams: 80,
  carbGrams: 130,
  fatGrams: 30,
  fiberGrams: 19,
  sodiumGoalMilligrams: 750,
  sugarLimitGrams: 10,
  saturatedFatLimitGrams: 10,
  more: {},
}

it('says which numbers are on target, short, or over for the meal', () => {
  const standings = Object.fromEntries(
    plateGoals(plate, budget).map((goal) => [goal.label, goal.standing]),
  )
  expect(standings).toEqual({
    Calories: 'good',
    Protein: 'good',
    Carbs: 'short',
    Fat: 'over',
    Fiber: 'short',
    Sodium: 'over',
    // 10.4 of 10 shows as "10 of 10 g", so it does not read as over.
    Sugar: 'good',
    'Sat. fat': 'good',
  })
})

it('shows cholesterol against its aim only when a dish on the plate lists it', () => {
  const withShare = { ...budget, more: { cholesterolMilligrams: 150 } }
  expect(plateGoals(plate, withShare).map((goal) => goal.label)).not.toContain('Cholesterol')
  const eggs = {
    parts: [
      {
        ...plate.parts[0],
        item: { ...item, nutrition: { ...item.nutrition!, more: { cholesterolMilligrams: 370 } } },
      },
    ],
  } as unknown as Plate
  expect(plateGoals(eggs, withShare).find((goal) => goal.label === 'Cholesterol')).toMatchObject({
    amount: 370,
    target: 150,
    standing: 'over',
    words: 'over aim',
  })
})
