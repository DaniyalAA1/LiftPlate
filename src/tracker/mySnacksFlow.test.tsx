// @vitest-environment jsdom
// Daniyal, 2026-12-17: save the snacks they have often, and have them pop up when adding one.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'
import type { FoodEntry } from './foodLog.ts'
import { testProfile } from './testFixtures.ts'

const ESTIMATE = {
  name: 'Homemade protein oats',
  amount: '1 bowl',
  calories: 420,
  proteinGrams: 32,
  carbGrams: 50,
  fatGrams: 10,
  fiberGrams: 7,
  sugarGrams: 9,
  saturatedFatGrams: 2,
  sodiumMilligrams: 180,
  source: 'estimate',
  confidence: 'medium',
  note: '',
  similarFood: 'Oatmeal',
}

const answer = (body: unknown) => ({ ok: true, status: 200, json: async () => body })

beforeEach(() => {
  localStorage.setItem('usual-hall-v1', 'isr')
  localStorage.setItem('profile-v1', JSON.stringify(testProfile))
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-17T23:00:00Z'))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (address: unknown) => {
      if (String(address) === '/api/estimate-food') return answer({ estimate: ESTIMATE })
      if (String(address) === '/api/brand-foods') return answer({ foods: [] })
      return { ok: false, status: 404, json: async () => ({}) }
    }),
  )
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const logged = () => JSON.parse(localStorage.getItem('food-log-v1') ?? '[]') as FoodEntry[]

function openToday() {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Today' }))
  return screen.getByRole('region', { name: 'Add a snack or food' })
}

describe('My snacks on the Today tab', () => {
  it('saves a food just added, then logs it again with one tap, every number kept', async () => {
    const card = openToday()
    expect(within(card).getByText(/Have the same snacks often/)).toBeTruthy()
    fireEvent.change(within(card).getByLabelText('What did you eat?'), {
      target: { value: 'protein oats' },
    })
    fireEvent.click(within(card).getByRole('button', { name: /Look it up|Search every brand/ }))
    const estimate = await within(card).findByRole('list', { name: 'Estimate' })
    fireEvent.click(within(estimate).getByRole('button'))
    const chosen = within(card).getByRole('region', { name: 'Chosen food' })
    fireEvent.click(within(chosen).getByRole('button', { name: /^Add / }))
    fireEvent.click(await within(card).findByRole('button', { name: /Save to My snacks/ }))
    expect(within(card).getByText('★ In My snacks')).toBeTruthy()

    const mySnacks = within(card).getByRole('list', { name: 'My snacks' })
    fireEvent.click(within(mySnacks).getByRole('button', { name: /Homemade protein oats/ }))
    const [first, again] = logged()
    expect(again).toMatchObject({
      name: first.name,
      calories: first.calories,
      proteinGrams: first.proteinGrams,
      fiberGrams: first.fiberGrams,
      sodiumMilligrams: first.sodiumMilligrams,
      date: '2026-12-17',
    })
  })

  it('shows a saved snack first when typing, and Edit removes it', () => {
    localStorage.setItem(
      'saved-foods-v1',
      JSON.stringify([
        {
          id: 'saved-1',
          name: 'Protein shake',
          calories: 170,
          proteinGrams: 26,
          carbGrams: 8,
          fatGrams: 4.5,
          savedAt: '2026-12-01T12:00:00Z',
        },
      ]),
    )
    const card = openToday()
    fireEvent.change(within(card).getByLabelText('What did you eat?'), {
      target: { value: 'shake' },
    })
    const fromSaved = within(card).getByRole('list', { name: 'From My snacks' })
    fireEvent.click(within(fromSaved).getByRole('button', { name: /Protein shake/ }))
    expect(logged()[0]).toMatchObject({ name: 'Protein shake', proteinGrams: 26 })

    fireEvent.click(within(card).getByRole('button', { name: 'Edit' }))
    fireEvent.click(
      within(card).getByRole('button', { name: 'Remove Protein shake from My snacks' }),
    )
    expect(within(card).queryByRole('list', { name: 'My snacks' })).toBeNull()
    expect(JSON.parse(localStorage.getItem('saved-foods-v1')!)).toEqual([])
  })

  it('offers no save for a one-tap size', () => {
    const card = openToday()
    fireEvent.click(within(card).getByRole('button', { name: /^Medium snack/ }))
    expect(within(card).queryByRole('button', { name: /Save to My snacks/ })).toBeNull()
  })
})
