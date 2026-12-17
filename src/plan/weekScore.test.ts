import { describe, expect, it } from 'vitest'
import { calculateTargets } from '../profile/targets.ts'
import { testProfile } from '../tracker/testFixtures.ts'
import type { Nutrients } from '../tracker/nutrients.ts'
import type { MoreNutrients } from '../tracker/moreNutrients.ts'
import type { WeekPlanDay } from './weekPlan.ts'
import { dayHits, judge, shortDay, weekScore, weekVerdict } from './weekScore.ts'

const targets = calculateTargets(testProfile)

/** A full day that lands exactly on every target, changed where a test says. */
function day(
  date: string,
  changes: { calories?: number; nutrients?: Partial<Nutrients>; more?: MoreNutrients } = {},
): WeekPlanDay {
  return {
    date,
    meals: [],
    calories: changes.calories ?? targets.calories,
    foodCalories: 0,
    nutrients: {
      proteinGrams: targets.proteinGrams,
      carbGrams: targets.carbGrams,
      fatGrams: targets.fatGrams,
      fiberGrams: targets.fiberGrams,
      sugarGrams: 10,
      saturatedFatGrams: 10,
      sodiumMilligrams: 1500,
      ...changes.nutrients,
    },
    more: changes.more ? { more: changes.more } : {},
    targets,
    redMeatMeals: 0,
    treats: 0,
    complete: true,
  }
}

const row = (days: WeekPlanDay[], key: string) => weekScore(days).find((each) => each.key === key)!

describe('judge', () => {
  it('counts a goal as hit at the target, close within 10%, and missed below', () => {
    expect(judge({ kind: 'goal' }, 166, 166)).toBe('hit')
    expect(judge({ kind: 'goal' }, 153, 166)).toBe('close')
    expect(judge({ kind: 'goal' }, 130, 166)).toBe('miss')
  })

  it('judges sodium against the aim, then the firm cap above it', () => {
    const sodium = { kind: 'aim', capPerAim: 2300 / 2000, capName: 'cap' } as const
    expect(judge(sodium, 1900, 2000)).toBe('hit')
    expect(judge(sodium, 2200, 2000)).toBe('close')
    expect(judge(sodium, 2400, 2000)).toBe('miss')
  })

  it('never calls a limit over when the shown numbers are equal', () => {
    expect(judge({ kind: 'limit' }, 36.4, 36)).toBe('hit')
    expect(judge({ kind: 'limit' }, 37, 36)).toBe('miss')
  })
})

describe('weekScore', () => {
  it('counts cholesterol a little over its aim as close, as the soft limit it is', () => {
    const at = (amount: number) =>
      row([day('2026-12-16', { more: { cholesterolMilligrams: amount } })], 'cholesterolMilligrams')
    expect(at(280).weekStanding).toBe('hit')
    expect(at(320).words).toBe('Over the aim, under the soft limit')
    expect(at(500).words).toBe('Over the soft limit by 50 mg')
  })

  it('adds the days up against the week’s goal and says how far short it is', () => {
    const days = [
      day('2026-12-16', { nutrients: { proteinGrams: targets.proteinGrams - 20 } }),
      day('2026-12-17', { nutrients: { proteinGrams: targets.proteinGrams - 20 } }),
    ]
    const protein = row(days, 'proteinGrams')
    expect(protein.weekAmount).toBe(2 * targets.proteinGrams - 40)
    expect(protein.weekTarget).toBe(2 * targets.proteinGrams)
    expect(protein.words).toBe('Short 40 g')
    expect(protein.days.map((each) => each.amount)).toEqual([
      targets.proteinGrams - 20,
      targets.proteinGrams - 20,
    ])
  })

  it('marks one day over the sodium cap even when the week is under it', () => {
    const days = [
      day('2026-12-16', { nutrients: { sodiumMilligrams: 2600 } }),
      day('2026-12-17', { nutrients: { sodiumMilligrams: 1200 } }),
    ]
    const sodium = row(days, 'sodiumMilligrams')
    expect(sodium.days.map((each) => each.standing)).toEqual(['miss', 'hit'])
    expect(sodium.weekStanding).toBe('hit')
  })

  it('leaves calories for snacks out of the meals’ target', () => {
    const days = [day('2026-12-16', { calories: targets.calories - 300 })]
    const calories = weekScore(days, () => 300).find((each) => each.key === 'calories')!
    expect(calories.label).toBe('Calories, besides snacks')
    expect(calories.weekStanding).toBe('hit')
  })

  it('adds vitamins only over the days that list them, and says when none do', () => {
    const days = [day('2026-12-16', { more: { vitaminCMilligrams: 90 } }), day('2026-12-17')]
    const vitaminC = row(days, 'vitaminCMilligrams')
    expect(vitaminC.weekTarget).toBe(90)
    expect(vitaminC.weekStanding).toBe('hit')
    expect(vitaminC.days[1].standing).toBeNull()
    expect(row(days, 'ironMilligrams').words).toBe('Not listed')
  })

  it('has no rows for no days', () => {
    expect(weekScore([])).toEqual([])
  })
})

describe('the week’s verdict', () => {
  it('names the goals the week falls under and goes over', () => {
    const days = [
      day('2026-12-16', {
        nutrients: { fiberGrams: 5, sugarGrams: 80 },
        more: { omega3Grams: 1.6, cholesterolMilligrams: 100 },
      }),
    ]
    const rows = weekScore(days)
    expect(weekVerdict(rows)).toBe(
      '8 of 10 goals hit for the week. Under: fiber. Over: added sugar.',
    )
    expect(dayHits(rows, '2026-12-16')).toEqual({ hit: 8, of: 10 })
  })

  it('labels days short, as the calendar shows them', () => {
    expect(shortDay('2026-12-16')).toBe('Wed 16')
  })
})
