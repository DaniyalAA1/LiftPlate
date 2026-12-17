import { expect, test } from '@playwright/test'
import { openOnPhone, openTab } from './phone.ts'

const MONDAY_DINNER = '2026-12-14T17:00:00-06:00'

test('a food looked up on Today counts every nutrient, and survives a reload', async ({ page }) => {
  const phone = await openOnPhone(page, { at: MONDAY_DINNER })
  await openTab(page, 'Today')
  const addFood = page.getByRole('region', { name: 'Add a snack or food' })
  const search = addFood.getByLabel('What did you eat?')
  const chosen = addFood.getByRole('region', { name: 'Chosen food' })
  await search.fill('steak burrito from the food truck')
  await addFood.getByRole('button', { name: /Look it up|Search every brand/ }).click()
  await addFood.getByRole('list', { name: 'Estimate' }).getByRole('button').click()
  await chosen.getByRole('button', { name: 'Add food' }).click()
  await expect(page.getByText('Added Steak burrito (840 calories)')).toBeVisible()

  // A packaged food from the global label database.
  await search.fill('chobani zero sugar')
  await addFood.getByRole('button', { name: /Look it up|Search every brand/ }).click()
  await addFood.getByRole('list', { name: 'Package labels' }).getByRole('button').first().click()
  await chosen.getByRole('button', { name: 'Add food' }).click()

  const protein = page.getByRole('progressbar', { name: 'Protein eaten today' })
  await expect(protein).toHaveAttribute('aria-valuenow', '54')
  await expect(page.getByRole('progressbar', { name: 'Calories eaten today' })).toHaveAttribute(
    'aria-valuenow',
    '900',
  )
  await page.reload()
  await openTab(page, 'Today')
  await expect(protein).toHaveAttribute('aria-valuenow', '54')
  await phone.expectHealthy()
})

test("a student's own plate from the menu fills in the day's numbers", async ({ page }) => {
  const phone = await openOnPhone(page, { at: MONDAY_DINNER })
  await page.getByText('Ate something else? Log your own plate').click()
  await page.getByPlaceholder('For example: pizza, chicken, salad').fill('chicken')
  await page.getByRole('list', { name: 'Matching dishes' }).getByRole('button').first().click()
  await page.getByRole('button', { name: 'Log this as my dinner' }).click()
  await openTab(page, 'Today')
  const protein = page.getByRole('progressbar', { name: 'Protein eaten today' })
  expect(Number(await protein.getAttribute('aria-valuenow'))).toBeGreaterThan(5)
  await phone.expectHealthy()
})

test('a Chipotle burrito logs as dinner with all of its nutrition', async ({ page }) => {
  const phone = await openOnPhone(page, { at: MONDAY_DINNER })
  await page.getByText('Ate something else? Log your own plate').click()
  const outside = page.getByRole('region', { name: 'Not from ISR' })
  await outside.getByLabel('What did you eat?').fill('chipotle chicken burrito with guac')
  await phone.expectHealthy()
  await outside.getByRole('button', { name: /^Chipotle chicken burrito/ }).click()
  await outside.getByText('Add guac, sour cream, or something else').click()
  await outside.getByRole('button', { name: 'More Sour cream' }).click()
  await expect(outside.getByText(/^1,315 cal · 62 g protein/)).toBeVisible()
  await phone.expectHealthy()
  await outside
    .getByRole('region', { name: 'Chosen food' })
    .getByRole('button', { name: 'Add to my dinner' })
    .click()
  await page.getByRole('button', { name: 'Log this as my dinner' }).click()

  await openTab(page, 'Today')
  await expect(page.getByRole('progressbar', { name: 'Sodium eaten today' })).toHaveAttribute(
    'aria-valuenow',
    '2610',
  )
  const day = page.locator('.day-nutrients')
  await day.getByText('Vitamins, minerals, and the rest').click()
  await expect(day.getByRole('listitem').filter({ hasText: /^Vitamin C ≈ / })).toBeVisible()
  await phone.expectHealthy()
})

