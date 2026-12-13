import { describe, expect, it } from 'vitest'
import { profileFromBackupCode, profileToBackupCode } from './profileBackup.ts'
import type { Profile } from './profileTypes.ts'
import { NO_TREATS } from '../plan/treats.ts'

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
  workoutCalories: 'half',
  snacking: { frequency: 'rarely', usual: [], feeling: 'works' },
}

describe('backup codes', () => {
  it('restore exactly the profile they were made from, including restrictions', () => {
    expect(profileFromBackupCode(profileToBackupCode(profile))).toEqual(profile)
  })

  it('still work when pasting adds spaces or line breaks', () => {
    const code = profileToBackupCode(profile)
    const messy = `  ${code.slice(0, 20)}\n${code.slice(20)}  `
    expect(profileFromBackupCode(messy)).toEqual(profile)
  })

  it('reject text that is not a backup code', () => {
    expect(profileFromBackupCode('hello')).toBeNull()
    expect(profileFromBackupCode('MEALPLAN1-not-a-real-code')).toBeNull()
  })

  it('reject a code whose profile does not make sense', () => {
    const impossible = profileToBackupCode({ ...profile, age: 400 })
    expect(profileFromBackupCode(impossible)).toBeNull()
  })

  it('keep the student’s own maintenance, and older codes without one use the formula', () => {
    const withOwn: Profile = { ...profile, ownMaintenance: { calories: 3000, source: 'watch' } }
    expect(profileFromBackupCode(profileToBackupCode(withOwn))).toEqual(withOwn)
    const older = { ...profile } as Partial<Profile>
    delete older.ownMaintenance
    expect(profileFromBackupCode(profileToBackupCode(older as Profile))?.ownMaintenance).toBeNull()
  })
})
