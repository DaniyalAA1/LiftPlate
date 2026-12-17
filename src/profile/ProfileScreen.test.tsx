// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'
import { LIKES_STORAGE_KEY, NO_LIKES } from '../likes/likesStorage.ts'
import type { HallDayMenu, MenuItem } from '../menuTypes.ts'

function item(id: number, name: string, traits: string[], category = 'Entrees'): MenuItem {
  return {
    id,
    name,
    category,
    servingSize: 'Piece',
    traits,
    nutrition: {
      calories: 300,
      proteinGrams: category === 'Entrees' ? 30 : 4,
      fiberGrams: 3,
      sugarGrams: 1,
      sodiumMilligrams: 200,
      totalFatGrams: 8,
      saturatedFatGrams: 2,
      carbGrams: 20,
    },
  }
}

const menu: HallDayMenu = {
  hall: 'ISR',
  date: '2026-10-19',
  gatheredAt: '2026-10-19T10:39:00.000Z',
  meals: [
    {
      name: 'Lunch',
      stations: [
        {
          name: 'Grillworks',
          items: [
            item(1, 'Halal Chicken Salad', ['Eggs', 'Soy', 'Halal']),
            item(2, 'White Rice', ['Jain', 'Vegan', 'Vegetarian'], 'Starches'),
          ],
        },
      ],
    },
  ],
  selfServeBars: [],
}

