// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { calculateTargets } from '../profile/targets.ts'
import { NO_NUTRIENTS } from '../tracker/nutrients.ts'
import { testProfile } from '../tracker/testFixtures.ts'
import { PlateNutrients } from './PlateNutrients.tsx'

afterEach(cleanup)

it('adds a plate to the day for every nutrient, marking estimates and what is missing', () => {
  render(
    <PlateNutrients
      dayBefore={{
        eaten: { ...NO_NUTRIENTS, proteinGrams: 90 },
        // Lunch had eggs.
        eatenMore: { more: { cholesterolMilligrams: 250, vitaminCMilligrams: 30 } },
        targets: calculateTargets(testProfile),
      }}
      plate={{ ...NO_NUTRIENTS, proteinGrams: 60 }}
      plateMore={{
        more: { cholesterolMilligrams: 80, vitaminCMilligrams: 45 },
        moreEstimated: ['vitaminCMilligrams'],
      }}
      mealWord="dinner"
    />,
  )
  const list = screen.getByRole('list')
  const row = (label: string) => within(list).getByText(label).closest('li')!

  expect(row('Protein').textContent).toContain('+60 g')
  expect(row('Protein').textContent).toContain('day 150 g of')

  // 250 at lunch and 80 now pass the 300 mg limit, so it is marked.
  expect(row('Cholesterol').textContent).toContain('day 330 mg of 300 mg limit (110%)')
  expect(row('Cholesterol').textContent).toContain('30 mg over')
  expect(row('Cholesterol').className).toBe('nutrient-over')

  expect(row('Vitamin C').textContent).toContain('+≈ 45 mg')
  expect(row('Vitamin C').textContent).toContain('day 75 mg of 90 mg (83%)15 mg to go')
  expect(screen.getByText(/≈ estimated from similar USDA foods/)).toBeTruthy()
  // Only two of the extra nutrients are known, so the rest are summed up in words.
  expect(
    screen.getByText("Most vitamins and minerals aren't listed for these dishes."),
  ).toBeTruthy()
  // Caffeine at 0 is left out.
  expect(within(list).queryByText('Caffeine')).toBeNull()
})
