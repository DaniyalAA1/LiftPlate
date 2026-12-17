import { expect, test } from '@playwright/test'
import { openOnPhone, openTab } from './phone.ts'

// Tuesday lunch at ISR, when Vegan Ground Beef was on a suggested plate.
const TUESDAY_LUNCH = '2026-12-15T11:30:00-06:00'
const DISH = 'Vegan Ground Beef'

test('a dish tapped "Not for me" leaves every plan and stays gone', async ({ page }) => {
  const phone = await openOnPhone(page, { at: TUESDAY_LUNCH })
  const plates = page.getByRole('region', { name: 'Suggested plates' })
  const notForMe = plates.getByRole('button', { name: `Not for me: never suggest ${DISH}` })
  await expect(notForMe.first()).toBeVisible()

  await notForMe.first().click()
  await expect(plates.getByText(`${DISH} won't be suggested again.`)).toBeVisible()
  await expect(plates.locator('.plate-dish', { hasText: DISH })).toHaveCount(0)
  await phone.expectHealthy()

  await page.getByRole('button', { name: 'Week plan' }).click()
  await expect(page.getByText('Counts the 3 days with every meal planned.')).toBeVisible({
    timeout: 20_000,
  })
  await expect(page.locator('.plate-dish', { hasText: DISH })).toHaveCount(0)

  await page.reload()
  await openTab(page, 'Profile')
  const list = page.getByRole('region', { name: 'Never suggest' })
  await expect(list.getByText(DISH)).toBeVisible()
  // Profile slides in from the side; check the width once it has landed.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    )
    .toBeLessThanOrEqual(0)
  await phone.expectHealthy()
})