function fillIn(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

function openProfile() {
  fireEvent.click(screen.getByRole('button', { name: 'Profile' }))
}

function fillOutProfile() {
  fillIn('Age', '19')
  fireEvent.click(screen.getByLabelText('Male'))
  fillIn('Height, feet', '6')
  fillIn('Height, inches', '4')
  fillIn('Weight, pounds', '200')
  const mealsEaten = within(screen.getByRole('group', { name: 'Meals you eat' }))
  fireEvent.click(mealsEaten.getByLabelText('Lunch'))
  fireEvent.click(mealsEaten.getByLabelText('Dinner'))
  fillIn('Activity level', 'light')
  fillIn('Body goal', 'recomp')
  fillIn('Training focus', 'strength')
}

function save() {
  fireEvent.click(screen.getByRole('button', { name: /^Save/ }))
}

beforeEach(() => {
  // The question about the usual dining hall is tested in App.test.tsx.
  localStorage.setItem('usual-hall-v1', 'isr')
  // The app only shows the menu for today on campus, so today is the menu's day.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-19T17:00:00Z'))
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => menu }))
  // The test browser cannot scroll; saving scrolls up to the targets.
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Profile', () => {
  it('shows the daily targets after a complete profile is saved', () => {
    render(<App />)
    openProfile()
    fillOutProfile()
    save()

    expect(screen.getByRole('heading', { name: 'Your daily targets' })).toBeTruthy()
    expect(screen.getByText(/Saved on this device/)).toBeTruthy()
  })

  it('clears a saved profile back to an empty form, and keeps it cleared after a reload', () => {
    render(<App />)
    openProfile()
    fillOutProfile()
    save()

    fireEvent.click(screen.getByRole('button', { name: 'Clear profile' }))
    // Nothing is erased until the second tap, and Cancel backs out.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('heading', { name: 'Your daily targets' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear profile' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, clear it' }))

    expect(screen.getByText(/Profile cleared/)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Your daily targets' })).toBeNull()
    expect((screen.getByLabelText('Age') as HTMLInputElement).value).toBe('')
    // The usual hall is not part of the profile, so it stays.
    expect(localStorage.getItem('usual-hall-v1')).toBe('isr')

    cleanup()
    render(<App />)
    openProfile()
    expect(screen.getByRole('heading', { name: 'Set up your profile' })).toBeTruthy()
  })

  it('takes any weekly amount, shows its calories, and warns past the safe range', () => {
    render(<App />)
    openProfile()
    fillOutProfile()
    fillIn('Body goal', 'loseFat')

    // Losing fat starts at 1 lb a week
    const amount = screen.getByLabelText('Pounds to lose a week') as HTMLInputElement
    expect(amount.value).toBe('1')
    expect(screen.getByText(/About 500 calories a day below maintenance/)).toBeTruthy()

    fillIn('Pounds to lose a week', '0.75')
    expect(screen.getByText(/About 370 calories a day below maintenance/)).toBeTruthy()
    expect(screen.queryByText(/NIH and CDC recommend/)).toBeNull()

    fillIn('Pounds to lose a week', '3')
    expect(screen.getByText(/About 1,500 calories a day below maintenance/)).toBeTruthy()
    expect(screen.getByText(/NIH and CDC recommend/)).toBeTruthy()

    fillIn('Body goal', 'gainWeight')
    expect((screen.getByLabelText('Pounds to gain a week') as HTMLInputElement).value).toBe('0.5')
    fillIn('Body goal', 'maintain')
    expect(screen.queryByLabelText(/^Pounds to (lose|gain) a week$/)).toBeNull()
  })

  it('uses a typed-in maintenance in place of the formula, and the math shows it', () => {
    render(<App />)
    openProfile()
    fillOutProfile()
    expect(screen.getByText(/The formula's estimate for you is/)).toBeTruthy()

    fillIn('Your maintenance calories', '3000')
    fillIn('Where your maintenance number comes from', 'watch')
    save()

    expect(screen.getByText(/By your own number, you burn about 3,000 calories a day/)).toBeTruthy()
    expect(screen.getByText(/^3,000 − 250 = 2,750/)).toBeTruthy()
    expect(screen.getByText(/from a fitness watch or app/)).toBeTruthy()
  })

  it('explains what to fix instead of saving an incomplete profile', () => {
    render(<App />)
    openProfile()
    save()

    expect(screen.queryByRole('heading', { name: 'Your daily targets' })).toBeNull()
    expect(screen.getByText(/Enter your age/)).toBeTruthy()
  })

  it('keeps the profile, restrictions included, after the app is closed and reopened', () => {
    render(<App />)
    openProfile()
    fillOutProfile()
    fireEvent.click(screen.getByLabelText('Eggs'))
    save()
    cleanup()

    render(<App />)
    openProfile()
    expect(screen.getByRole('heading', { name: 'Your daily targets' })).toBeTruthy()
    expect((screen.getByLabelText('Weight, pounds') as HTMLInputElement).value).toBe('200')
    expect((screen.getByLabelText('Eggs') as HTMLInputElement).checked).toBe(true)
  })

  it('marks dishes on the menu that break a restriction, with the reason', async () => {
    render(<App />)
    openProfile()
    fillOutProfile()
    fireEvent.click(screen.getByLabelText('Eggs'))
    save()
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))

    const chickenSalad = (await screen.findByText('Halal Chicken Salad')).closest('li')!
    expect(within(chickenSalad).getByText(/Doesn't fit: contains eggs/)).toBeTruthy()
    const rice = screen.getByText('White Rice').closest('li')!
    expect(within(rice).queryByText(/Doesn't fit/)).toBeNull()
    expect(screen.getByText('1 of 2 fit you')).toBeTruthy()
  })

  it('suggests a plate on the menu once a profile is saved', async () => {
    render(<App />)
    expect(await screen.findByText(/Set up your profile in the Profile tab/)).toBeTruthy()
    openProfile()
    fillOutProfile()
    save()
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))

    const plate = screen.getByRole('region', { name: 'Suggested plates' })
    expect(within(plate).getByText(/× Halal Chicken Salad/)).toBeTruthy()
  })

  it('opens the profile from the menu when no profile is set up yet', async () => {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Set up my profile' }))
    expect(screen.getByRole('heading', { name: 'Set up your profile' })).toBeTruthy()
  })

  it('restores the profile, usual hall, and never-suggest list after storage is wiped', async () => {
    let copied = ''
    localStorage.setItem('usual-hall-v1', 'ike')
    localStorage.setItem(LIKES_STORAGE_KEY, JSON.stringify({ ...NO_LIKES, blocked: ['Vegan Ham'] }))
    vi.stubGlobal('navigator', {
      userAgent: 'test',
      maxTouchPoints: 0,
      clipboard: { writeText: async (text: string) => void (copied = text) },
    })
    render(<App />)
    openProfile()
    fillOutProfile()
    fireEvent.click(screen.getByLabelText('Halal'))
    save()
    fireEvent.click(screen.getByRole('button', { name: 'Copy backup code' }))
    expect(await screen.findByText('Backup code copied.')).toBeTruthy()
    cleanup()
    localStorage.clear()
    localStorage.setItem('usual-hall-v1', 'isr')

    render(<App />)
    openProfile()
    expect(screen.queryByRole('heading', { name: 'Your daily targets' })).toBeNull()
    fillIn('Backup code to restore', copied)
    fireEvent.click(screen.getByRole('button', { name: 'Restore profile' }))

    expect(screen.getByRole('heading', { name: 'Your daily targets' })).toBeTruthy()
    expect((screen.getByLabelText('Halal') as HTMLInputElement).checked).toBe(true)
    // Restoring rebuilds the form; the confirmation must survive that.
    expect(screen.getByText(/Profile restored/)).toBeTruthy()
    expect(localStorage.getItem('usual-hall-v1')).toBe('ike')
    const neverSuggest = screen.getByRole('region', { name: 'Never suggest' })
    expect(within(neverSuggest).getByText('Vegan Ham')).toBeTruthy()
  })

  it('explains when a pasted backup code cannot be read', () => {
    render(<App />)
    openProfile()
    fillIn('Backup code to restore', 'not a code')
    fireEvent.click(screen.getByRole('button', { name: 'Restore profile' }))

    expect(screen.getByText(/could not be read/)).toBeTruthy()
  })
})
