// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'
import type { HallDayMenu, MenuItem } from '../menuTypes.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { NO_RESTRICTIONS } from '../profile/restrictions.ts'
import { NO_TREATS } from '../plan/treats.ts'
import { NO_FOOD_KINDS } from './foodKinds.ts'

function dish(
  id: number,
  name: string,
  category: string,
  calories: number,
  protein: number,
): MenuItem {
  return {
    id,
    name,
    category,
    servingSize: 'Piece',
    traits: [],
    nutrition: {
      calories,
      proteinGrams: protein,
      fiberGrams: 3,
      sugarGrams: 1,
      sodiumMilligrams: 200,
      totalFatGrams: 8,
      saturatedFatGrams: 2,
      carbGrams: 20,
      // The to-go box limits servings by weight.
      servingGrams: 100,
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
          name: 'Fusion 48',
          items: [
            dish(1, 'Beef Bulgogi', 'Entrees', 130, 24),
            dish(2, 'Mongolian Beef', 'Entrees', 180, 19),
            dish(3, 'Beef Chili', 'Soups', 220, 16),
            dish(4, 'Grilled Chicken Breast', 'Entrees', 130, 21),
            dish(5, 'Quinoa Salad', 'Salads & Salad Bar', 150, 5),
            dish(6, 'Pita Bread', 'Breads', 170, 6),
          ],
        },
      ],
    },
  ],
  selfServeBars: [],
}

