import { describe, expect, it } from 'vitest'
import { testProfile } from '../tracker/testFixtures.ts'
import { goalWeightSummary } from './goalWeight.ts'
import type { Profile } from './profileTypes.ts'
import { readStoredProfile } from './profileStorage.ts'
import { calculateTargets } from './targets.ts'

const today = '2026-12-14'
const summary = (changes: Partial<Profile>) => {
  const profile = { ...testProfile, ...changes }
  return goalWeightSummary(profile, calculateTargets(profile), today)
}

describe('goalWeightSummary', () => {
  it('says how many weeks the goal takes at the pace, and when that is', () => {
    // 82 to 77.5 kg is 4.5 kg, at about 0.45 kg a week.
    const [line] = summary({ goalWeightKg: 77.5, units: 'metric' })
    expect(line).toMatch(
      /^4\.5 kg to go to 77\.5 kg: about 1[01] weeks at your pace, around (February|March) \d+, 2027\.$/,
    )
  })

  it('says nothing when neither a goal weight nor an event is set', () => {
    expect(summary({})).toEqual([])
  })

  it('points out calories that head away from the goal, instead of a false date', () => {
    expect(summary({ goalWeightKg: 90 })[0]).toContain('your calories are set to lose')
    expect(summary({ goalWeightKg: 75, bodyGoal: 'maintain', paceKgPerWeek: 0 })[0]).toContain(
      'keep your weight steady',
    )
    expect(summary({ goalWeightKg: 75, conditions: ['disorderedEating'] })[0]).not.toContain(
      'weeks',
    )
  })

  it('projects the weight on an event date, stopping at the goal', () => {
    expect(summary({ eventDate: '2027-01-11' })[0]).toMatch(/about 17[67] lb/)
    expect(summary({ eventDate: '2027-12-01', goalWeightKg: 77.5 })[1]).toContain(
      'at your goal already',
    )
    expect(summary({ eventDate: '2026-11-01' })).toEqual([])
  })
})

it('keeps the rest of a saved profile when a macro choice is damaged or no longer fits', () => {
  const saved = { ...testProfile, ownProteinGrams: 900, ownFatPercent: 'half', goalWeightKg: -4 }
  const profile = readStoredProfile(JSON.stringify(saved))
  expect(profile).toMatchObject({ age: 19, ownFatPercent: null, goalWeightKg: null })
  const targets = calculateTargets(profile!)
  expect(targets.proteinGrams).toBe(targets.proteinRangeGrams.high)
})
