// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.tsx'
import type { HallDayMenu, MenuItem } from './menuTypes.ts'

function item(id: number, name: string, calories: number | null): MenuItem {
  return {
    id,
    name,
    category: 'Entrees',
    servingSize: 'Piece',
    traits: [],
    nutrition: {
      calories,
      proteinGrams: 22,
      fiberGrams: 0,
      sugarGrams: 0,
      sodiumMilligrams: 430,
      totalFatGrams: 5,
      saturatedFatGrams: 1,
      carbGrams: 1,
    },
  }
}

const menu: HallDayMenu = {
  hall: 'ISR',
  date: '2026-10-06',
  gatheredAt: '2026-10-06T15:00:00.000Z',
  meals: [
    {
      name: 'Lunch',
      stations: [{ name: 'Grillworks', items: [item(1, 'Halal Beef Burger', 250)] }],
    },
    {
      name: 'Dinner',
      stations: [{ name: 'Latitude', items: [item(2, 'Greek Chicken Breast', 140)] }],
    },
  ],
  selfServeBars: [{ name: 'Salad Bar', items: [item(3, 'Spinach', 5)] }],
}

function respondWith(response: Partial<Response>) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response))
}

/** Sets the clock to a time on campus. October 6, 2026 is in daylight time, UTC-5. */
function setCampusTime(date: string, hour: number) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${date}T${String(hour + 5).padStart(2, '0')}:00:00Z`))
}

beforeEach(() => {
  localStorage.setItem('usual-hall-v1', 'isr')
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** The data files the app asked for, such as "isr/2026-10-06.json". */
function requestedFiles(): string[] {
  return vi.mocked(fetch).mock.calls.map(([url]) => String(url).split('/').slice(-2).join('/'))
}

describe('App', () => {
  it('shows the current meal with its stations, items, and nutrition', async () => {
    setCampusTime('2026-10-06', 12)
    respondWith({ ok: true, json: async () => menu })
    render(<App />)

    expect(await screen.findByText('Halal Beef Burger')).toBeTruthy()
    expect(screen.getByText('Grillworks')).toBeTruthy()
    expect(screen.getByText('250')).toBeTruthy()
    expect(screen.getByText('Tuesday, October 6')).toBeTruthy()
    expect(screen.getByText(/Updated 10:00 AM/)).toBeTruthy()
    expect(screen.queryByText('Greek Chicken Breast')).toBeNull()
    expect(requestedFiles()).toEqual(['isr/2026-10-06.json'])
  })

  it('shows a picture that fits each dish, in its station color', async () => {
    setCampusTime('2026-10-06', 12)
    respondWith({ ok: true, json: async () => menu })
    render(<App />)

    const burgerPicture = await screen.findByRole('img', { name: 'Burger' })
    expect(burgerPicture.textContent).toBe('🍔')
    const grillworks = burgerPicture.closest('.station') as HTMLElement
    expect(grillworks.style.getPropertyValue('--station')).toBe('#e8890c')
  })

  it('switches to another meal when its tab is pressed', async () => {
    setCampusTime('2026-10-06', 12)
    respondWith({ ok: true, json: async () => menu })
    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: 'Dinner' }))

    expect(screen.getByText('Greek Chicken Breast')).toBeTruthy()
    expect(screen.queryByText('Halal Beef Burger')).toBeNull()
  })

  it("says plainly when today's menu is not available, and shows no older menu", async () => {
    setCampusTime('2026-10-07', 12)
    respondWith({ ok: false, status: 404 })
    render(<App />)

    expect(await screen.findByText(/Today's ISR menu isn't available/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /university's site/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    // On this computer it looks in the gathered files, then in the hosted store.
    expect(requestedFiles()).toEqual(['isr/2026-10-07.json', 'isr/2026-10-07.json'])
  })

  it("uses the hosted store's menu when this computer has no file for today", async () => {
    setCampusTime('2026-10-06', 12)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('blob.vercel-storage.com')
          ? ({ ok: true, status: 200, json: async () => menu } as Response)
          : ({ ok: false, status: 404 } as Response),
      ),
    )
    render(<App />)

    expect(await screen.findByText('Halal Beef Burger')).toBeTruthy()
  })

  it('never shows a menu for another day, even if one comes back', async () => {
    setCampusTime('2026-10-07', 12)
    respondWith({ ok: true, json: async () => menu })
    render(<App />)

    expect(await screen.findByText(/Today's ISR menu isn't available/)).toBeTruthy()
    expect(screen.queryByText('Halal Beef Burger')).toBeNull()
  })

  it('explains the problem and offers a retry when the menu cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    render(<App />)

    expect(await screen.findByText(/could not be loaded/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })

  it('says so when no meals are posted', async () => {
    setCampusTime('2026-10-06', 12)
    respondWith({ ok: true, json: async () => ({ ...menu, meals: [], selfServeBars: [] }) })
    render(<App />)

    expect(await screen.findByText(/No meals are posted/)).toBeTruthy()
  })

  it('puts the screen tabs right under the title, ahead of the screens', async () => {
    setCampusTime('2026-10-06', 12)
    respondWith({ ok: true, json: async () => menu })
    render(<App />)
    await screen.findByText('Halal Beef Burger')

    // Wide screens show the tabs where they sit in the page, so they must come before the menu.
    const header = screen.getByRole('heading', { name: 'LiftPlate' }).closest('header')
    expect(header?.nextElementSibling).toBe(screen.getByRole('navigation', { name: 'Screen' }))
  })

  it('asks a new student where they usually eat, then opens to that hall', async () => {
    localStorage.clear()
    setCampusTime('2026-10-06', 12)
    respondWith({ ok: true, json: async () => menu })
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Where do you usually eat?' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ikenberry' }))

    expect(await screen.findByText('Halal Beef Burger')).toBeTruthy()
    expect(requestedFiles()).toEqual(['ike/2026-10-06.json'])
    expect(
      screen.getByRole('button', { name: 'Ikenberry Usual' }).getAttribute('aria-pressed'),
    ).toBe('true')

    // Opening the app again goes straight to Ikenberry without asking.
    cleanup()
    render(<App />)
    expect(screen.queryByRole('heading', { name: 'Where do you usually eat?' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Ikenberry Usual' })).toBeTruthy()
  })

  it('shows another hall for one visit without changing the usual one', async () => {
    setCampusTime('2026-10-06', 12)
    respondWith({ ok: true, json: async () => menu })
    render(<App />)
    await screen.findByText('Halal Beef Burger')

    fireEvent.click(screen.getByRole('button', { name: 'PAR' }))
    expect(await screen.findByText(/Just for this visit. You usually eat at ISR/)).toBeTruthy()
    await screen.findByText('Halal Beef Burger')
    expect(requestedFiles()).toEqual(['isr/2026-10-06.json', 'par/2026-10-06.json'])

    cleanup()
    render(<App />)
    expect(screen.getByRole('button', { name: 'ISR Usual' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
  })

  it('makes the hall being viewed the usual one when asked', async () => {
    setCampusTime('2026-10-06', 12)
    respondWith({ ok: true, json: async () => menu })
    render(<App />)
    await screen.findByText('Halal Beef Burger')

    fireEvent.click(screen.getByRole('button', { name: 'LAR' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Make LAR my usual' }))

    expect(screen.getByRole('button', { name: 'LAR Usual' })).toBeTruthy()
    expect(screen.queryByText(/Just for this visit/)).toBeNull()
  })

  it('moves on to the next meal when reopened hours later, as an installed app is', async () => {
    setCampusTime('2026-10-06', 12)
    respondWith({ ok: true, json: async () => menu })
    render(<App />)
    await screen.findByText('Halal Beef Burger')

    setCampusTime('2026-10-06', 18)
    document.dispatchEvent(new Event('visibilitychange'))

    expect(await screen.findByText('Greek Chicken Breast')).toBeTruthy()
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2)
  })

  it('keeps the menu on screen when reopened with no signal', async () => {
    setCampusTime('2026-10-06', 12)
    respondWith({ ok: true, json: async () => menu })
    render(<App />)
    await screen.findByText('Halal Beef Burger')

    vi.mocked(fetch).mockRejectedValue(new Error('offline'))
    setCampusTime('2026-10-06', 18)
    document.dispatchEvent(new Event('visibilitychange'))

    await vi.waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('Halal Beef Burger')).toBeTruthy()
    expect(screen.queryByText(/could not be loaded/)).toBeNull()
  })

  it("drops yesterday's menu when reopened the next day with no signal", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setCampusTime('2026-10-06', 12)
    respondWith({ ok: true, json: async () => menu })
    render(<App />)
    await screen.findByText('Halal Beef Burger')

    vi.mocked(fetch).mockRejectedValue(new Error('offline'))
    setCampusTime('2026-10-07', 12)
    document.dispatchEvent(new Event('visibilitychange'))

    expect(await screen.findByText(/could not be loaded/)).toBeTruthy()
    expect(screen.queryByText('Halal Beef Burger')).toBeNull()
  })
})
