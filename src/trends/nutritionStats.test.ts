import { describe, expect, it } from 'vitest'
import type { FoodEntry } from '../tracker/foodLog.ts'
import { testProfile } from '../tracker/testFixtures.ts'
import { calculateTargets } from '../profile/targets.ts'
import { nutritionStats, weightStats } from './nutritionStats.ts'
import { weightTrend } from './weightLog.ts'

const targets = calculateTargets(testProfile)

function eat(date: string, calories: number, proteinGrams: number, sodium = 1500): FoodEntry {
  return {
    id: `${date}-${calories}-${proteinGrams}`,
    date,
    name: 'Day of food',
    calories,
    proteinGrams,
    carbGrams: 200,
    fatGrams: 60,
    fiberGrams: 30,
    sugarGrams: 20,
    saturatedFatGrams: 12,
    sodiumMilligrams: sodium,
    loggedAt: `${date}T20:00:00Z`,
  }
}

const logs = (foods: FoodEntry[]) => ({ loggedMeals: [], foods, workouts: [] })

describe('nutritionStats', () => {
  // Thursday 12-17 is today; Mon 12-14 to Wed 12-16 are finished, and Sat 12-12 a weekend.
  const foods = [
    eat('2026-12-12', 3000, 120, 2600),
    eat('2026-12-14', targets.calories, targets.proteinGrams),
    eat('2026-12-15', targets.calories, targets.proteinGrams - 40),
    eat('2026-12-16', targets.calories, targets.proteinGrams),
    eat('2026-12-17', 400, 30),
  ]

  it('averages finished days only, and counts days on target', () => {
    const stats = nutritionStats(testProfile, '2026-12-14', '2026-12-17', logs(foods))!
    expect(stats.days).toBe(3)
    const protein = stats.nutrients.find((row) => row.key === 'proteinGrams')!
    expect(protein.average).toBeCloseTo(targets.proteinGrams - 40 / 3)
    expect(protein.daysOnTarget).toBe(2)
    expect(stats.calories.daysNear).toBe(3)
    expect(stats.nutrients.find((row) => row.key === 'sodiumMilligrams')!.daysOnTarget).toBe(3)
  })

  it('counts a streak back to the last unlogged day, and splits weekends from weekdays', () => {
    const stats = nutritionStats(testProfile, '2026-12-10', '2026-12-17', logs(foods))!
    // 12-14 through 12-17; 12-13 has nothing.
    expect(stats.streak).toBe(4)
    expect(stats.weekendCalories).toBe(3000)
    expect(stats.weekdayCalories).toBeCloseTo(targets.calories)
    expect(stats.nutrients.find((row) => row.key === 'sodiumMilligrams')!.daysOnTarget).toBe(3)
  })

  it('has nothing to say before a day is finished', () => {
    expect(nutritionStats(testProfile, '2026-12-17', '2026-12-17', logs(foods))).toBeNull()
    expect(nutritionStats(testProfile, '2026-12-01', '2026-12-17', logs([]))).toBeNull()
  })

  it('keeps a streak going today before anything is logged', () => {
    const upToYesterday = foods.slice(0, 4)
    expect(
      nutritionStats(testProfile, '2026-12-10', '2026-12-17', logs(upToYesterday))!.streak,
    ).toBe(3)
  })
})

describe('weightStats', () => {
  it('gives the trend change, lowest, and highest', () => {
    const points = weightTrend([
      { date: '2026-12-01', kg: 80, emptyStomach: true },
      { date: '2026-12-08', kg: 79, emptyStomach: true },
      { date: '2026-12-15', kg: 81.5, emptyStomach: false },
    ])
    const stats = weightStats(points)!
    expect(stats.changeKg).toBeLessThan(0)
    expect(stats.lowestKg).toBe(79)
    expect(stats.highestKg).toBe(81.5)
    expect(weightStats([])).toBeNull()
  })
})
