// @vitest-environment jsdom
/// <reference types="node" />
// Daniyal, 2026-12-13: "all ways of logging should log this ... legit every statistic".
// One test for each way to log food, each checking everything that was saved.
import { readFileSync } from 'node:fs'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'
import type { LoggedMeal } from '../likes/likesStorage.ts'
import type { HallDayMenu, MenuItem } from '../menuTypes.ts'
import type { FoodEntry } from '../tracker/foodLog.ts'
import type { MoreInfo } from '../tracker/moreNutrients.ts'
import { NUTRIENT_KEYS } from '../tracker/nutrients.ts'
import { testProfile } from '../tracker/testFixtures.ts'
import { CORE_KEYS } from './foodAmounts.ts'

function dish(id: number, name: string, category: string, calories: number): MenuItem {
  return {
    id,
    name,
    category,
    servingSize: 'Piece',
    traits: [],
    nutrition: {
      calories,
      proteinGrams: 20,
      fiberGrams: 3,
      sugarGrams: 2,
      sodiumMilligrams: 200,
      totalFatGrams: 6,
      saturatedFatGrams: 2,
      carbGrams: 20,
      more: { calciumMilligrams: 100, ironMilligrams: 1.8, cholesterolMilligrams: 40 },
    },
  }
}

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
            dish(1, 'Grilled Chicken Breast', 'Entrees', 130),
            dish(2, 'Pepperoni Pizza', 'Entrees', 300),
            dish(3, 'Quinoa', 'Starches', 110),
            dish(4, 'Steamed Broccoli Florets', 'Vegetables', 40),
          ],
        },
      ],
    },
  ],
  selfServeBars: [],
}

const CHOBANI = {
  id: 'b1',
  name: 'Chobani Zero Sugar Vanilla',
  barcode: '0818290017000',
  serving: '1 container (150 g)',
  servingGrams: 150,
  // Per 100 g: calories, protein, carbs, fat, fiber, sugar, saturated fat, sodium.
  amounts: [40, 8, 3.3, 0, 0, 0, 0, 37],
}

const FOOD_TRUCK = {
  name: 'Cevapi plate',
  amount: '1 plate',
  calories: 900,
  proteinGrams: 45,
  carbGrams: 60,
  fatGrams: 50,
  fiberGrams: 4,
  sugarGrams: 5,
  saturatedFatGrams: 20,
  sodiumMilligrams: 1500,
  source: 'estimate',
  confidence: 'medium',
  note: '',
  similarFood: 'Gyro sandwich',
}

const answer = (body: unknown) => ({ ok: true, status: 200, json: async () => body })

function internet(address: string) {
  for (const file of ['usdaFoods', 'restaurantFoods'])
    if (address.includes(file))
      return answer(JSON.parse(readFileSync(`src/foods/data/${file}.json`, 'utf8')))
  if (address === '/api/brand-foods') return answer({ foods: [CHOBANI] })
  if (address === '/api/estimate-food') return answer({ estimate: FOOD_TRUCK })
  if (address.includes('openfoodfacts')) return { ok: false, status: 404 }
  return answer(menu)
}

