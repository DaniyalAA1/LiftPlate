import { describe, expect, it } from 'vitest'
import {
  fingerprint,
  hasAnyData,
  mergeDeviceIntoAccount,
  NO_ACCOUNT_DATA,
  readAccountData,
  type AccountData,
} from './accountData.ts'

const food = (id: string) => ({
  id,
  date: '2026-10-30',
  name: 'Bagel',
  calories: 300,
  proteinGrams: null,
  carbGrams: null,
  fatGrams: null,
  loggedAt: '2026-10-30T15:00:00.000Z',
})
const rating = (dishName: string) => ({ dishName, rating: 8, date: '2026-10-30' })

describe('account data', () => {
  it('counts an empty record as no data, and any saved item as data', () => {
    expect(hasAnyData(NO_ACCOUNT_DATA)).toBe(false)
    expect(hasAnyData({ ...NO_ACCOUNT_DATA, usualHallId: 'isr' })).toBe(true)
  })

  it('adds a device to an account without losing or doubling history', () => {
    const account: AccountData = {
      ...NO_ACCOUNT_DATA,
      usualHallId: 'ike',
      likes: { meals: [], ratings: [rating('Beef')], blocked: ['Vegan Ham'] },
      foodLog: [food('a')],
    }
    const device: AccountData = {
      ...NO_ACCOUNT_DATA,
      usualHallId: 'isr',
      likes: {
        meals: [],
        ratings: [rating('Beef'), rating('Quinoa')],
        blocked: ['vegan ham', 'Vegan Ground Beef'],
      },
      foodLog: [food('a'), food('b')],
    }
    const merged = mergeDeviceIntoAccount(device, account)
    expect(merged.usualHallId).toBe('isr')
    expect(merged.likes.ratings.map((item) => item.dishName)).toEqual(['Beef', 'Quinoa'])
    expect(merged.likes.blocked).toEqual(['Vegan Ham', 'Vegan Ground Beef'])
    expect(merged.foodLog.map((item) => item.id)).toEqual(['a', 'b'])
  })

  it('keeps the account hall when the device has none', () => {
    const account = { ...NO_ACCOUNT_DATA, usualHallId: 'ike' }
    expect(mergeDeviceIntoAccount(NO_ACCOUNT_DATA, account).usualHallId).toBe('ike')
  })

  it('drops damaged parts of a stored record', () => {
    const data = readAccountData({
      profile: { age: 'old' },
      usualHallId: 'moon',
      likes: { ratings: [rating('Beef'), { rating: 99 }] },
      foodLog: 'nonsense',
    })
    expect(data.profile).toBeNull()
    expect(data.usualHallId).toBeNull()
    expect(data.likes.ratings).toHaveLength(1)
    expect(data.foodLog).toEqual([])
  })

  it('treats the same data as equal whatever order the server returns keys in', () => {
    const stored = { ...NO_ACCOUNT_DATA, foodLog: [food('a')] }
    const reordered = JSON.parse(
      JSON.stringify(stored, (_key, value: unknown) =>
        value !== null && typeof value === 'object' && !Array.isArray(value)
          ? Object.fromEntries(Object.entries(value).reverse())
          : value,
      ),
    ) as AccountData
    expect(fingerprint(reordered)).toBe(fingerprint(stored))
  })
})
