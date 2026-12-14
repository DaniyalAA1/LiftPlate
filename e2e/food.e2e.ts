import { expect, test } from '@playwright/test'
import { openOnPhone, openTab } from './phone.ts'

const MONDAY_DINNER = '2026-12-14T17:00:00-06:00'

test('a food looked up on Today counts every nutrient, and survives a reload', async ({ page }) => {
  const phone = await openOnPhone(page, { at: MONDAY_DINNER })
  await openTab(page, 'Today')
  const addFood = page.getByRole('region', { name: 'Add a snack or food' })
  await addFood.getByLabel('Describe anything you ate').fill('steak burrito')
  await addFood.getByRole('button', { name: 'Look it up' }).click()
  await addFood.getByRole('button', { name: 'Use this' }).first().click()
  await addFood.getByRole('button', { name: 'Add food' }).first().click()
  await expect(page.getByText('Added Steak burrito (840 calories)')).toBeVisible()

  // A packaged food from the global label database.
  await addFood.getByLabel('Describe anything you ate').fill('chobani zero sugar')
  await addFood.getByRole('button', { name: 'Look it up' }).click()
  await addFood.getByRole('button', { name: 'Use this' }).nth(1).click()
  await addFood.getByRole('button', { name: 'Add food' }).first().click()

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
