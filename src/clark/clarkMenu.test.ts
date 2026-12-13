import { describe, expect, it } from 'vitest'
import { NO_LIKES } from '../likes/likesStorage.ts'
import type { HallDayMenu, MenuItem } from '../menuTypes.ts'
import { testProfile } from '../tracker/testFixtures.ts'
import { describeTodaysFood, mealForConversation } from './clarkMenu.ts'

function item(id: number, name: string, traits: string[] = []): MenuItem {
  return {
    id,
    name,
    category: 'Entrees',
    servingSize: '3 oz',
    traits,
    nutrition: {
      calories: 200,
      proteinGrams: 25,
      fiberGrams: 2,
      sugarGrams: 1,
      sodiumMilligrams: 300,
      totalFatGrams: 6,
      saturatedFatGrams: 2,
      carbGrams: 10,
    },
  }
}

// Saturday at ISR, with hours.
const menu: HallDayMenu = {
  hall: 'ISR',
  date: '2026-12-05',
  gatheredAt: '2026-12-05T10:00:00.000Z',
  meals: [
    {
      name: 'Lunch',
      stations: [
        { name: 'Grillworks', items: [item(1, 'Grilled Chicken')] },
        { name: 'Grains & Greens', items: [item(2, 'Quinoa Bowl')] },
      ],
    },
    {
      name: 'Dinner',
      stations: [{ name: 'Fusion 48', items: [item(3, 'Shrimp Stir Fry', ['Shellfish'])] }],
    },
  ],
  selfServeBars: [{ name: 'Salad Bar', items: [item(10, 'Lettuce')] }],
  hours: [
    { meal: 'Lunch', start: '10:00', end: '14:00' },
    { meal: 'Dinner', start: '16:30', end: '20:00' },
  ],
}

const day = (nowMinutes: number) => ({
  menu,
  nowMinutes,
  likesData: NO_LIKES,
  foods: [],
  workouts: [],
})

describe('the meal Clark is told about', () => {
  it('is the meal the newest message names, else the one being served or next', () => {
    expect(mealForConversation(menu, ['What should I eat tonight?'], 12 * 60)?.name).toBe('Dinner')
    // A follow-up without a meal keeps the meal named earlier.
    expect(mealForConversation(menu, ['Lunch ideas?', 'And with more fiber?'], 17 * 60)?.name).toBe(
      'Lunch',
    )
    expect(mealForConversation(menu, ['What should I get?'], 12 * 60)?.name).toBe('Lunch')
    expect(mealForConversation(menu, ['What should I get?'], 15 * 60)?.name).toBe('Dinner')
  })

  it('gives one meal with time left, lines, the salad bar by name, and the plates', () => {
    const text = describeTodaysFood(day(13 * 60 + 40), testProfile, ['What should I get?'])
    expect(text).toContain('Only Lunch is given below')
    expect(text).toContain('20 minutes left; everyone has to leave by 2:20 PM')
    expect(text).toContain('Grillworks, line about 20 min')
    expect(text).toContain('Salad bar here (names only): Lettuce')
    expect(text).not.toContain('Shrimp Stir Fry')
    // This small menu has no plate near the calorie share, and Clark is told so.
    expect(text).toContain('The Menu tab has no suggested plate for Lunch that fits')
  })

  it('marks dishes that break a restriction', () => {
    const profile = {
      ...testProfile,
      restrictions: { ...testProfile.restrictions, avoid: ['Shellfish' as const] },
    }
    const text = describeTodaysFood(day(18 * 60), profile, ['Dinner?'])
    expect(text).toMatch(/Shrimp Stir Fry .*\[NOT for this student: .*shellfish/i)
  })

  it('says when no menu is loaded', () => {
    const text = describeTodaysFood({ ...day(12 * 60), menu: null }, testProfile, ['Lunch?'])
    expect(text).toContain('not loaded')
  })
})
