import { describe, expect, it } from 'vitest'
import { progressTip } from './progression.ts'
import type { WeightUnit, WorkoutSession } from './sessions.ts'

/** Workouts two days apart, oldest first, as [weight, reps on each set]. */
function history(
  workouts: [number | null, number[]][],
  change: { unit?: WeightUnit; plannedSets?: number } = {},
): WorkoutSession[] {
  return workouts.map(([weight, reps], index) => {
    const date = `2026-11-${String(1 + index * 2).padStart(2, '0')}`
    const sets = reps.map((each) => ({ weight, reps: each, done: true }))
    while (sets.length < (change.plannedSets ?? 0))
      sets.push({ weight: null, reps: 0, done: false })
    return {
      id: `session-${index}`,
      date,
      dayId: 'my-workout:1',
      dayName: 'Test #1',
      unit: change.unit ?? 'lb',
      startedAt: `${date}T17:00:00Z`,
      finishedAt: `${date}T18:00:00Z`,
      exercises: [{ exerciseId: 'bench-press', repMin: 8, repMax: 12, sets }],
    }
  })
}

const planned = { exerciseId: 'bench-press', repMin: 8, repMax: 12 }
const tip = (sessions: WorkoutSession[], today = '2026-11-12', unit: WeightUnit = 'lb') =>
  progressTip(planned, sessions, unit, today)
const nines: [number, number[]] = [125, [9, 9, 9]]
const twelves: [number, number[]] = [125, [12, 12, 12]]

describe('progressive overload tips', () => {
  it('pushes for a rep, not weight, after three workouts with the same numbers', () => {
    expect(tip(history([nines]))).toEqual({ kind: 'addRep' })
    expect(tip(history([nines, nines]))).toEqual({ kind: 'addRep' })
    expect(tip(history([nines, nines, nines]))).toEqual({ kind: 'stuck', weight: 125 })
    expect(tip(history([nines, nines, [125, [10, 9, 9]]]))).toEqual({ kind: 'addRep' })
  })

  it('adds weight only after every set hits the top twice in a row at one weight', () => {
    expect(tip(history([twelves]))).toEqual({ kind: 'onceMore', weight: 125 })
    expect(tip(history([twelves, twelves]))).toEqual({ kind: 'addWeight', weight: 130 })
    expect(tip(history([twelves, nines, twelves]))?.kind).toBe('onceMore')
    expect(tip(history([[120, [12, 12, 12]], twelves]))?.kind).toBe('onceMore')
    expect(tip(history([twelves, [125, [12, 12, 11]]]))).toEqual({ kind: 'addRep' })
  })

  it('follows 12 reps, then heavier for 6 or 7, then building back up', () => {
    const moved: [number, number[]] = [130, [7, 6, 6]]
    expect(tip(history([twelves, twelves, moved]))).toEqual({ kind: 'buildUp', stuck: false })
    expect(tip(history([twelves, twelves, moved, [130, [9, 8, 8]]]))).toEqual({ kind: 'addRep' })
    expect(tip(history([moved, moved, moved]))).toEqual({ kind: 'buildUp', stuck: true })
  })

  it('never suggests a jump over 10%', () => {
    const light = (weight: number) => history([0, 1].map(() => [weight, [12, 12, 12]]))
    expect(tip(light(20))).toEqual({ kind: 'bigJump', step: 5, percent: 25 })
    expect(tip(light(45))).toEqual({ kind: 'bigJump', step: 5, percent: 11 })
    expect(tip(light(50))).toEqual({ kind: 'addWeight', weight: 55 })
    for (let weight = 5; weight <= 400; weight += 2.5) {
      const result = tip(light(weight))
      if (result?.kind === 'addWeight') expect(result.weight).toBeLessThanOrEqual(weight * 1.1)
    }
  })

  it('does not add weight when planned sets were skipped', () => {
    const partial = history(
      [0, 1].map(() => [125, [12]]),
      { plannedSets: 3 },
    )
    expect(tip(partial)).toEqual({ kind: 'everySet', weight: 125 })
  })

  it('does not push after two weeks away, with no weight, or with nothing logged', () => {
    const sessions = history([twelves, twelves])
    expect(tip(sessions, '2026-11-16')?.kind).toBe('addWeight')
    expect(tip(sessions, '2026-11-17')).toEqual({ kind: 'backFromBreak' })
    expect(tip(history([[null, [12, 12, 12]]]))).toBeNull()
    expect(tip([])).toBeNull()
  })

  it('works in kilograms, and when the unit changes', () => {
    const kilograms = history(
      [0, 1].map(() => [60, [12, 12, 12]]),
      { unit: 'kg' },
    )
    expect(tip(kilograms, '2026-11-12', 'kg')).toEqual({ kind: 'addWeight', weight: 62.5 })
    expect(tip(kilograms)).toEqual({ kind: 'addWeight', weight: 137.5 })
  })
})