beforeEach(() => {
  localStorage.setItem('usual-hall-v1', 'isr')
  localStorage.setItem(
    'profile-v1',
    JSON.stringify({
      ...testProfile,
      snacking: { frequency: 'once', usual: ['greekYogurt', 'other'], feeling: 'works' },
    }),
  )
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-19T23:00:00Z'))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (address: unknown) => internet(String(address))),
  )
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const savedFoods = () => JSON.parse(localStorage.getItem('food-log-v1') ?? '[]') as FoodEntry[]
const savedMeal = () =>
  (JSON.parse(localStorage.getItem('likes-v1') ?? '{"meals":[]}') as { meals: LoggedMeal[] })
    .meals[0]

/** Vitamins and minerals were saved too, not only the macros. */
function expectVitamins(info: MoreInfo) {
  for (const key of ['calciumMilligrams', 'vitaminCMilligrams', 'potassiumMilligrams'] as const)
    expect(info.more?.[key], key).toBeTypeOf('number')
  expect(Object.keys(info.more ?? {}).length).toBeGreaterThan(20)
}

function expectEverything(food: FoodEntry | undefined) {
  if (!food) throw new Error('nothing was logged')
  for (const key of CORE_KEYS) expect(food[key], key).toBeTypeOf('number')
  expectVitamins(food)
}

async function openToday() {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Today' }))
  return screen.getByRole('region', { name: 'Add a snack or food' })
}

async function openOwnPlate() {
  render(<App />)
  const plates = await screen.findByRole('region', { name: 'Suggested plates' })
  fireEvent.click(within(plates).getByText('Ate something else? Log your own plate'))
  return plates
}

/** Logs the food chosen in the finder. The form for typing numbers has the same button. */
function addChosen(where: HTMLElement) {
  const chosen = within(where).getByRole('region', { name: 'Chosen food' })
  fireEvent.click(within(chosen).getByRole('button', { name: /^Add / }))
}

async function find(where: HTMLElement, text: string, food: RegExp) {
  const box = within(where).getByLabelText('What did you eat?')
  fireEvent.focus(box)
  fireEvent.change(box, { target: { value: text } })
  const list = await within(where).findByRole('list', { name: 'Matching foods' })
  fireEvent.click(within(list).getAllByRole('button', { name: food })[0])
}

describe('every way to log on Today saves every number', () => {
  it('a food from the database', async () => {
    const card = await openToday()
    await find(card, '2 bananas', /^Banana, raw/)
    addChosen(card)
    const [banana] = savedFoods()
    expect(banana.name).toBe('Banana, raw ×2')
    expectEverything(banana)
    // The USDA lists them itself, so none is an estimate.
    expect(banana.moreEstimated).toBeUndefined()
    expect(banana.estimated).toBeUndefined()
  })

  it('a chain restaurant item, with the vitamins it does not publish marked as estimates', async () => {
    const card = await openToday()
    await find(card, 'panda express orange chicken', /^Panda Express Orange Chicken/)
    addChosen(card)
    const [chicken] = savedFoods()
    expect(chicken).toMatchObject({ calories: 370, sodiumMilligrams: 610 })
    expectEverything(chicken)
    expect(chicken.moreEstimated).toContain('vitaminCMilligrams')
    expect(chicken.moreEstimated).not.toContain('cholesterolMilligrams')
  })

  it('a packaged brand searched online', async () => {
    const card = await openToday()
    fireEvent.change(within(card).getByLabelText('What did you eat?'), {
      target: { value: 'chobani zero sugar' },
    })
    fireEvent.click(within(card).getByRole('button', { name: /Look it up|Search every brand/ }))
    const labels = await within(card).findByRole('list', { name: 'Package labels' })
    fireEvent.click(within(labels).getByRole('button', { name: /Chobani/ }))
    expect(within(card).getByText(/^60 cal · 12 g protein/)).toBeTruthy()
    addChosen(card)
    expect(savedFoods()[0]).toMatchObject({ calories: 60, proteinGrams: 12, sodiumMilligrams: 56 })
  })

  it('something no database has, estimated by the AI', async () => {
    const card = await openToday()
    fireEvent.change(within(card).getByLabelText('What did you eat?'), {
      target: { value: 'cevapi from the food truck' },
    })
    fireEvent.click(within(card).getByRole('button', { name: /Look it up|Search every brand/ }))
    const estimate = await within(card).findByRole('list', { name: 'Estimate' })
    fireEvent.click(within(estimate).getByRole('button'))
    addChosen(card)
    expect(savedFoods()[0]).toMatchObject({ calories: 900, estimated: true })
    expectEverything(savedFoods()[0])
  })

  it('a scanned barcode', async () => {
    const card = await openToday()
    fireEvent.change(within(card).getByLabelText(/Type the barcode number/), {
      target: { value: '0818290017000' },
    })
    fireEvent.click(within(card).getByRole('button', { name: 'Look up' }))
    const found = await within(card).findByRole('region', { name: 'Chosen food' })
    fireEvent.click(within(found).getByRole('button', { name: 'Add food' }))
    const [yogurt] = savedFoods()
    for (const key of CORE_KEYS) expect(yogurt[key], key).toBeTypeOf('number')
  })

  it.each(['Small snack', 'Medium snack', 'Large snack', 'Meal out'])(
    'the one-tap size “%s”',
    async (name) => {
      const card = await openToday()
      fireEvent.click(within(card).getByRole('button', { name: new RegExp(`^${name}`) }))
      expectEverything(savedFoods()[0])
      expect(savedFoods()[0].estimated).toBe(true)
    },
  )

  it.each(['Greek yogurt', 'Something else'])('the usual snack “%s”', async (name) => {
    await openToday()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`Had my usual: ${name}`) }))
    expectEverything(savedFoods()[0])
    expect(savedFoods()[0].usualSnack).toBe(true)
  })

  it('only a name and calories typed in: the rest is filled in and shown first', async () => {
    const card = await openToday()
    fireEvent.change(within(card).getByLabelText('What was it?'), {
      target: { value: 'chicken burrito' },
    })
    fireEvent.change(within(card).getByLabelText('Calories'), { target: { value: '900' } })
    const form = within(card).getByLabelText('What was it?').closest('form')!
    fireEvent.submit(form)
    await within(card).findByText(/Blanks filled in from “Burrito, chicken/)
    expect(savedFoods()).toEqual([])
    expect((within(card).getByLabelText('Protein (g)') as HTMLInputElement).value).not.toBe('')
    fireEvent.submit(form)
    await waitFor(() => expect(savedFoods()).toHaveLength(1))
    expect(savedFoods()[0]).toMatchObject({ calories: 900, estimated: true })
    expectEverything(savedFoods()[0])
  })

  it('the same food again, from its button', async () => {
    const card = await openToday()
    await find(card, 'banana', /^Banana, raw/)
    addChosen(card)
    fireEvent.click(within(card).getByRole('button', { name: /^Banana, raw · / }))
    expect(savedFoods()).toHaveLength(2)
    expectEverything(savedFoods()[1])
  })
})