test('the Menu fits the narrowest iPhone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  const phone = await openOnPhone(page, { at: MONDAY_DINNER })
  await expect(page.getByRole('button', { name: 'Whole day' })).toBeInViewport({ ratio: 1 })
  await phone.expectHealthy()
})

test('a suggested plate logs with one tap, and every tab fits the screen', async ({ page }) => {
  const phone = await openOnPhone(page, { at: MONDAY_DINNER })
  await page.getByRole('button', { name: "I'm eating this" }).first().click()
  for (const tab of ['Menu', 'Today', 'Train', 'Profile'] as const) {
    await openTab(page, tab)
    // Screens slide in from the side, so wait until they are still.
    await page.clock.runFor(1000)
    await page.waitForTimeout(500)
    await phone.expectHealthy()
  }
  await openTab(page, 'Today')
  await expect(page.getByText('· eaten')).toBeVisible()
})

test("yesterday's food copies in one tap, and Undo takes all of it back", async ({ page }) => {
  const snack = (name: string, calories: number) => ({
    id: `2026-12-13-${name}`,
    date: '2026-12-13',
    name,
    calories,
    proteinGrams: 10,
    carbGrams: 20,
    fatGrams: 5,
    loggedAt: '2026-12-13T20:00:00Z',
  })
  const phone = await openOnPhone(page, {
    at: MONDAY_DINNER,
    saved: { 'food-log-v1': [snack('Yogurt', 150), snack('Protein bar', 200)] },
  })
  await openTab(page, 'Today')
  const eaten = page.getByRole('progressbar', { name: 'Calories eaten today' })
  await page.getByRole('button', { name: 'Copy yesterday’s food (2 items, 350 cal)' }).click()
  await expect(eaten).toHaveAttribute('aria-valuenow', '350')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(eaten).toHaveAttribute('aria-valuenow', '0')
  await phone.expectHealthy()
})

test('a goal weight shows how long it takes, and bad numbers are explained', async ({ page }) => {
  const phone = await openOnPhone(page, { at: MONDAY_DINNER })
  await openTab(page, 'Profile')
  await page.getByLabel('Goal weight', { exact: true }).fill('60')
  await page.getByRole('button', { name: /^Save/ }).click()
  await expect(page.getByText('is below the healthy range')).toBeVisible()
  await page.getByLabel('Goal weight', { exact: true }).fill('170')
  await page.getByRole('button', { name: /^Save/ }).click()
  await expect(page.getByText('to go to 170 lb')).toBeVisible()
  await phone.expectHealthy()
})

test('a dinner saved with only calories gets its dishes and nutrition', async ({ page }) => {
  const phone = await openOnPhone(page, {
    at: MONDAY_DINNER,
    saved: {
      'likes-v1': {
        meals: [
          {
            id: 'typed',
            date: '2026-12-14',
            mealName: 'Dinner',
            loggedAt: '2026-12-14T22:50:00.000Z',
            dishes: [{ name: 'Chicken and rice', stationName: 'Not from the menu', meat: null }],
            calories: 700,
            status: 'waiting',
          },
        ],
        ratings: [],
      },
    },
  })
  await openTab(page, 'Today')
  await page.getByRole('button', { name: 'Add the rest of this dinner’s nutrition' }).click()
  const fill = page.getByRole('region', { name: 'Fill in your dinner' })
  await phone.expectHealthy()
  await fill.getByRole('button', { name: 'ISR' }).click()
  await fill.getByLabel('Find a dish at ISR').fill('chicken')
  await fill.getByRole('list', { name: 'Matching dishes' }).getByRole('button').first().click()
  await phone.expectHealthy()
  await fill.getByRole('button', { name: 'Save my dinner' }).click()
  await expect(page.getByText('Only calories were saved for this meal.')).toBeHidden()
  const protein = page.getByRole('progressbar', { name: 'Protein eaten today' })
  expect(Number(await protein.getAttribute('aria-valuenow'))).toBeGreaterThan(5)
  await phone.expectHealthy()
})
