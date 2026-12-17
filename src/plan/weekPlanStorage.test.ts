import { expect, it } from 'vitest'
import { readWeekPlan } from './weekPlanStorage.ts'

const today = '2026-12-14'

it('keeps choices from today on and drops days that have passed', () => {
  const saved = {
    choices: {
      '2026-12-13 Dinner': { skip: true },
      '2026-12-14 Lunch': { main: 'Baked Cod', hallId: 'ike' },
    },
    planned: { '2026-12-14 Dinner': { hallId: 'isr', main: 'Roast Turkey' } },
  }
  expect(readWeekPlan(saved, today)).toEqual({
    choices: { '2026-12-14 Lunch': { main: 'Baked Cod', hallId: 'ike' } },
    planned: { '2026-12-14 Dinner': { hallId: 'isr', main: 'Roast Turkey' } },
  })
})

it('drops damaged entries instead of failing', () => {
  const damaged = {
    choices: {
      lunch: { skip: true },
      '2026-12-14 Lunch': { hallId: 'moon', main: 7, skip: 'yes' },
      '2026-12-14 Dinner': null,
    },
    planned: 'nothing',
  }
  expect(readWeekPlan(damaged, today)).toEqual({ choices: {}, planned: {} })
  expect(readWeekPlan(null, today)).toEqual({ choices: {}, planned: {} })
})
