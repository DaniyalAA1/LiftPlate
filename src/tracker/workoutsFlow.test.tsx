// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'
import { calculateTargets } from '../profile/targets.ts'
import type { HallDayMenu, MenuItem } from '../menuTypes.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { NO_RESTRICTIONS } from '../profile/restrictions.ts'
import { NO_TREATS } from '../plan/treats.ts'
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
            dish(7, 'Pepperoni Pizza', 'Entrees', 300, 12),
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
  sweetTreats: NO_TREATS,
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

describe('workouts', () => {
  it('logs a workout on Today and adds its calories to the day and the next plate', async () => {
    saveProfile({ ...profile, workoutCalories: 'all' })
    render(<App />)
    const plates = await screen.findByRole('region', { name: 'Suggested plates' })
    expect(within(plates).queryByText(/Today's workouts add/)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    const card = screen.getByRole('region', { name: 'Workouts' })
    expect(within(card).getByText(/This week: no workouts yet/)).toBeTruthy()
    fireEvent.change(within(card).getByLabelText('What did you do?'), {
      target: { value: 'running' },
    })
    fireEvent.change(within(card).getByLabelText('Minutes'), { target: { value: '30' } })
    fireEvent.click(within(card).getByRole('button', { name: 'Add workout' }))

    // (9.8 − 1) METs × 82 kg × half an hour.
    expect(within(card).getByRole('status').textContent).toMatch(/about 361 calories burned/)
    expect(within(card).getByText(/1 workout · 30 min · about 361 calories/)).toBeTruthy()
    const target = calculateTargets(profile).calories + 361
    expect(
      screen
        .getByRole('progressbar', { name: 'Calories eaten today' })
        .getAttribute('aria-valuemax'),
    ).toBe(String(target))
    expect(screen.getByText(/Includes 361 calories back from today's workouts\./)).toBeTruthy()

    // It is 6 pm, so lunch and dinner share it until lunch is logged.
    expect(within(plates).getByText(/Today's workouts add 181 calories to this plate/)).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('workouts-v1')!)).toHaveLength(1)
  })

  it('keeps the targets when the profile says to only track workouts', async () => {
    saveProfile({ ...profile, workoutCalories: 'trackOnly' })
    render(<App />)
    await screen.findByRole('region', { name: 'Suggested plates' })
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    const card = screen.getByRole('region', { name: 'Workouts' })
    fireEvent.change(within(card).getByLabelText('Minutes'), { target: { value: '45' } })
    fireEvent.change(within(card).getByLabelText('Active calories (optional)'), {
      target: { value: '250' },
    })
    fireEvent.click(within(card).getByRole('button', { name: 'Add workout' }))
    expect(within(card).getByText(/250 cal \(watch\)/)).toBeTruthy()
    expect(screen.getByText(/Your target stays the same/)).toBeTruthy()
  })

  it('asks for minutes before adding a workout', async () => {
    saveProfile(profile)
    render(<App />)
    await screen.findByRole('region', { name: 'Suggested plates' })
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    const card = screen.getByRole('region', { name: 'Workouts' })
    fireEvent.click(within(card).getByRole('button', { name: 'Add workout' }))
    expect(within(card).getByRole('alert').textContent).toBe(
      'Enter how many minutes you worked out.',
    )
    expect(localStorage.getItem('workouts-v1')).toBeNull()
  })
})
