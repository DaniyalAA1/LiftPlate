// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'

const YOGURT_BARCODE = '0894700010045'

const yogurt = {
  status: 1,
  product: {
    product_name: 'Greek Yogurt Strawberry',
    brands: 'Chobani',
    serving_size: '1 container (150 g)',
    nutriments: {
      'energy-kcal_serving': 110,
      proteins_serving: 11,
      carbohydrates_serving: 15,
      fat_serving: 0,
    },
  },
}

/** Answers the food database like Open Food Facts, and the menu store with nothing. */
function foodDatabase(url: string) {
  if (url.includes(`openfoodfacts.org/api/v2/product/${YOGURT_BARCODE}`)) {
    return Promise.resolve({ ok: true, status: 200, json: async () => yogurt })
  }
  if (url.includes('openfoodfacts.org')) {
    return Promise.resolve({
      ok: false,
      status: 404,
      json: async () => ({ status: 0, status_verbose: 'product not found' }),
    })
  }
  return Promise.resolve({ ok: false, status: 404 })
}

function openToday() {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Today' }))
}

function lookUp(barcode: string) {
  fireEvent.change(screen.getByLabelText(/Type the barcode number/), {
    target: { value: barcode },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Look up' }))
}

beforeEach(() => {
  localStorage.setItem('usual-hall-v1', 'isr')
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-02T17:00:00Z'))
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => foodDatabase(String(url))),
  )
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('logging food by barcode', () => {
  it('fills in a packaged food from its barcode, and logs the servings eaten', async () => {
    openToday()
    lookUp('0894700 010045')

    const found = await screen.findByRole('region', { name: 'Chosen food' })
    expect(within(found).getByText('Chobani Greek Yogurt Strawberry')).toBeTruthy()
    expect(within(found).getByText(/^110 cal · 11 g protein · 15 g carbs · 0 g fat/)).toBeTruthy()

    fireEvent.change(within(found).getByLabelText('How many?'), { target: { value: '2' } })
    expect(within(found).getByText(/^220 cal/)).toBeTruthy()
    fireEvent.click(within(found).getByRole('button', { name: 'Add food' }))

    expect(
      screen.getByText(/Added Chobani Greek Yogurt Strawberry ×2 \(220 calories\)/),
    ).toBeTruthy()
    const saved = JSON.parse(localStorage.getItem('food-log-v1')!)
    expect(saved).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'Chobani Greek Yogurt Strawberry ×2',
          calories: 220,
          proteinGrams: 22,
        }),
      ]),
    )
  })

  it('sends the student to the label numbers when the barcode is unknown', async () => {
    openToday()
    lookUp('12345678')

    expect(await screen.findByText(/isn't in the free food databases/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Enter the numbers' }))
    expect(screen.getByLabelText('What was it?')).toBeTruthy()
    expect(screen.getByText('Know the numbers? Enter them').closest('details')!.open).toBe(true)
  })

  it('explains what a barcode is when the typed number is not one', () => {
    openToday()
    lookUp('123')
    expect(screen.getByText(/8 to 14 digits/)).toBeTruthy()
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes('openfoodfacts'))).toBe(
      false,
    )
  })
})
