import { expect, test } from '@playwright/test'
import { openOnPhone, openTab } from './phone.ts'

/** Three weeks of morning weigh-ins up to December 16, losing about a pound a week. */
function threeWeeksLosing() {
  return Array.from({ length: 21 }, (_, index) => {
    const date = new Date(Date.UTC(2026, 10, 26 + index)).toISOString().slice(0, 10)
    // A pound up or down most days from water and salt.
    const wobble = [0.3, -0.2, 0.4, -0.4, 0.1, 0, -0.3][index % 7]
    return { date, kg: 84 - (0.45 / 7) * index + wobble }
  })
}

test('logs a weight in pounds and shows the trend and the verdict on the Trends tab', async ({
  page,
}) => {
  const phone = await openOnPhone(page, {
    at: '2026-12-17T08:00:00-06:00',
    profile: { bodyGoal: 'recomp' },
    saved: { 'weight-log-v1': threeWeeksLosing() },
  })
  await openTab(page, 'Trends')
  await page.getByLabel('Weight (lb)').fill('181.4')
  await expect(page.getByLabel('Time', { exact: true })).toHaveValue('08:00')
  await page.getByLabel('Before eating or drinking, after the bathroom').check()
  await page.getByRole('button', { name: 'Save weight' }).click()
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Saved 181.4 lb for today, 8:00 am, empty stomach.' }),
  ).toBeVisible()

  const verdict = page.getByRole('region', { name: 'Is your eating on track?' })
  await expect(verdict).toContainText('You may be eating too little.')
  await expect(page.getByRole('img', { name: /Your weight from/ })).toBeVisible()

  await page.getByRole('button', { name: '3 months' }).click()
  await page.getByRole('button', { name: /Show as a list, to fix or remove/ }).click()
  await expect(page.getByRole('row')).toHaveCount(23)
  await phone.expectHealthy()
  await page.getByRole('button', { name: 'Show as a graph' }).click()
  await page.screenshot({ path: 'test-results/trends.png', fullPage: true })
})