describe('every way to log a meal on the Menu saves every number', () => {
  it('a suggested plate, with the minerals on the dining hall labels', async () => {
    render(<App />)
    const plates = await screen.findByRole('region', { name: 'Suggested plates' })
    fireEvent.click(within(plates).getAllByRole('button', { name: "I'm eating this" })[0])
    expect(Object.keys(savedMeal().nutrients!)).toHaveLength(NUTRIENT_KEYS.length)
    expect(savedMeal().more?.calciumMilligrams).toBeGreaterThan(0)
  })

  it('a Chipotle burrito added up from its ingredients, beside a dish from the menu', async () => {
    const plates = await openOwnPlate()
    fireEvent.change(within(plates).getByLabelText('Find a dish at ISR'), {
      target: { value: 'pizza' },
    })
    fireEvent.click(within(plates).getByRole('button', { name: /^\+ Pepperoni Pizza/ }))
    await find(plates, 'chipotle chicken burrito with guac', /^Chipotle chicken burrito/)
    // 975 as usually ordered, and 230 for the guacamole; then no cheese.
    expect(within(plates).getByText(/^1,205 cal/)).toBeTruthy()
    fireEvent.click(within(plates).getByRole('button', { name: 'Less Cheese' }))
    fireEvent.click(within(plates).getByRole('button', { name: 'Less Cheese' }))
    expect(within(plates).getByText(/^1,095 cal/)).toBeTruthy()
    addChosen(plates)
    fireEvent.click(within(plates).getByRole('button', { name: 'Log this as my dinner' }))

    const meal = savedMeal()
    expect(meal.calories).toBe(1095 + 300)
    // The pizza's 20 g, and the burrito's 54 g.
    expect(meal.nutrients?.proteinGrams).toBe(74)
    expect(meal.nutrientsIncomplete).toBeUndefined()
    expectVitamins(meal)
    // The pizza's label has no vitamin C, so the total says "at least".
    expect(meal.moreMissing).toContain('vitaminCMilligrams')

    // Everything comes back to be changed.
    fireEvent.click(within(plates).getByRole('button', { name: 'Edit what I ate' }))
    fireEvent.click(within(plates).getByRole('button', { name: 'Less Pepperoni Pizza' }))
    fireEvent.click(within(plates).getByRole('button', { name: 'Less Pepperoni Pizza' }))
    fireEvent.click(within(plates).getByRole('button', { name: 'Save my dinner' }))
    expect(savedMeal()).toMatchObject({ calories: 1095, nutrients: { proteinGrams: 54 } })

    // And Today shows it.
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(
      screen
        .getByRole('progressbar', { name: 'Protein eaten today' })
        .getAttribute('aria-valuenow'),
    ).toBe('54')
    // Cholesterol has its own bar against the 300 mg daily limit, as on the plates.
    const cholesterol = screen.getByRole('progressbar', { name: 'Cholesterol eaten today' })
    expect(cholesterol.getAttribute('aria-valuemax')).toBe('300')
    expect(cholesterol.getAttribute('aria-valuenow')).toBe(
      String(Math.round(savedMeal()!.more!.cholesterolMilligrams!)),
    )
    expect(
      screen.getByText('Vitamins, minerals, and the rest', { selector: '.day-nutrients *' }),
    ).toBeTruthy()
  })

  it('a typed meal, after asking for the calories it needs', async () => {
    const plates = await openOwnPlate()
    fireEvent.change(within(plates).getByLabelText('What was it?'), {
      target: { value: 'Chicken burrito' },
    })
    const form = within(plates).getByLabelText('What was it?').closest('form')!
    fireEvent.submit(form)
    expect((await within(plates).findByRole('alert')).textContent).toMatch(/calories/)
    fireEvent.change(within(plates).getByLabelText('Calories'), { target: { value: '900' } })
    fireEvent.submit(form)
    await within(plates).findByText(/Blanks filled in/)
    fireEvent.submit(form)
    fireEvent.click(await within(plates).findByRole('button', { name: 'Log this as my dinner' }))
    expect(savedMeal().calories).toBe(900)
    for (const key of NUTRIENT_KEYS) expect(savedMeal().nutrients?.[key], key).toBeGreaterThan(0)
    expectVitamins(savedMeal())
  })
})

