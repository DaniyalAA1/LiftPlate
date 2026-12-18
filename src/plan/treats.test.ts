import { describe, expect, it } from 'vitest'
import { learnLikes } from '../likes/learning.ts'
import { chooseTreatFor, NO_LIKES, readLikes, treatChoiceFor } from '../likes/likesStorage.ts'
import type { MealName } from '../profile/profileTypes.ts'
import type { Meal, MenuItem, Station } from '../menuTypes.ts'
import { NO_RESTRICTIONS } from '../profile/restrictions.ts'
import type { MealBudget } from './plateBuilder.ts'
import {
  budgetAfterTreat,
  chooseTreat,
  nextTreatNote,
  NO_TREATS,
  softServeChoices,
  treatIsDue,
  treatMealName,
  weekdayOf,
} from './treats.ts'

function sweet(
  id: number,
  name: string,
  category: string,
  calories: number,
  traits: string[] = [],
) {
  const item: MenuItem = {
    id,
    name,
    category,
    servingSize: 'Each',
    traits,
    nutrition: {
      calories,
      proteinGrams: 2,
      fiberGrams: 0,
      sugarGrams: 15,
      sodiumMilligrams: 100,
      totalFatGrams: 8,
      saturatedFatGrams: 4,
      carbGrams: 25,
    },
  }
  return item
}

// Numbers from real ISR desserts on 2026-10-20.
const dinner: Meal = {
  name: 'Dinner',
  stations: [
    {
      name: 'Cafe a la Crumb',
      items: [
        sweet(1, 'Andes Chocolate Mint Pie', 'Desserts', 510),
        sweet(2, 'Carrot Cake with Walnuts & Pecans', 'Desserts', 220, ['Tree Nuts', 'Eggs']),
        sweet(3, 'Pork Carnita', 'Entrees', 200),
      ],
    },
  ],
}
/** A half cup of soft serve: less sodium and saturated fat than a slice of cake. */
function softServe(id: number, name: string, calories: number, traits: string[]) {
  const item = sweet(id, name, 'Other', calories, traits)
  return {
    ...item,
    nutrition: { ...item.nutrition!, sodiumMilligrams: 50, saturatedFatGrams: 2.5 },
  }
}

const bars: Station[] = [
  {
    name: 'Ice Cream',
    items: [
      softServe(10, 'Ice Cream Chocolate Soft Serve', 120, ['Milk', 'Vegetarian']),
      softServe(12, 'Ice Cream Vanilla Soft Serve', 110, ['Milk', 'Corn', 'Vegetarian']),
      softServe(13, 'Mix Soft Serve Dole Strawberry', 90, ['Vegan', 'Vegetarian']),
      sweet(11, "Hershey's Chocolate Syrup", 'Other', 130),
    ],
  },
]
const noLikes = learnLikes([])

describe('weekdayOf and treatMealName', () => {
  it('finds the day of the week of a menu date', () => {
    expect(weekdayOf('2026-10-20')).toBe('Tue')
    expect(weekdayOf('2026-10-25')).toBe('Sun')
  })

  it('gives the treat to the last meal the student eats', () => {
    expect(treatMealName(['Lunch', 'Dinner'])).toBe('Dinner')
    expect(treatMealName(['Breakfast', 'Lunch'])).toBe('Lunch')
    expect(treatMealName([])).toBeNull()
  })
})

describe('treatIsDue', () => {
  const eats = ['Lunch', 'Dinner'] as const
  it('is due on a chosen day, at the last meal only', () => {
    const settings = { ...NO_TREATS, mode: 'days' as const, days: ['Tue' as const] }
    expect(treatIsDue(settings, 'Dinner', [...eats], '2026-10-20', 0)).toBe(true)
    expect(treatIsDue(settings, 'Lunch', [...eats], '2026-10-20', 0)).toBe(false)
    expect(treatIsDue(settings, 'Dinner', [...eats], '2026-10-21', 0)).toBe(false)
  })

  it('stops once the week’s treats are used up', () => {
    const settings = { ...NO_TREATS, mode: 'perWeek' as const, perWeek: 2 }
    expect(treatIsDue(settings, 'Dinner', [...eats], '2026-10-20', 1)).toBe(true)
    expect(treatIsDue(settings, 'Dinner', [...eats], '2026-10-20', 2)).toBe(false)
  })

  it('is never due when treats are off', () => {
    expect(treatIsDue(NO_TREATS, 'Dinner', [...eats], '2026-10-20', 0)).toBe(false)
  })
})

