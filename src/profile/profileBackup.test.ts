import { describe, expect, it } from 'vitest'
import { backupFromCode, backupToCode, type Backup } from './profileBackup.ts'
import type { Profile } from './profileTypes.ts'
import { NO_TREATS } from '../plan/treats.ts'
import { NO_FOOD_KINDS } from '../likes/foodKinds.ts'

const profile: Profile = {
  units: 'imperial',
  age: 19,
  sex: 'male',
  heightCm: 193.04,
  weightKg: 90.718474,
  bodyFatPercent: null,
  activityLevel: 'light',
  ownMaintenance: null,
  bodyGoal: 'recomp',
  paceKgPerWeek: 0,
  ownProteinGrams: 190,
  ownFatPercent: 30,
  goalWeightKg: 84,
  trainingFocus: 'strength',
  eventDate: null,
  goalInOwnWords: 'Lose body fat, build muscle, eat well — and sleep well.',
  restrictions: { diets: ['halal'], avoid: ['Eggs'], celiac: false, lactoseIntolerant: false },
  conditions: [],
  mealsEaten: ['Lunch', 'Dinner'],
  toGoMeals: [],
  enjoymentBalance: 'balanced',
  redMeatLimit: 'guideline',
  sweetTreats: NO_TREATS,
  adjustAfterEating: 'partway',
  fiberPriority: 'standard',
  foodKinds: NO_FOOD_KINDS,
  workoutCalories: 'half',
  snacking: { frequency: 'rarely', usual: [], feeling: 'works' },
}

const backup = (changes: Partial<Profile> = {}): Backup => ({
  profile: { ...profile, ...changes },
  usualHallId: 'isr',
  blocked: ['Vegan Ground Beef'],
})

// How codes were made before they held the hall and the never-suggest list.
const profileOnlyCode = (saved: Profile) =>
  'MEALPLAN1-' + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(saved))))

describe('backup codes', () => {
  it('restore the profile, usual hall, and never-suggest list they were made from', () => {
    expect(backupFromCode(backupToCode(backup()))).toEqual(backup())
  })

  it('still restore the profile from a code saved before they held more', () => {
    expect(backupFromCode(profileOnlyCode(profile))).toEqual({
      profile,
      usualHallId: null,
      blocked: [],
    })
  })

  it('drop a hall that no longer exists and repeats on the list', () => {
    const odd = { ...backup(), usualHallId: 'gone', blocked: ['Tofu', ' tofu ', 'Tofu'] }
    expect(backupFromCode(backupToCode(odd))).toMatchObject({
      usualHallId: null,
      blocked: ['Tofu'],
    })
  })

  it('still work when pasting adds spaces or line breaks', () => {
    const code = backupToCode(backup())
    const messy = `  ${code.slice(0, 20)}\n${code.slice(20)}  `
    expect(backupFromCode(messy)).toEqual(backup())
  })

  it('reject text that is not a backup code', () => {
    expect(backupFromCode('hello')).toBeNull()
    expect(backupFromCode('MEALPLAN1-not-a-real-code')).toBeNull()
    expect(backupFromCode('MEALPLAN2-not-a-real-code')).toBeNull()
  })

  it('reject a code whose profile does not make sense', () => {
    expect(backupFromCode(backupToCode(backup({ age: 400 })))).toBeNull()
    expect(backupFromCode(profileOnlyCode({ ...profile, age: 400 }))).toBeNull()
  })

  it('keep the student’s own maintenance, and older codes without one use the formula', () => {
    const withOwn = backup({ ownMaintenance: { calories: 3000, source: 'watch' } })
    expect(backupFromCode(backupToCode(withOwn))).toEqual(withOwn)
    const older = { ...profile } as Partial<Profile>
    delete older.ownMaintenance
    expect(backupFromCode(profileOnlyCode(older as Profile))?.profile.ownMaintenance).toBeNull()
  })
})
