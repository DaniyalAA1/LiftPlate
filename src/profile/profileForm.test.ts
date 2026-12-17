import { describe, expect, it } from 'vitest'
import {
  changeUnits,
  EMPTY_FORM,
  describeOwnMaintenance,
  describeWeeklyChange,
  profileToForm,
  readProfileForm,
  withBodyGoal,
} from './profileForm.ts'
import type { ProfileFormValues } from './profileForm.ts'

const filledForm: ProfileFormValues = {
  ...EMPTY_FORM,
  age: '20',
  sex: 'male',
  heightFeet: '5',
  heightInches: '11',
  weight: '180',
  activityLevel: 'moderate',
  bodyGoal: 'loseFat',
  trainingFocus: 'strength',
  weeklyChange: '1',
  mealsEaten: ['Lunch', 'Dinner'],
}

describe('readProfileForm', () => {
  it('converts a filled imperial form to metric', () => {
    const result = readProfileForm(filledForm)
    if (!('profile' in result)) throw new Error('expected a profile')
    expect(result.profile.heightCm).toBeCloseTo(180.34)
    expect(result.profile.weightKg).toBeCloseTo(81.65, 2)
  })

  it('names every field that is missing', () => {
    const result = readProfileForm(EMPTY_FORM)
    if (!('errors' in result)) throw new Error('expected errors')
    expect(Object.keys(result.errors).sort()).toEqual(
      [
        'activityLevel',
        'age',
        'bodyGoal',
        'heightFeet',
        'mealsEaten',
        'sex',
        'trainingFocus',
        'weight',
      ].sort(),
    )
  })

  it('asks for at least one day when treats are on chosen days', () => {
    const noDays = readProfileForm({
      ...filledForm,
      sweetTreats: { mode: 'days', days: [], perWeek: 2, size: 'medium' },
    })
    if (!('errors' in noDays)) throw new Error('expected errors')
    expect(noDays.errors.sweetTreats).toMatch(/at least one treat day/)

    const withDay = readProfileForm({
      ...filledForm,
      sweetTreats: { mode: 'days', days: ['Fri'], perWeek: 2, size: 'small' },
    })
    if (!('profile' in withDay)) throw new Error('expected a profile')
    expect(withDay.profile.sweetTreats.days).toEqual(['Fri'])
  })

  it('rejects numbers outside a sensible range', () => {
    const result = readProfileForm({ ...filledForm, age: '7', weight: '2000', heightInches: '14' })
    if (!('errors' in result)) throw new Error('expected errors')
    expect(result.errors.age).toBeDefined()
    expect(result.errors.weight).toBeDefined()
    expect(result.errors.heightFeet).toBeDefined()
  })
})

describe('changeUnits', () => {
  it('converts typed height and weight when switching to metric and back', () => {
    const metric = changeUnits(filledForm, 'metric')
    expect(metric.heightCm).toBe('180')
    expect(metric.weight).toBe('81.6')
    const imperial = changeUnits(metric, 'imperial')
    expect(imperial.heightFeet).toBe('5')
    expect(imperial.heightInches).toBe('11')
    expect(imperial.weight).toBe('180')
  })
})

describe('profileToForm', () => {
  it('round-trips a saved profile back into the same form', () => {
    const result = readProfileForm(filledForm)
    if (!('profile' in result)) throw new Error('expected a profile')
    expect(profileToForm(result.profile)).toMatchObject({
      heightFeet: '5',
      heightInches: '11',
      weight: '180',
    })
  })
})

describe('weekly change', () => {
  function paceFor(values: ProfileFormValues): number {
    const result = readProfileForm(values)
    if (!('profile' in result)) throw new Error(`expected a profile: ${JSON.stringify(result)}`)
    return result.profile.paceKgPerWeek
  }

  it('takes any amount typed, in pounds or kilograms', () => {
    expect(paceFor({ ...filledForm, weeklyChange: '0.75' })).toBeCloseTo(0.34, 2)
    expect(paceFor({ ...filledForm, weeklyChange: '1.3' })).toBeCloseTo(0.59, 2)
    expect(paceFor({ ...changeUnits(filledForm, 'metric'), weeklyChange: '0.4' })).toBe(0.4)
  })

  it('starts each goal at its usual amount, and maintaining asks for none', () => {
    expect(withBodyGoal(filledForm, 'loseFat').weeklyChange).toBe('1')
    expect(withBodyGoal(filledForm, 'gainWeight').weeklyChange).toBe('0.5')
    expect(withBodyGoal(filledForm, 'buildMuscle').weeklyChange).toBe('0.5')
    const maintaining = withBodyGoal(filledForm, 'maintain')
    expect(maintaining.weeklyChange).toBe('')
    expect(paceFor(maintaining)).toBe(0)
  })

  it('rejects an empty, zero, or negative amount with a message', () => {
    for (const weeklyChange of ['', '0', '-1', 'abc']) {
      const result = readProfileForm({ ...filledForm, weeklyChange })
      if (!('errors' in result)) throw new Error(`expected an error for "${weeklyChange}"`)
      expect(result.errors.weeklyChange).toMatch(/pounds to lose a week/)
    }
  })

  it('allows up to 4 lb a week, about 2,000 calories a day, and no more', () => {
    expect(paceFor({ ...filledForm, weeklyChange: '4' })).toBeCloseTo(1.81, 2)
    const result = readProfileForm({ ...filledForm, weeklyChange: '4.5' })
    if (!('errors' in result)) throw new Error('expected an error')
    expect(result.errors.weeklyChange).toMatch(/up to 4 lb a week/)
  })

  it('shows the calories a day as it is typed, and warns past 2 lb a week', () => {
    expect(describeWeeklyChange(filledForm)).toEqual({
      dailyCalories: 500,
      direction: 'lose',
      warnings: [],
    })
    const fast = describeWeeklyChange({ ...filledForm, weeklyChange: '3' })
    expect(fast?.dailyCalories).toBe(1500)
    expect(fast?.warnings[0]).toMatch(/NIH and CDC recommend/)
  })

  it('keeps the amount when switching units', () => {
    const metric = changeUnits({ ...filledForm, weeklyChange: '0.75' }, 'metric')
    expect(metric.weeklyChange).toBe('0.34')
  })
})

