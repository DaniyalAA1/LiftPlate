// @vitest-environment jsdom
// Daniyal, 2026-12-17: structure over winter break, with meals at home and eating out.
import { readFileSync } from 'node:fs'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'
import type { FoodEntry } from '../tracker/foodLog.ts'
import { testProfile } from '../tracker/testFixtures.ts'

const answer = (body: unknown) => ({ ok: true, status: 200, json: async () => body })

beforeEach(() => {
  localStorage.setItem('usual-hall-v1', 'isr')
  localStorage.setItem(
    'profile-v1',
    JSON.stringify({
      ...testProfile,
      sweetTreats: { mode: 'anytime', days: [], perWeek: 2, size: 'medium' },
    }),
  )
  vi.useFakeTimers({ toFake: ['Date'] })
  // Noon in Chicago.
  vi.setSystemTime(new Date('2026-12-20T18:00:00Z'))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (address: unknown) => {
      for (const file of ['usdaFoods', 'restaurantFoods'])
        if (String(address).includes(file))
          return answer(JSON.parse(readFileSync(`src/foods/data/${file}.json`, 'utf8')))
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

describe('Home & out', () => {
  it('suggests home meals, logs one to Today, and opens there next time', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Home & out' }))
    const home = screen.getByRole('region', { name: 'Eating at home' })
    fireEvent.click(within(home).getByRole('button', { name: 'Dinner' }))
    const ideas = within(home).getByRole('list', { name: 'Ideas for dinner' })
    const first = within(ideas).getAllByRole('article')[0]
    const name = within(first).getByRole('heading').textContent!
    fireEvent.click(within(first).getByRole('button', { name: 'I ate this' }))
    expect(logged()[0]).toMatchObject({ name: `${name} (home)`, date: '2026-12-20' })
    expect(logged()[0].proteinGrams).toBeGreaterThan(30)
    expect(within(home).getByRole('status').textContent).toMatch(/counts on Today/)

    cleanup()
    render(<App />)
    expect(screen.getByRole('region', { name: 'Eating at home' })).toBeTruthy()
  })

  it('plans two meals a day when asked, each half the day, and keeps the choice', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Home & out' }))
    const home = screen.getByRole('region', { name: 'Eating at home' })
    fireEvent.click(within(home).getByRole('button', { name: '2 meals today' }))
    const which = within(home).getByRole('group', { name: 'Which meal' })
    expect(within(which).queryByRole('button', { name: 'Breakfast' })).toBeNull()
    expect(within(which).getByRole('button', { name: 'Lunch' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
    // Lunch and dinner each get half of the day's calories.
    expect(
      within(home).getByText(/The rest of your day: lunch about 1,180 cal, dinner about 1,180 cal/),
    ).toBeTruthy()
    const first = within(home).getAllByRole('article')[0]
    fireEvent.click(within(first).getByRole('button', { name: 'I ate this' }))
    expect(logged()[0].calories).toBeGreaterThan(1180 * 0.9)
    expect(logged()[0].sodiumMilligrams).toBeLessThanOrEqual(1000)

    cleanup()
    render(<App />)
    expect(screen.getByRole('button', { name: '2 meals today' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
  })

  it('never suggests dinner over its sodium share, even with nothing logged', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Home & out' }))
    const home = screen.getByRole('region', { name: 'Eating at home' })
    fireEvent.click(within(home).getByRole('button', { name: 'Dinner' }))
    for (const idea of within(home).getAllByRole('article')) {
      const sodium = Number(/([\d,]+) mg sodium/.exec(idea.textContent!)![1].replace(',', ''))
      // A third of the test profile's 2,000 mg sodium goal.
      expect(sodium).toBeLessThanOrEqual(667)
    }
  })

  it('adds a treat and sizes the meal around it', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Home & out' }))
    const home = screen.getByRole('region', { name: 'Eating at home' })
    fireEvent.click(within(home).getByRole('button', { name: 'Dinner' }))
    fireEvent.click(within(home).getByRole('button', { name: /Add a sweet treat/ }))
    expect(within(home).getByText(/^Treat: /)).toBeTruthy()
    const first = within(home).getAllByRole('article')[0]
    fireEvent.click(within(first).getByRole('button', { name: 'I ate this' }))
    expect(logged()[0].calories).toBeGreaterThan(400)
  })

  it('finds the best picks at a chain restaurant', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Home & out' }))
    const out = screen.getByRole('region', { name: 'Eating out' })
    fireEvent.change(within(out).getByLabelText('Which restaurant?'), {
      target: { value: 'panera' },
    })
    fireEvent.click(within(out).getByRole('button', { name: 'Best picks' }))
    const picks = await within(out).findByRole('list', { name: /Best picks at Panera/ })
    const buttons = within(picks).getAllByRole('button')
    expect(buttons.length).toBeGreaterThan(2)
    fireEvent.click(buttons[0])
    expect(logged()[0].name).toMatch(/Panera/)
  })
})
