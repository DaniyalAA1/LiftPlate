// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'
import type { HallDayMenu, Meal, MenuItem } from '../menuTypes.ts'
import { testProfile } from '../tracker/testFixtures.ts'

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

function meal(name: string, firstId: number, main: string): Meal {
  return {
    name,
    stations: [
      {
        name: 'Grillworks',
        items: [
          dish(firstId, main, 'Entrees', 200, 30),
          dish(firstId + 1, `${name} Broccoli`, 'Vegetables', 40, 3),
          dish(firstId + 2, `${name} Brown Rice`, 'Starches', 160, 4),
        ],
      },
    ],
  }
}

// Monday, October 19, 2026.
const menu: HallDayMenu = {
  hall: 'ISR',
  date: '2026-10-19',
  gatheredAt: '2026-10-19T10:39:00.000Z',
  meals: [meal('Lunch', 1, 'Lemon Chicken'), meal('Dinner', 11, 'Turkey Meatloaf')],
  selfServeBars: [],
}

beforeEach(() => {
  localStorage.setItem('usual-hall-v1', 'isr')
  localStorage.setItem('profile-v1', JSON.stringify(testProfile))
  vi.useFakeTimers({ toFake: ['Date'] })
  // Noon on campus.
  vi.setSystemTime(new Date('2026-10-19T17:00:00Z'))
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => menu }))
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the whole day on the Menu', () => {
  it('shows lunch and dinner together, and makes room for the snacks chosen', async () => {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Whole day' }))
    const day = screen.getByRole('region', { name: 'Your whole day' })
    expect(within(day).getByRole('article', { name: /Lunch/ })).toBeTruthy()
    expect(within(day).getByText(/Lemon Chicken/)).toBeTruthy()
    expect(within(day).getByText(/Turkey Meatloaf/)).toBeTruthy()
    expect(within(day).getByLabelText('Snacks today').textContent).toBe('0')
    expect(within(day).getByRole('button', { name: 'Fewer snacks' })).toHaveProperty(
      'disabled',
      true,
    )
    expect(within(day).getByText(/calories (over|under) your|Right on your/)).toBeTruthy()

    fireEvent.click(within(day).getByRole('button', { name: 'More snacks' }))
    expect(within(day).getByLabelText('Snacks today').textContent).toBe('1')
    expect(within(day).getByText(/About 200 calories set aside/)).toBeTruthy()

    // The meal tab plans around the same snack.
    fireEvent.click(within(day).getByRole('button', { name: 'See all dinner options' }))
    const plates = screen.getByRole('region', { name: 'Suggested plates' })
    expect(within(plates).getByText(/About 200 calories a day are set aside/)).toBeTruthy()
  })
})
