import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { openOnPhone } from './phone.ts'

// Tuesday dinner at ISR. The saved menu is from before vitamins were estimated, so each dish
// here lists cholesterol and calcium, with vitamin C estimated, the way a gathered menu does.
const TUESDAY_DINNER = '2026-12-15T17:30:00-06:00'

function menuWithMore(): string {
  const menu = JSON.parse(readFileSync('e2e/menus/isr-2026-12-15.json', 'utf8'))
  for (const meal of menu.meals)
    for (const station of meal.stations)
      for (const item of station.items)
        if (item.nutrition) {
          item.nutrition.more = {
            cholesterolMilligrams: 40,
            calciumMilligrams: 60,
            vitaminCMilligrams: 5,
          }
          item.nutrition.moreEstimated = ['vitaminCMilligrams']
        }
  return JSON.stringify(menu)
}

test('a plate shows its cholesterol and every nutrient with the day after it', async ({ page }) => {
  const phone = await openOnPhone(page, { at: TUESDAY_DINNER })
  const body = menuWithMore()
  await page.route(/menus\/isr\/2026-12-15\.json/, (route) =>
    route.fulfill({ contentType: 'application/json', body }),
  )
  await page.reload()

  const plates = page.getByRole('region', { name: 'Suggested plates' })
  const first = plates.locator('.plate-option').first()
  // The bar; the list below has a Cholesterol row too, folded away.
  await expect(first.getByText('Cholesterol', { exact: true }).first()).toBeVisible()
  // Measured against what lunch, planned with it, leaves of the day's 300 mg; the day box
  // gives the whole day.
  await expect(
    first.locator('.day-together').getByText(/cholesterol \d+ mg of 300 mg/),
  ).toBeVisible()

  await first.getByText('Every nutrient, and your day after this dinner').click()
  await expect(first.getByText('Calcium', { exact: true })).toBeVisible()
  await expect(first.getByText(/≈ estimated from similar USDA foods/)).toBeVisible()
  await phone.expectHealthy()

  await page.getByRole('button', { name: 'Whole day' }).click()
  const day = page.getByRole('region', { name: 'Your whole day' })
  await expect(day.getByText('under 300 mg')).toBeVisible()
  await day.getByText('Every vitamin and mineral for the day').click()
  await expect(day.getByText('Calcium', { exact: true })).toBeVisible()
  await phone.expectHealthy()
})