describe('chooseTreat', () => {
  it('picks a treat near the chosen size, using soft serve servings to get there', () => {
    // Medium is about 250: two half-cups of soft serve (240) beat carrot cake (220), which is
    // farther from the size and has more saturated fat.
    const treat = chooseTreat(dinner, bars, 'medium', NO_RESTRICTIONS, noLikes)!
    expect(treat.item.name).toBe('Ice Cream Chocolate Soft Serve')
    expect(treat.servings).toBe(2)
    expect(treat.role).toBe('treat')
  })

  it('leaves at least half of the day’s added sugar and saturated fat for the meals', () => {
    // On ISR 2026-12-17 two soft serves (32 g of sugar) left a 36 g day 4 g for both plates,
    // and the plates shrank by 400 calories and 30 g of protein to stay under it.
    const limits = { sugarGrams: 36, saturatedFatGrams: 16 }
    const treat = chooseTreat(dinner, bars, 'medium', NO_RESTRICTIONS, noLikes, false, limits)!
    expect(treat.item.name).toBe('Carrot Cake with Walnuts & Pecans')
    expect(treat.servings).toBe(1)
  })

  it('never picks a treat that breaks a restriction, or a dish that is not a dessert', () => {
    const noDairy = { ...NO_RESTRICTIONS, avoid: ['Milk' as const] }
    const treat = chooseTreat(dinner, bars, 'medium', noDairy, noLikes)!
    expect(treat.item.name).toBe('Carrot Cake with Walnuts & Pecans')
    const noneLeft = { ...NO_RESTRICTIONS, avoid: ['Milk' as const, 'Eggs' as const] }
    // The pie is far over medium and the carnita is not a dessert, so there is no treat.
    expect(chooseTreat(dinner, bars, 'medium', noneLeft, noLikes)).toBeNull()
  })

  it('prefers a treat the student rated well', () => {
    const likesCake = learnLikes([
      { dishName: 'Carrot Cake with Walnuts & Pecans', rating: 9, date: '2026-10-13' },
    ])
    const treat = chooseTreat(dinner, bars, 'medium', NO_RESTRICTIONS, likesCake)!
    expect(treat.item.name).toBe('Carrot Cake with Walnuts & Pecans')
  })
})

describe('budgetAfterTreat', () => {
  it('takes the treat out of the meal’s calories, carbs, fat, and limits', () => {
    const budget: MealBudget = {
      calories: 1150,
      proteinGrams: 83,
      carbGrams: 133,
      fatGrams: 32,
      fiberGrams: 16,
      sodiumGoalMilligrams: 1150,
      sugarLimitGrams: 29,
      saturatedFatLimitGrams: 13,
      more: {},
    }
    const treat = chooseTreat(dinner, bars, 'medium', NO_RESTRICTIONS, noLikes)!
    expect(budgetAfterTreat(budget, treat)).toEqual({
      ...budget,
      calories: 1150 - 240,
      carbGrams: 133 - 50,
      fatGrams: 32 - 16,
      sodiumGoalMilligrams: 1150 - 100,
      sugarLimitGrams: 0,
      saturatedFatLimitGrams: 13 - 5,
      more: {},
    })
  })
})

