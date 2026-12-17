import { expect, test, type Page } from '@playwright/test'
import { openOnPhone, openTab } from './phone.ts'

const MONDAY_MORNING = '2026-12-14T09:00:00-06:00'

async function openWeekPlan(page: Page) {
  await page.getByRole('button', { name: 'Week plan' }).click()
  await expect(page.getByText('If you follow this plan')).toBeVisible({ timeout: 20_000 })
}

const dayCard = (page: Page, name: string) =>
  page.locator('.week-plan-day').filter({ hasText: name })

test('plans the posted days, and says what is missing', async ({ page }) => {
  const phone = await openOnPhone(page, { at: MONDAY_MORNING })
  await openWeekPlan(page)
  await expect(page.getByText('2 days have no menu yet')).toBeVisible()
  const friday = dayCard(page, 'Friday, Dec 18')
  await expect(friday).toContainText('no dinner')
  await friday.locator('summary').first().click()
  await expect(friday.getByText("ISR isn't serving dinner this day.")).toBeVisible()
  await phone.expectHealthy()
})

test('the week at a glance: a calendar of meals and every goal added up', async ({ page }) => {
  const phone = await openOnPhone(page, { at: MONDAY_MORNING })
  await openWeekPlan(page)
  await expect(page.getByText('Counts the 4 days with every meal planned.')).toBeVisible()
  await expect(page.getByText(/\d+ of \d+ goals hit for the week\./)).toBeVisible()

  // Tapping a day in the calendar opens that day's plates.
  const calendar = page.getByRole('list', { name: /Your week's meals/ })
  await expect(calendar.getByRole('button')).toHaveCount(7)
  const thursday = dayCard(page, 'Thursday, Dec 17')
  await expect(thursday).not.toHaveAttribute('open')
  await calendar.getByRole('button', { name: /^Thu 17/ }).click()
  await expect(thursday).toHaveAttribute('open')

  // Tapping a goal shows each day's amount.
  const goals = page.getByRole('list', { name: "Your week's goals" })
  const protein = goals.locator('.score-row').filter({ hasText: 'Protein' })
  await expect(protein.getByRole('img', { name: /Hit on \d of 4 days/ })).toBeVisible()
  await protein.locator('summary').click()
  await expect(protein.locator('.score-days li')).toHaveCount(4)
  await phone.expectHealthy()
})

test('a day the meals cannot complete suggests a snack, and others do not', async ({ page }) => {
  // A 118 kg student's protein goal is more than Tuesday's and Wednesday's menus allow.
  const phone = await openOnPhone(page, { at: MONDAY_MORNING, profile: { weightKg: 118 } })
  await openWeekPlan(page)
  const snackOn = (name: string) => dayCard(page, name).locator('.snack-suggestion')
  await expect(snackOn('Tuesday, Dec 15')).toHaveText(
    /^Meals alone leave protein \d+ g short\. .+ closes it\.$/,
  )
  // Snacks are extra (Daniyal, 2026-12-17): a day the meals complete gets none.
  await expect(snackOn('Thursday, Dec 17')).toHaveCount(0)
  await expect(page.getByText(/Meals alone can't reach your goals on Tuesday/)).toBeVisible()
  await phone.expectHealthy()
})

test('a swapped plate is saved, and the Menu points it out', async ({ page }) => {
  const phone = await openOnPhone(page, { at: MONDAY_MORNING })
  await openWeekPlan(page)
  const lunch = dayCard(page, 'Today').getByRole('region', { name: 'Lunch' })
  await lunch.getByRole('button', { name: 'Change lunch' }).click()
  const second = lunch.getByRole('group', { name: 'Main dish' }).getByRole('button').nth(1)
  const main = (await second.locator('span').first().textContent())!
  await second.click()
  await expect(second).toHaveAttribute('aria-pressed', 'true')
  await expect(lunch.locator('.plate-dish').first()).toContainText(main)
  await phone.expectHealthy()

  await page.reload()
  await openWeekPlan(page)
  await expect(
    dayCard(page, 'Today').getByRole('region', { name: 'Lunch' }).locator('.plate-dish').first(),
  ).toContainText(main)

  await page.getByRole('button', { name: "Today's menu" }).click()
  await page.getByRole('button', { name: 'Lunch', exact: true }).click()
  const planned = page.locator('.plate-option').filter({ hasText: 'In your week plan' })
  await expect(planned).toHaveCount(1)
  await expect(planned).toContainText(`Built around ${main}`)
})

test('a meal can be skipped and brought back, and a logged meal shows as eaten', async ({
  page,
}) => {
  await openOnPhone(page, { at: MONDAY_MORNING })
  await page.getByRole('button', { name: 'Lunch', exact: true }).click()
  await page.getByRole('button', { name: "I'm eating this" }).first().click()
  await openTab(page, 'Today')
  await openTab(page, 'Menu')
  await openWeekPlan(page)
  const today = dayCard(page, 'Today')
  await expect(today.getByRole('region', { name: 'Lunch' })).toContainText('Eaten')
  const dinner = today.getByRole('region', { name: 'Dinner' })
  await dinner.getByRole('button', { name: 'Change dinner' }).click()
  await dinner.getByRole('button', { name: 'Not eating here' }).click()
  await expect(dinner).toContainText('Not eating at a dining hall')
  await dinner.getByRole('button', { name: 'Back to the suggestion' }).click()
  await expect(dinner.locator('.plate-dish').first()).toBeVisible()
})

test('says so when no menus are posted', async ({ page }) => {
  const phone = await openOnPhone(page, { at: '2026-12-26T09:00:00-06:00' })
  await page.getByRole('button', { name: 'Week plan' }).click()
  await expect(page.getByText('No menus are posted for this week yet')).toBeVisible()
  await phone.expectHealthy()
})
