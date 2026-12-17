import { expect, test } from '@playwright/test'
import { openOnPhone } from './phone.ts'

// Tuesday morning at ISR, before lunch: lunch and dinner are both still ahead.
const TUESDAY_MORNING = '2026-12-15T10:45:00-06:00'

test('lunch is planned with dinner, and the Whole day shows the same two plates', async ({
  page,
}) => {
  const phone = await openOnPhone(page, { at: TUESDAY_MORNING })
  const plates = page.getByRole('region', { name: 'Suggested plates' })
  const best = plates.locator('.plate-option').first()
  await expect(best.getByText(/^Planned with dinner:/)).toBeVisible()
  await expect(best.getByText(/^Your day with both:/)).toBeVisible()
  const lunchMain = (await best.locator('.plate-option-main').textContent())!.replace(
    'Built around ',
    '',
  )
  const dinnerMain = (await best.locator('.day-together p').first().textContent())!
    .replace('Planned with dinner: ', '')
    .replace(/ \(.*$/, '')
  await phone.expectHealthy()

  await page.getByRole('button', { name: 'Dinner' }).click()
  const dinnerBest = plates.locator('.plate-option').first()
  await expect(dinnerBest.locator('.plate-option-main')).toHaveText(`Built around ${dinnerMain}`)
  await expect(
    dinnerBest.getByText(`Planned with lunch: ${lunchMain}`, { exact: false }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Whole day' }).click()
  const day = page.getByRole('region', { name: 'Your whole day' })
  await expect(day.getByText(lunchMain).first()).toBeVisible()
  await expect(day.getByText(dinnerMain).first()).toBeVisible()
  await phone.expectHealthy()
})
