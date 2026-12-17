// Opens the app as a student on a phone: a saved profile, a chosen day and time, and real
// ISR menus saved from the university's site (December 14 to 18, 2026) in place of the
// live ones. The AI estimate and the food database get fixed answers.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, type Page } from '@playwright/test'
import { testProfile } from '../src/tracker/testFixtures.ts'

const MENU_STORE = /public\.blob\.vercel-storage\.com\/menus\/(\w+)\/([\d-]+)\.json/

function savedMenu(name: string): string | null {
  try {
    return readFileSync(fileURLToPath(new URL(`menus/${name}.json`, import.meta.url)), 'utf8')
  } catch {
    return null
  }
}

export const BURRITO_ESTIMATE = {
  name: 'Steak burrito',
  amount: '1 burrito',
  calories: 840,
  proteinGrams: 42,
  carbGrams: 90,
  fatGrams: 33,
  fiberGrams: 10,
  sugarGrams: 5,
  saturatedFatGrams: 12,
  sodiumMilligrams: 1700,
  source: 'estimate',
  confidence: 'medium',
  note: 'Assumed a 12-inch tortilla with rice and beans.',
}

const YOGURT_HIT = {
  code: '0818290017000',
  product_name: 'Zero Sugar Vanilla Yogurt',
  brands: ['en:chobani'],
  serving_size: '1 cup (150 g)',
  serving_quantity: 150,
  nutriments: {
    'energy-kcal_serving': 60,
    proteins_serving: 12,
    carbohydrates_serving: 5,
    fat_serving: 0,
    fiber_serving: 0,
    sugars_serving: 0,
    'saturated-fat_serving': 0,
    sodium_serving: 0.06,
  },
}

export type PhoneOptions = {
  /** The moment the app opens, such as "2026-12-14T17:00:00-06:00". */
  at: string
  /** More saved data, by its storage name. */
  saved?: Record<string, unknown>
  profile?: Partial<typeof testProfile>
}

export async function openOnPhone(page: Page, options: PhoneOptions) {
  const problems: string[] = []
  page.on('pageerror', (error) => problems.push(error.message))
  await page.clock.install({ time: new Date(options.at) })
  await page.route(MENU_STORE, async (route) => {
    const [, hall, date] = MENU_STORE.exec(route.request().url())!
    const menu = savedMenu(`${hall}-${date}`)
    if (menu === null) await route.fulfill({ status: 404, body: '' })
    else await route.fulfill({ contentType: 'application/json', body: menu })
  })
  await page.route('**/api/estimate-food', (route) =>
    route.fulfill({ json: { estimate: BURRITO_ESTIMATE } }),
  )
  // As if the USDA key were not set up, so the other sources must be enough.
  await page.route('**/api/brand-foods', (route) =>
    route.fulfill({ status: 503, json: { error: 'not set up' } }),
  )
  await page.route('https://*.openfoodfacts.org/**', (route) =>
    route.fulfill({ json: { hits: [YOGURT_HIT] } }),
  )
  const saved: Record<string, string> = {
    'account-guest-v1': 'yes',
    'usual-hall-v1': 'isr',
    'profile-v1': JSON.stringify({ ...testProfile, ...options.profile }),
  }
  for (const [name, value] of Object.entries(options.saved ?? {}))
    saved[name] = JSON.stringify(value)
  await page.addInitScript((entries) => {
    // Only the first load, so a reload shows what the app itself saved.
    if (localStorage.getItem('phone-test-started')) return
    localStorage.setItem('phone-test-started', 'yes')
    for (const [name, value] of Object.entries(entries)) localStorage.setItem(name, value)
  }, saved)
  await page.goto('/')
  return {
    /** The app ran without errors, and nothing is wider than the screen. */
    async expectHealthy() {
      expect(problems).toEqual([])
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, 'sideways scrolling').toBeLessThanOrEqual(0)
    },
  }
}

/** Opens a tab from the bar at the bottom. */
export async function openTab(page: Page, name: 'Menu' | 'Today' | 'Train' | 'Trends' | 'Profile') {
  await page.locator('.tab-bar').getByRole('button', { name }).click()
}