// Daniyal, 2026-12-13: a dinner typed in before that day's fix kept "Only calories were saved
// for this meal", with no way to add the rest.
describe('what was saved with only its calories can be filled in', () => {
  const typedDinner = {
    id: 'typed-dinner',
    date: '2026-10-19',
    mealName: 'Dinner',
    loggedAt: '2026-10-19T22:30:00.000Z',
    dishes: [{ name: 'Chicken burrito', stationName: 'Not from the menu', meat: null }],
    calories: 900,
    // Already rated, so saving must change this meal and not add a second dinner.
    status: 'rated',
  }

  async function openTypedDinner(button = 'Today') {
    localStorage.setItem('likes-v1', JSON.stringify({ meals: [typedDinner], ratings: [] }))
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    if (button !== 'Today') fireEvent.click(screen.getByRole('button', { name: button }))
    fireEvent.click(screen.getByRole('button', { name: 'Add the rest of this dinner’s nutrition' }))
    return screen.getByRole('region', { name: 'Fill in your dinner' })
  }

  const meals = () =>
    (JSON.parse(localStorage.getItem('likes-v1')!) as { meals: LoggedMeal[] }).meals

  it.each(['Today', 'This week'])('a dinner, from the dishes on the menu, on %s', async (tab) => {
    const fill = await openTypedDinner(tab)
    fireEvent.click(within(fill).getByRole('button', { name: 'Ikenberry' }))
    const search = await within(fill).findByLabelText('Find a dish at Ikenberry')
    // The old calories are replaced by the dishes, not added to them.
    expect(within(fill).queryByRole('region', { name: 'Your plate' })).toBeNull()
    fireEvent.change(search, { target: { value: 'chicken' } })
    const dish = within(fill).getByRole('button', { name: /^\+ Grilled Chicken Breast/ })
    fireEvent.click(dish)
    fireEvent.click(dish)
    fireEvent.click(within(fill).getByRole('button', { name: 'Save my dinner' }))

    expect(meals()).toHaveLength(1)
    expect(meals()[0]).toMatchObject({
      id: 'typed-dinner',
      status: 'rated',
      loggedAt: typedDinner.loggedAt,
      calories: 260,
      nutrients: { proteinGrams: 40, sodiumMilligrams: 400 },
    })
    expect(meals()[0].more?.calciumMilligrams).toBe(200)
    expect(screen.queryByText('Only calories were saved for this meal.')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Fill in your dinner' })).toBeNull()
  })

  it('a dinner, estimated from what was typed, and marked as an estimate', async () => {
    const fill = await openTypedDinner()
    fireEvent.click(within(fill).getByRole('button', { name: /just estimate it/ }))
    const form = within(fill).getByLabelText('What was it?').closest('form')!
    fireEvent.submit(form)
    await within(fill).findByText(/Blanks filled in from/)
    fireEvent.submit(form)
    expect(meals()).toHaveLength(1)
    expect(meals()[0].calories).toBe(900)
    for (const key of NUTRIENT_KEYS) expect(meals()[0].nutrients?.[key], key).toBeGreaterThan(0)
    expectVitamins(meals()[0])
    expect(screen.getByText(/· eaten · estimate/)).toBeTruthy()
  })

  it('a snack, keeping its place in the day', async () => {
    localStorage.setItem(
      'food-log-v1',
      JSON.stringify([
        {
          id: 'old-snack',
          date: '2026-10-19',
          name: 'Banana, raw',
          calories: 105,
          proteinGrams: null,
          carbGrams: null,
          fatGrams: null,
          loggedAt: '2026-10-19T20:00:00.000Z',
        },
      ]),
    )
    await openToday()
    fireEvent.click(
      screen.getByRole('button', { name: 'Add the rest of the nutrition for Banana, raw' }),
    )
    const fill = screen.getByRole('region', { name: 'Fill in Banana, raw' })
    const form = within(fill).getByLabelText('What was it?').closest('form')!
    fireEvent.submit(form)
    await within(fill).findByText(/Blanks filled in/)
    fireEvent.submit(form)
    expect(savedFoods()).toHaveLength(1)
    expect(savedFoods()[0]).toMatchObject({ id: 'old-snack', calories: 105 })
    expectEverything(savedFoods()[0])
  })
})