describe('body fat estimate', () => {
  it('is optional, but must be a sensible percentage when given', () => {
    const empty = readProfileForm(filledForm)
    if (!('profile' in empty)) throw new Error('expected a profile')
    expect(empty.profile.bodyFatPercent).toBeNull()

    const tooHigh = readProfileForm({ ...filledForm, bodyFatPercent: '85' })
    if (!('errors' in tooHigh)) throw new Error('expected errors')
    expect(tooHigh.errors.bodyFatPercent).toBeDefined()
  })
})

describe('own maintenance', () => {
  it('is optional, and when typed replaces the formula with its source', () => {
    const empty = readProfileForm(filledForm)
    if (!('profile' in empty)) throw new Error('expected a profile')
    expect(empty.profile.ownMaintenance).toBeNull()

    const typed = readProfileForm({
      ...filledForm,
      ownMaintenance: '3000',
      ownMaintenanceSource: 'watch',
    })
    if (!('profile' in typed)) throw new Error('expected a profile')
    expect(typed.profile.ownMaintenance).toEqual({ calories: 3000, source: 'watch' })
    expect(profileToForm(typed.profile).ownMaintenance).toBe('3000')
  })

  it('rejects letters and numbers outside 1,000 to 7,000', () => {
    for (const text of ['abc', '0', '-2500', '999', '7001']) {
      const result = readProfileForm({ ...filledForm, ownMaintenance: text })
      expect('errors' in result && result.errors.ownMaintenance).toMatch(/1,000 to 7,000/)
    }
  })

  it('shows the formula’s estimate, and a note when the number is far from it', () => {
    const near = describeOwnMaintenance({ ...filledForm, ownMaintenance: '2900' })
    expect(near?.formulaCalories).toBe(2870)
    expect(near?.notice).toBeNull()
    const far = describeOwnMaintenance({
      ...filledForm,
      ownMaintenance: '3800',
      ownMaintenanceSource: 'watch',
    })
    expect(far?.notice).toMatch(/32% above the formula's estimate\. Watches often count more/)
  })
})

describe('own macros and goal weight', () => {
  const errorsOf = (changes: Partial<ProfileFormValues>) => {
    const result = readProfileForm({ ...filledForm, ...changes })
    return 'errors' in result ? result.errors : {}
  }

  it('accepts sensible choices and shows them again in the form', () => {
    const result = readProfileForm({
      ...filledForm,
      ownProteinGrams: '175',
      ownFatPercent: '30',
      goalWeight: '170',
    })
    if (!('profile' in result)) throw new Error('expected a profile')
    expect(result.profile).toMatchObject({ ownProteinGrams: 175, ownFatPercent: 30 })
    expect(result.profile.goalWeightKg).toBeCloseTo(77.11, 2)
    expect(profileToForm(result.profile)).toMatchObject({
      ownProteinGrams: '175',
      ownFatPercent: '30',
      goalWeight: '170',
    })
  })

  it('explains choices outside the research ranges', () => {
    expect(errorsOf({ ownProteinGrams: '400' }).ownProteinGrams).toContain('range research')
    expect(errorsOf({ ownProteinGrams: 'lots' }).ownProteinGrams).toBeDefined()
    expect(errorsOf({ ownFatPercent: '5' }).ownFatPercent).toBeDefined()
  })

  it('does not accept a goal weight below the healthy range for the height', () => {
    // 5 ft 11 in at a body mass index of 18.5 is about 132.7 lb.
    expect(errorsOf({ goalWeight: '120' }).goalWeight).toContain('133 pounds')
    expect(errorsOf({ goalWeight: '133' }).goalWeight).toBeUndefined()
    expect(errorsOf({ goalWeight: '-5' }).goalWeight).toBeDefined()
  })

  it('converts the goal weight when the units change', () => {
    expect(changeUnits({ ...filledForm, goalWeight: '170' }, 'metric').goalWeight).toBe('77.1')
  })
})
