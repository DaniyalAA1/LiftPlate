import { describe, expect, it } from 'vitest'
import { EXERCISE_DEMOS } from '../exerciseDemos.ts'
import { howToFor } from '../exerciseHowTo.ts'
import {
  browseExercises,
  COVERAGE,
  EXERCISES,
  jointsStressed,
  MUSCLES,
  readMuscle,
} from '../exercises.ts'
import { LIBRARY_COVERAGE } from './coverage.ts'
import { LIBRARY } from './index.ts'

describe('the exercise library', () => {
  it('has about 300 exercises, each with its own id and name', () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(300)
    const ids = EXERCISES.map((exercise) => exercise.id)
    expect(new Set(ids).size).toBe(ids.length)
    const names = EXERCISES.map((exercise) => exercise.name.toLowerCase())
    expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([])
  })

  it('gives every exercise a how-to: a line on what it is for, three steps, and a mistake to avoid', () => {
    for (const { exercise, guide, like } of LIBRARY) {
      expect(guide.about, exercise.id).toBeTruthy()
      expect(guide.steps, exercise.id).toHaveLength(3)
      expect(guide.avoid, exercise.id).not.toBe('')
      expect(EXERCISE_DEMOS[like], `${exercise.id} borrows ${like}`).toBeDefined()
    }
    for (const exercise of EXERCISES) expect(howToFor(exercise.id), exercise.id).not.toBeNull()
  })

  it('only uses muscles the app knows, and trains every one of them', () => {
    const known = MUSCLES.map((muscle) => muscle.value)
    const trained = new Set<string>()
    for (const exercise of EXERCISES) {
      expect(exercise.primary.length, exercise.id).toBeGreaterThan(0)
      for (const muscle of [...exercise.primary, ...exercise.secondary])
        expect(known, exercise.id).toContain(muscle)
      exercise.primary.forEach((muscle) => trained.add(muscle))
    }
    expect([...trained].sort()).toEqual([...known].sort())
  })

  it('credits library exercises to parts of muscles that exist', () => {
    const slots = COVERAGE.map((slot) => slot.id)
    const ids = EXERCISES.map((exercise) => exercise.id)
    for (const [slot, exerciseIds] of Object.entries(LIBRARY_COVERAGE)) {
      expect(slots).toContain(slot)
      for (const id of exerciseIds) expect(ids, `${slot}: ${id}`).toContain(id)
    }
  })

  it('finds forearm exercises done with a kettlebell, A to Z', () => {
    const forearms = browseExercises('', [], { muscle: 'forearms' })
    expect(forearms.map((exercise) => exercise.name)).toContain('Dumbbell wrist curl')
    const names = forearms.map((exercise) => exercise.name)
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)))
    const kettlebell = browseExercises('', [], { equipment: 'kettlebell' })
    expect(kettlebell.length).toBeGreaterThan(5)
    expect(kettlebell.every((exercise) => exercise.equipment === 'kettlebell')).toBe(true)
  })

  it('finds an exercise by muscle name or equipment as a student would type it', () => {
    const names = (query: string) => browseExercises(query, []).map((exercise) => exercise.name)
    expect(names('smith bench')).toContain('Smith machine bench press')
    expect(names('upper back row')).toContain('Seal row')
    expect(names('traps')).toContain('Dumbbell shrug')
  })

  it('steers students with a sore joint away from library exercises that load it', () => {
    expect(jointsStressed('smith-squat')).toContain('knees')
    expect(jointsStressed('good-morning')).toContain('lowerBack')
  })

  it('reads exercises saved when the back was one muscle as training the lats', () => {
    expect(readMuscle('back')).toBe('lats')
    expect(readMuscle('forearms')).toBe('forearms')
    expect(readMuscle('wings')).toBeNull()
  })
})
