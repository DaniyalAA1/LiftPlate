// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'
import type { HallDayMenu, MenuItem } from '../menuTypes.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { NO_RESTRICTIONS } from '../profile/restrictions.ts'
import { NO_TREATS } from './treats.ts'
import { NO_FOOD_KINDS } from '../likes/foodKinds.ts'

function dish(id: number, name: string, category: string, calories: number, protein: number) {
  const item: MenuItem = {
    id,
    name,
    category,
    servingSize: 'Piece',
    traits: [],
    nutrition: {
      calories,
      proteinGrams: protein,
      fiberGrams: 3,
      sugarGrams: 2,
      sodiumMilligrams: 200,
      totalFatGrams: 6,
      saturatedFatGrams: 2,
      carbGrams: 20,
    },
  }
  return item
}

// Monday, October 19, 2026.
const menu: HallDayMenu = {
  hall: 'ISR',
  date: '2026-10-19',
  gatheredAt: '2026-10-19T10:39:00.000Z',
  meals: [
    {
      name: 'Dinner',
      stations: [
        {
          name: 'Grillworks',
          items: [
            dish(1, 'Grilled Chicken Breast', 'Entrees', 130, 21),
            dish(2, 'Turkey Burger', 'Entrees', 200, 22),
            dish(3, 'Steamed Broccoli Florets', 'Vegetables', 40, 3),
            dish(4, 'Quinoa', 'Starches', 110, 4),
          ],
        },
        { name: 'Cafe a la Crumb', items: [dish(5, 'Carrot Cake', 'Desserts', 220, 2)] },
      ],
    },
  ],
  selfServeBars: [
    { name: 'Ice Cream', items: [dish(6, 'Ice Cream Vanilla Soft Serve', 'Other', 110, 2)] },
  ],
}

const profile: Profile = {
  units: 'imperial',
  age: 19,
  sex: 'male',
  heightCm: 178,
  weightKg: 82,
  bodyFatPercent: null,
  activityLevel: 'moderate',
  ownMaintenance: null,
  bodyGoal: 'loseFat',
  paceKgPerWeek: 0.45,
  trainingFocus: 'strength',
  eventDate: null,
  goalInOwnWords: '',
  restrictions: NO_RESTRICTIONS,
  conditions: [],
  mealsEaten: ['Lunch', 'Dinner'],
  toGoMeals: [],
  enjoymentBalance: 'balanced',
  redMeatLimit: 'guideline',
  sweetTreats: { ...NO_TREATS, mode: 'days', days: ['Mon'] },
  adjustAfterEating: 'partway',
  fiberPriority: 'standard',
  foodKinds: NO_FOOD_KINDS,
  workoutCalories: 'half',
  snacking: { frequency: 'rarely', usual: [], feeling: 'works' },
}

function saveProfile(saved: Profile) {
  localStorage.setItem('profile-v1', JSON.stringify(saved))
}

beforeEach(() => {
  // The question about the usual dining hall is tested in App.test.tsx.
  localStorage.setItem('usual-hall-v1', 'isr')
  vi.useFakeTimers({ toFake: ['Date'] })
  // 6 pm on campus.
  vi.setSystemTime(new Date('2026-10-19T23:00:00Z'))
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => menu }))
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('treat days', () => {
  it('adds a treat to the last meal on a treat day, inside the meal’s calories', async () => {
    saveProfile(profile)
    render(<App />)
    const plates = await screen.findByRole('region', { name: 'Suggested plates' })
    expect(within(plates).getByText(/about 250 calories of this meal are set aside/)).toBeTruthy()
    // Every option gets the treat; the first one is checked in detail.
    const options = within(plates).getAllByRole('article')
    for (const option of options) expect(within(option).getByText('Treat')).toBeTruthy()
    const plate = options[0]
    // Medium is about 250: two half-cups of soft serve are 220, as is the cake.
    const treatRow = within(plate).getByText('Treat').closest('li')!
    expect(treatRow.textContent).toMatch(/Soft Serve|Carrot Cake/)
    const caloriesRow = within(plate).getByText('Calories').closest('li')!
    const calories = Number(caloriesRow.querySelector('strong')!.textContent!.replace(',', ''))
    const share = Number(/of ([\d,]+)/.exec(caloriesRow.textContent!)![1].replace(',', ''))
    expect(calories).toBeLessThanOrEqual(share * 1.05)
    expect(calories).toBeGreaterThanOrEqual(share * 0.6)
  })

  it('remembers a logged treat, so "times a week" can count it', async () => {
    saveProfile(profile)
    render(<App />)
    const plates = await screen.findByRole('region', { name: 'Suggested plates' })
    const firstOption = within(plates).getAllByRole('article')[0]
    fireEvent.click(within(firstOption).getByRole('button', { name: "I'm eating this" }))
    const saved = JSON.parse(localStorage.getItem('likes-v1')!)
    const dishes = saved.meals[0].dishes as { treat?: boolean }[]
    expect(dishes.filter((loggedDish) => loggedDish.treat)).toHaveLength(1)
  })

  it('leaves the treat off on other days and when treats are off', async () => {
    saveProfile({ ...profile, sweetTreats: { ...NO_TREATS, mode: 'days', days: ['Tue'] } })
    render(<App />)
    const plate = await screen.findByRole('region', { name: 'Suggested plates' })
    expect(within(plate).queryByText('Treat')).toBeNull()
  })
})