const profile: Profile = {
  units: 'imperial',
  age: 19,
  sex: 'male',
  heightCm: 193.04,
  weightKg: 90.718474,
  bodyFatPercent: null,
  activityLevel: 'light',
  ownMaintenance: null,
  bodyGoal: 'recomp',
  paceKgPerWeek: 0,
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

function setTime(iso: string) {
  vi.setSystemTime(new Date(iso))
}

function plateCard() {
  return screen.getByRole('region', { name: 'Suggested plates' })
}

/** The first, best-fitting plate option. */
function firstOption() {
  return within(plateCard()).getAllByRole('article')[0]
}

function menuRow(name: string) {
  return screen
    .getAllByText(name)
    .find((element) => element.closest('.station'))!
    .closest('li')!
}

beforeEach(() => {
  // The question about the usual dining hall is tested in App.test.tsx.
  localStorage.setItem('usual-hall-v1', 'isr')
  vi.useFakeTimers({ toFake: ['Date'] })
  setTime('2026-10-19T17:00:00Z')
  localStorage.setItem('profile-v1', JSON.stringify(profile))
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => menu }))
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('learning what the student likes', () => {
  it('asks how the meal was the next time the app is opened, and saves the ratings', async () => {
    render(<App />)
    await screen.findByRole('region', { name: 'Suggested plates' })
    fireEvent.click(within(firstOption()).getByRole('button', { name: "I'm eating this" }))
    expect(within(plateCard()).getByText(/Logged/)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'How was your lunch?' })).toBeNull()
    cleanup()

    setTime('2026-10-19T18:30:00Z')
    render(<App />)
    const prompt = await screen.findByRole('region', { name: 'How was your lunch?' })
    const dishes = within(prompt).getAllByRole('group')
    for (const group of dishes) fireEvent.click(within(group).getByRole('button', { name: /: 8$/ }))
    fireEvent.click(within(prompt).getByRole('button', { name: 'Save ratings' }))

    expect(screen.queryByRole('region', { name: 'How was your lunch?' })).toBeNull()
    expect(screen.getByText(/Your suggestions will use these ratings/)).toBeTruthy()
  })

  it('offers three plates with different mains, and logs the one the student picks', async () => {
    render(<App />)
    await screen.findByRole('region', { name: 'Suggested plates' })
    const options = within(plateCard()).getAllByRole('article')
    expect(options).toHaveLength(3)
    const mains = options.map((option) => option.querySelector('.plate-dish')!.textContent)
    expect(new Set(mains).size).toBe(3)

    fireEvent.click(within(options[1]).getByRole('button', { name: "I'm eating this" }))

    const after = within(plateCard()).getAllByRole('article')
    expect(within(after[1]).getByText('Your choice')).toBeTruthy()
    expect(within(after[1]).getByText(/Logged/)).toBeTruthy()
    expect(within(plateCard()).queryAllByRole('button', { name: "I'm eating this" })).toHaveLength(
      0,
    )
    const saved = JSON.parse(localStorage.getItem('likes-v1')!)
    const mainName = mains[1]!.replace(/^\d+ × /, '')
    expect(saved.meals[0].dishes[0].name).toBe(mainName)
  })

  it('fits plates to the to-go box, and can start lunch on To go every time', async () => {
    render(<App />)
    await screen.findByRole('region', { name: 'Suggested plates' })
    expect(within(plateCard()).queryByText(/Big half/)).toBeNull()

    fireEvent.click(within(plateCard()).getByRole('button', { name: 'To go' }))
    expect(within(plateCard()).getByText(/put it in the fridge by then/i)).toBeTruthy()
    expect(within(firstOption()).getAllByText(/Big half/).length).toBeGreaterThan(0)

    fireEvent.click(
      within(plateCard()).getByRole('button', { name: 'Always start lunch on To go' }),
    )
    expect(JSON.parse(localStorage.getItem('profile-v1')!).toGoMeals).toEqual(['Lunch'])
    cleanup()

    render(<App />)
    await screen.findByRole('region', { name: 'Suggested plates' })
    const toGoButton = within(plateCard()).getByRole('button', { name: 'To go' })
    expect(toGoButton.getAttribute('aria-pressed')).toBe('true')
    expect(within(plateCard()).getByText(/Your lunch always starts on To go/)).toBeTruthy()
  })

  it('plans around a usual snack, and logging it leaves the plate alone', async () => {
    localStorage.setItem(
      'profile-v1',
      JSON.stringify({
        ...profile,
        snacking: { frequency: 'once', usual: ['greekYogurt'], feeling: 'works' },
      }),
    )
    render(<App />)
    await screen.findByRole('region', { name: 'Suggested plates' })
    expect(
      within(plateCard()).getByText(/set aside for your usual snacks \(greek yogurt\)/),
    ).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    fireEvent.click(screen.getByRole('button', { name: /Had my usual: Greek yogurt/ }))
    expect(screen.getByText(/already planned for, so your meals stay the same/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    expect(within(plateCard()).queryByText(/than planned today/)).toBeNull()
  })

  it('hides a dish rated 0 from the plate and marks it on the menu', async () => {
    render(<App />)
    const plate = await screen.findByRole('region', { name: 'Suggested plates' })
    // The first dish listed on the plate is its main.
    const main = plate.querySelector('.plate-dish')!.textContent!
    const mainName = main.replace(/^\d+ × /, '')

    const row = menuRow(mainName)
    fireEvent.click(within(row).getByRole('button', { name: 'Rate' }))
    fireEvent.click(within(row).getByRole('button', { name: `${mainName}: 0` }))

    expect(within(plateCard()).queryByText(new RegExp(`× ${mainName}`))).toBeNull()
    expect(within(menuRow(mainName)).getByText(/you rated it 0/)).toBeTruthy()
  })

  it('drops a dish tapped "Not for me" from every plate, and Profile can bring it back', async () => {
    render(<App />)
    await screen.findByRole('region', { name: 'Suggested plates' })
    const mainName = firstOption()
      .querySelector('.plate-dish')!
      .textContent!.replace(/^\d+ × /, '')

    fireEvent.click(
      within(firstOption()).getByRole('button', { name: `Not for me: never suggest ${mainName}` }),
    )

    expect(within(plateCard()).queryByText(new RegExp(`× ${mainName}`))).toBeNull()
    expect(within(plateCard()).getByText(`${mainName} won't be suggested again.`)).toBeTruthy()
    expect(within(menuRow(mainName)).getByText(/on your never-suggest list/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Profile' }))
    const list = screen.getByRole('region', { name: 'Never suggest' })
    fireEvent.click(
      within(list).getByRole('button', {
        name: `Remove ${mainName}, so it can be suggested again`,
      }),
    )
    expect(within(list).getByText(`${mainName} can be suggested again.`)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    // Back on the plates, possibly as a top-up protein on another plate too.
    expect(within(plateCard()).getAllByText(new RegExp(`× ${mainName}`)).length).toBeGreaterThan(0)
  })

  it('can never suggest a dish from its row on the menu', async () => {
    render(<App />)
    await screen.findByRole('region', { name: 'Suggested plates' })
    const row = menuRow('Beef Chili')
    fireEvent.click(within(row).getByRole('button', { name: 'Rate' }))
    fireEvent.click(within(row).getByRole('button', { name: 'Never suggest it' }))

    expect(within(menuRow('Beef Chili')).getByText(/on your never-suggest list/)).toBeTruthy()
    expect(within(plateCard()).queryByText(/× Beef Chili/)).toBeNull()
    fireEvent.click(within(menuRow('Beef Chili')).getByRole('button', { name: 'Suggest again' }))
    expect(within(menuRow('Beef Chili')).queryByText(/never-suggest/)).toBeNull()
  })

  it('expects the student to like a new beef dish after rating other beef dishes highly', async () => {
    render(<App />)
    await screen.findByRole('region', { name: 'Suggested plates' })
    for (const name of ['Beef Bulgogi', 'Mongolian Beef']) {
      const row = menuRow(name)
      fireEvent.click(within(row).getByRole('button', { name: 'Rate' }))
      fireEvent.click(within(row).getByRole('button', { name: `${name}: 9` }))
    }

    expect(within(menuRow('Beef Chili')).getByText(/Might like: .* beef/)).toBeTruthy()
  })

  it('asks right away when the student taps "Done eating? Rate it now"', async () => {
    render(<App />)
    await screen.findByRole('region', { name: 'Suggested plates' })
    fireEvent.click(within(firstOption()).getByRole('button', { name: "I'm eating this" }))
    fireEvent.click(within(plateCard()).getByRole('button', { name: 'Done eating? Rate it now' }))

    expect(screen.getByRole('region', { name: 'How was your lunch?' })).toBeTruthy()
  })

  it('asks when the app comes back on screen 20 minutes later, without a reload', async () => {
    render(<App />)
    await screen.findByRole('region', { name: 'Suggested plates' })
    fireEvent.click(within(firstOption()).getByRole('button', { name: "I'm eating this" }))

    setTime('2026-10-19T17:25:00Z')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })

    expect(screen.getByRole('region', { name: 'How was your lunch?' })).toBeTruthy()
  })

  it('leaves red meat off the plate once three red-meat meals are logged this week', async () => {
    const beefMeal = (date: string, mealName: string) => ({
      id: `${date}-${mealName}`,
      date,
      mealName,
      loggedAt: `${date}T17:00:00.000Z`,
      dishes: [{ name: 'Beef Bulgogi', stationName: 'Fusion 48', meat: 'red' }],
      status: 'rated',
    })
    localStorage.setItem(
      'likes-v1',
      JSON.stringify({
        meals: [
          beefMeal('2026-10-19', 'Breakfast'),
          beefMeal('2026-10-19', 'Dinner'),
          // Last week's meal does not count toward this week.
          beefMeal('2026-10-18', 'Dinner'),
          beefMeal('2026-10-20', 'Lunch'),
        ],
        ratings: [],
      }),
    )
    render(<App />)
    const plate = await screen.findByRole('region', { name: 'Suggested plates' })

    expect(within(plate).getByText(/Red meat this week: 3 of 3 meals/)).toBeTruthy()
    expect(within(plate).queryByText(/Beef/)).toBeNull()
    expect(within(menuRow('Beef Bulgogi')).getByText('Red meat')).toBeTruthy()
  })
})
