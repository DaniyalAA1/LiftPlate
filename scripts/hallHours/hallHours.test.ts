import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseHallHours } from './hallHours.ts'

// The real hours page as saved on Saturday, 2026-12-05.
const page = readFileSync(
  new URL('./fixtures/diningmenus-2026-12-05.html', import.meta.url),
  'utf8',
)

describe('parseHallHours', () => {
  it("reads ISR's weekend hours, earliest meal first", () => {
    expect(parseHallHours(page, '3', '2026-12-05')).toEqual([
      { meal: 'Continental Breakfast', start: '09:00', end: '10:00' },
      { meal: 'Lunch', start: '10:00', end: '14:00' },
      { meal: 'Dinner', start: '16:30', end: '20:00' },
    ])
  })

  it("reads ISR's weekday hours", () => {
    expect(parseHallHours(page, '3', '2026-12-07')).toEqual([
      { meal: 'Breakfast', start: '07:00', end: '10:00' },
      { meal: 'Lunch', start: '10:30', end: '14:00' },
      { meal: 'Dinner', start: '16:30', end: '20:00' },
    ])
  })

  it('gives nothing for a date or hall the page does not list', () => {
    expect(parseHallHours(page, '3', '2026-12-25')).toEqual([])
    expect(parseHallHours(page, '999', '2026-12-05')).toEqual([])
    expect(parseHallHours('<html></html>', '3', '2026-12-05')).toEqual([])
  })
})
