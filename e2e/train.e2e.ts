import { expect, test } from '@playwright/test'
import { openOnPhone, openTab } from './phone.ts'

test('a workout starts from Today’s workout and fits the phone', async ({ page }) => {
  const phone = await openOnPhone(page, { at: '2026-12-14T17:00:00-06:00' })
  await openTab(page, 'Train')
  await page.getByRole('button', { name: 'Use Full Body ×2' }).click()
  await page.getByRole('button', { name: /^Start Full Body A/ }).click()
  await expect(page.locator('.workout-header')).toBeVisible()
  await phone.expectHealthy()
})