describe('nextTreatNote', () => {
  const eats = ['Lunch', 'Dinner'] as const
  const weekend = { ...NO_TREATS, mode: 'days' as const, days: ['Fri' as const, 'Sat' as const] }
  // Tuesday, October 20, 2026.
  const tuesday = '2026-10-20'

  it('names the next treat day on a meal without one', () => {
    expect(nextTreatNote(weekend, 'Dinner', [...eats], tuesday, 0)).toBe(
      'Next treat: Friday with dinner.',
    )
    expect(nextTreatNote(weekend, 'Dinner', [...eats], '2026-10-22', 0)).toBe(
      'Next treat: tomorrow with dinner.',
    )
  })

  it('says the treat is today when looking at an earlier meal on a treat day', () => {
    const tuesdays = { ...weekend, days: ['Tue' as const] }
    expect(nextTreatNote(tuesdays, 'Lunch', [...eats], tuesday, 0)).toBe('Treat today with dinner.')
    // The dinner plate has the treat itself, so it needs no note.
    expect(nextTreatNote(tuesdays, 'Dinner', [...eats], tuesday, 0)).toBeNull()
  })

  it('counts the week when treats are a number of times a week', () => {
    const twice = { ...NO_TREATS, mode: 'perWeek' as const, perWeek: 2 }
    expect(nextTreatNote(twice, 'Lunch', [...eats], tuesday, 1)).toBe(
      'Treats this week: 1 of 2. The next one comes with dinner.',
    )
    expect(nextTreatNote(twice, 'Dinner', [...eats], tuesday, 2)).toBe(
      'Treats this week: 2 of 2, so none until next week.',
    )
  })

  it('says nothing when treats are off', () => {
    expect(nextTreatNote(NO_TREATS, 'Dinner', [...eats], tuesday, 0)).toBeNull()
  })
})

describe('softServeChoices', () => {
  it('offers vanilla, chocolate, and a swirl of both, but not the Dole flavors', () => {
    const names = softServeChoices(bars[0]).map((item) => item.name)
    expect(names).toEqual([
      'Ice Cream Vanilla Soft Serve',
      'Ice Cream Chocolate Soft Serve',
      'Vanilla and Chocolate Swirl Soft Serve',
    ])
  })

  it('gives the swirl half of each flavor, and every allergen either one has', () => {
    const swirl = softServeChoices(bars[0])[2]
    expect(swirl.nutrition!.calories).toBe(115)
    expect(swirl.traits).toEqual(expect.arrayContaining(['Milk', 'Corn', 'Vegetarian']))
  })

  it('never picks a Dole flavor, even for someone avoiding dairy', () => {
    const noDairy = { ...NO_RESTRICTIONS, avoid: ['Milk' as const] }
    const treat = chooseTreat(dinner, bars, 'small', noDairy, noLikes)
    expect(treat?.item.name ?? '').not.toMatch(/Dole/)
  })
})

describe('treat choices for a meal', () => {
  const anytime = { mode: 'anytime' as const, days: [], perWeek: 2, size: 'medium' as const }
  const mondays = { ...anytime, mode: 'days' as const, days: ['Mon' as const] }
  const meals: MealName[] = ['Lunch', 'Dinner']

  it('"anytime" plans none, but any meal the student picks gets one', () => {
    expect(treatIsDue(anytime, 'Dinner', meals, '2026-10-19', 0)).toBe(false)
    expect(treatIsDue(anytime, 'Lunch', meals, '2026-10-19', 0, true)).toBe(true)
  })

  it('a scheduled treat can be skipped, and one added on another day', () => {
    expect(treatIsDue(mondays, 'Dinner', meals, '2026-10-19', 0, false)).toBe(false)
    expect(treatIsDue(mondays, 'Lunch', meals, '2026-10-20', 0, true)).toBe(true)
  })

  it('"off" stays off even with an old choice saved', () => {
    expect(treatIsDue({ ...anytime, mode: 'off' }, 'Dinner', meals, '2026-10-19', 0, true)).toBe(
      false,
    )
  })

  it('remembers one choice a meal, lets old ones go, and reads only sensible ones', () => {
    let likes = chooseTreatFor(NO_LIKES, '2026-08-01', 'Dinner', true)
    likes = chooseTreatFor(likes, '2026-10-19', 'Dinner', true)
    likes = chooseTreatFor(likes, '2026-10-19', 'Dinner', false)
    expect(likes.treatChoices).toEqual([{ date: '2026-10-19', mealName: 'Dinner', want: false }])
    expect(treatChoiceFor(likes, '2026-10-19', 'Dinner')).toBe(false)
    expect(treatChoiceFor(likes, '2026-10-19', 'Lunch')).toBeNull()
    expect(chooseTreatFor(likes, '2026-10-19', 'Dinner', null).treatChoices).toEqual([])
    const read = readLikes({ ...likes, treatChoices: [{ date: 'soon', mealName: 'x', want: 1 }] })
    expect(read.treatChoices).toEqual([])
  })
})
