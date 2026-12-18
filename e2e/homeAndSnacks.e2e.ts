import { expect, test } from '@playwright/test'
import { openOnPhone, openTab } from './phone.ts'

const anytimeTreats = { sweetTreats: { mode: 'anytime', days: [], perWeek: 2, size: 'medium' } }

test('Home & out: plans dinner at home, logs it, and finds restaurant picks', async ({ page }) => {
  const phone = await openOnPhone(page, {
    at: '2026-12-20T18:00:00-06:00',
    profile: anytimeTreats as never,
  })
  await page.getByRole('button', { name: 'Home & out' }).click()
  const home = page.getByRole('region', { name: 'Eating at home' })
  await expect(home.getByRole('button', { name: 'Dinner' })).toHaveAttribute('aria-pressed', 'true')
  await home.getByRole('button', { name: /Add a sweet treat/ }).click()
  await expect(home.getByText(/^Treat: /)).toBeVisible()
  await phone.expectHealthy()
  await page.screenshot({ path: 'test-results/home.png', fullPage: true })
  await home.getByRole('article').first().getByRole('button', { name: 'I ate this' }).click()
  await expect(home.getByRole('status')).toContainText('counts on Today')

  const out = page.getByRole('region', { name: 'Eating out' })
  await out.getByLabel('Which restaurant?').fill('chipotle')
  await out.getByRole('button', { name: 'Best picks' }).click()
  // Chipotle has its own builder and is not in the chain list.
  await expect(out.getByText(/No chain called/)).toBeVisible()
  await out.getByLabel('Which restaurant?').fill('subway')
  await out.getByRole('button', { name: 'Best picks' }).click()
  await expect(out.getByRole('list', { name: /Best picks at Subway/ })).toBeVisible()
  await phone.expectHealthy()
  await page.screenshot({ path: 'test-results/eating-out.png', fullPage: true })

  await openTab(page, 'Today')
  await expect(
    page
      .getByText(/\(home\)/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible()
})

test('My snacks and a treat added to a dining hall meal', async ({ page }) => {
  const phone = await openOnPhone(page, {
    at: '2026-12-16T11:30:00-06:00',
    profile: anytimeTreats as never,
    saved: {
      'saved-foods-v1': [
        {
          id: 'saved-1',
          name: 'Protein shake',
          calories: 170,
          proteinGrams: 26,
          carbGrams: 8,
          fatGrams: 4.5,
          savedAt: '2026-12-01T12:00:00Z',
        },
      ],
    },
  })
  const plates = page.getByRole('region', { name: 'Suggested plates' })
  await plates.getByRole('button', { name: /Add a sweet treat/ }).click()
  await expect(plates.getByText(/Treat added/)).toBeVisible()
  await phone.expectHealthy()
  await page.screenshot({ path: 'test-results/treat-added.png', fullPage: true })

  await openTab(page, 'Today')
  const add = page.getByRole('region', { name: 'Add a snack or food' })
  await add
    .getByRole('list', { name: 'My snacks' })
    .getByRole('button', { name: /Protein shake/ })
    .click()
  await expect(add.getByRole('status')).toContainText('Added Protein shake')
  await phone.expectHealthy()
  await page.screenshot({ path: 'test-results/my-snacks.png', fullPage: true })
})

test('Trends shows the numbers for the days logged', async ({ page }) => {
  const day = (date: string) => ({
    id: date,
    date,
    name: 'Food',
    calories: 2300,
    proteinGrams: 150,
    carbGrams: 250,
    fatGrams: 70,
    fiberGrams: 30,
    sugarGrams: 20,
    saturatedFatGrams: 14,
    sodiumMilligrams: 1900,
    loggedAt: `${date}T20:00:00Z`,
  })
  const phone = await openOnPhone(page, {
    at: '2026-12-17T08:00:00-06:00',
    saved: { 'food-log-v1': ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'].map(day) },
  })
  await openTab(page, 'Trends')
  const numbers = page.getByRole('region', { name: 'Your numbers' })
  await expect(numbers).toContainText('Logging streak: 4 days')
  await expect(numbers.getByRole('table')).toContainText('Protein')
  await phone.expectHealthy()
  await page.screenshot({ path: 'test-results/trend-numbers.png', fullPage: true })
})
