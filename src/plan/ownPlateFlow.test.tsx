// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'
import type { HallDayMenu, MenuItem } from '../menuTypes.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { NO_RESTRICTIONS } from '../profile/restrictions.ts'
import { NO_TREATS } from './treats.ts'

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

describe('logging your own plate', () => {
  it('logs dishes picked from the menu as the meal, in place of a suggestion', async () => {
    saveProfile(profile)
    render(<App />)
    const plates = await screen.findByRole('region', { name: 'Suggested plates' })
    fireEvent.click(within(plates).getByText('Ate something else? Log your own plate'))
    fireEvent.change(within(plates).getByLabelText('Find a dish at ISR'), {
      target: { value: 'pizza' },
    })
    const results = within(plates).getByRole('list', { name: 'Matching dishes' })
    fireEvent.click(within(results).getByRole('button', { name: /Pepperoni Pizza/ }))
    fireEvent.click(within(plates).getByRole('button', { name: 'More Pepperoni Pizza' }))
    const picked = within(plates).getByRole('region', { name: 'Your plate' })
    // One and a half slices of 300 calories.
    expect(within(picked).getByText(/^450 cal ·/)).toBeTruthy()
    fireEvent.click(within(plates).getByRole('button', { name: 'Log this as my dinner' }))

    const saved = JSON.parse(localStorage.getItem('likes-v1')!)
    expect(saved.meals).toHaveLength(1)
    expect(saved.meals[0]).toMatchObject({ mealName: 'Dinner', calories: 450 })
    expect(saved.meals[0].dishes[0]).toMatchObject({ name: 'Pepperoni Pizza', meat: 'processed' })
    // The plate shows what was logged, and the suggestions are no longer offered.
    expect(within(plates).getByText(/Your dinner: Pepperoni Pizza \(450 cal\)/)).toBeTruthy()
    expect(within(plates).queryByRole('button', { name: "I'm eating this" })).toBeNull()
  })

  it('logs a typed-in meal from somewhere else, and rejects one without calories', async () => {
    saveProfile(profile)
    render(<App />)
    const plates = await screen.findByRole('region', { name: 'Suggested plates' })
    fireEvent.click(within(plates).getByText('Ate something else? Log your own plate'))
    fireEvent.change(within(plates).getByLabelText('What was it?'), {
      target: { value: 'Chipotle bowl' },
    })
    fireEvent.click(within(plates).getByRole('button', { name: 'Log it as my dinner' }))
    expect(within(plates).getByRole('alert').textContent).toMatch(/calories/)
    expect(localStorage.getItem('likes-v1')).toBeNull()

    fireEvent.change(within(plates).getByLabelText('Calories'), { target: { value: '900' } })
    fireEvent.click(within(plates).getByRole('button', { name: 'Log it as my dinner' }))
    const saved = JSON.parse(localStorage.getItem('likes-v1')!)
    expect(saved.meals[0]).toMatchObject({ mealName: 'Dinner', calories: 900 })
    expect(saved.meals[0].dishes[0]).toMatchObject({
      name: 'Chipotle bowl',
      stationName: 'Not from the menu',
    })
  })

  it('edits a suggested plate after "I\'m eating this": take a dish off, add one, save', async () => {
    saveProfile(profile)
    render(<App />)
    const plates = await screen.findByRole('region', { name: 'Suggested plates' })
    fireEvent.click(within(plates).getAllByRole('button', { name: "I'm eating this" })[0])
    const before = JSON.parse(localStorage.getItem('likes-v1')!).meals[0]
    expect(before.dishes.every((logged: { servings?: number }) => logged.servings! > 0)).toBe(true)

    fireEvent.click(within(plates).getByRole('button', { name: 'Edit what I ate' }))
    const picked = within(plates).getByRole('region', { name: 'Your plate' })
    // The plate opens with every logged dish on it.
    for (const logged of before.dishes)
      expect(within(picked).getByText(logged.name, { exact: false })).toBeTruthy()

    // Take the first dish off entirely, then add the carrot cake.
    const first = before.dishes[0]
    for (let step = 0; step < first.servings / 0.5; step++) {
      fireEvent.click(within(plates).getByRole('button', { name: `Less ${first.name}` }))
    }
    fireEvent.change(within(plates).getByLabelText('Find a dish at ISR'), {
      target: { value: 'carrot' },
    })
    const results = within(plates).getByRole('list', { name: 'Matching dishes' })
    fireEvent.click(within(results).getByRole('button', { name: /Carrot Cake/ }))
    fireEvent.click(within(plates).getByRole('button', { name: 'Save my dinner' }))

    const meals = JSON.parse(localStorage.getItem('likes-v1')!).meals
    expect(meals).toHaveLength(1)
    const names = meals[0].dishes.map((logged: { name: string }) => logged.name)
    expect(names).not.toContain(first.name)
    expect(names).toContain('Carrot Cake')
    const caloriesOf = (name: string) =>
      menu.meals[0].stations.flatMap((station) => station.items).find((item) => item.name === name)!
        .nutrition!.calories!
    expect(meals[0].calories).toBe(
      Math.round(before.calories - first.servings * caloriesOf(first.name) + 220),
    )
    // The edited plate is shown as the dinner, and editing has closed.
    expect(within(plates).getByText(/Your dinner: .*Carrot Cake/)).toBeTruthy()
    expect(within(plates).queryByRole('button', { name: 'Save my dinner' })).toBeNull()
  })

  it('shows how long dinner is served, and saves a long line tapped after logging', async () => {
    saveProfile(profile)
    const withHours = {
      ...menu,
      hours: [{ meal: 'Dinner', start: '16:30', end: '20:00' }],
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => withHours }))
    render(<App />)
    const plates = await screen.findByRole('region', { name: 'Suggested plates' })
    // 6 pm, so two hours of dinner are left.
    expect(within(plates).getByText(/Food until 8:00 PM: 2 h left/)).toBeTruthy()
    expect(within(plates).getAllByText(/^Lines: about \d+ min/).length).toBeGreaterThan(0)

    fireEvent.click(within(plates).getAllByRole('button', { name: "I'm eating this" })[0])
    const stations = within(plates).getByRole('group', { name: 'Stations with a long line' })
    const first = within(stations).getAllByRole('button')[0]
    const station = first.textContent!
    fireEvent.click(first)
    const saved = JSON.parse(localStorage.getItem('likes-v1')!)
    expect(saved.meals[0].longLines).toEqual([station])
    expect(first.getAttribute('aria-pressed')).toBe('true')
  })

  it('keeps the nutrients of an outside meal that was looked up, and counts them on Today', async () => {
    saveProfile(profile)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (address: string) => {
        if (address === '/api/estimate-food')
          return {
            ok: true,
            status: 200,
            json: async () => ({
              estimate: {
                name: 'Chipotle chicken bowl',
                amount: '1 bowl',
                calories: 900,
                proteinGrams: 55,
                carbGrams: 80,
                fatGrams: 35,
                fiberGrams: 14,
                sugarGrams: 6,
                saturatedFatGrams: 11,
                sodiumMilligrams: 1900,
                source: 'estimate',
                confidence: 'medium',
                note: '',
              },
            }),
          }
        if (address.includes('openfoodfacts')) return { ok: true, json: async () => ({ hits: [] }) }
        return { ok: true, json: async () => menu }
      }),
    )
    render(<App />)
    await screen.findByRole('region', { name: 'Suggested plates' })
    const outside = screen.getByRole('region', { name: 'Not from ISR', hidden: true })
    fireEvent.change(within(outside).getByLabelText('Describe anything you ate'), {
      target: { value: 'Chipotle chicken bowl' },
    })
    fireEvent.click(within(outside).getByRole('button', { name: 'Look it up', hidden: true }))
    fireEvent.click(await within(outside).findByRole('button', { name: 'Use this', hidden: true }))
    fireEvent.click(
      within(outside).getByRole('button', { name: 'Log it as my dinner', hidden: true }),
    )

    const [meal] = JSON.parse(localStorage.getItem('likes-v1')!).meals
    expect(meal).toMatchObject({
      mealName: 'Dinner',
      calories: 900,
      nutrients: { proteinGrams: 55, fiberGrams: 14, sodiumMilligrams: 1900 },
    })
    expect(meal.nutrientsIncomplete).toBeUndefined()
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(
      screen
        .getByRole('progressbar', { name: 'Protein eaten today' })
        .getAttribute('aria-valuenow'),
    ).toBe('55')
  })
})
