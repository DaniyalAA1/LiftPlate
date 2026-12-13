import { describe, expect, it } from 'vitest'
import { addDays, dateOfMenuFile, menuFilePath } from './menuFiles.ts'

describe('menu files', () => {
  it('names one file per hall per day', () => {
    expect(menuFilePath('isr', '2026-11-03')).toBe('menus/isr/2026-11-03.json')
    expect(dateOfMenuFile('menus/isr/2026-11-03.json')).toBe('2026-11-03')
    expect(dateOfMenuFile('isr.json')).toBeNull()
  })

  it('counts days across months, years, and the end of daylight time', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01')
    expect(addDays('2026-11-01', 1)).toBe('2026-11-02')
    expect(addDays('2026-12-29', 6)).toBe('2027-01-04')
    expect(addDays('2026-11-02', -7)).toBe('2026-10-26')
  })
})
