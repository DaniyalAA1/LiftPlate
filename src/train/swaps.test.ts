import { describe, expect, it } from 'vitest'
import { alternatives, EXERCISES, jointsStressed } from './exercises.ts'
import { setStartWeight, swapExercise, toggleAvoidJoint } from './programEditing.ts'
import {
  DEFAULT_WEEKDAYS,
  findTemplate,
  flaggedExercises,
  programFromTemplate,
  readProgram,
} from './programs.ts'
import { startSession, swapSessionExercise, toggleSetDone } from './sessions.ts'

const ppl = () => programFromTemplate(findTemplate('ppl')!, DEFAULT_WEEKDAYS[6])

describe('swapping exercises', () => {
  it('offers a swap that trains the same main muscle for every exercise', () => {
    for (const exercise of EXERCISES) {
      const swaps = alternatives(exercise.id, [])
      expect([exercise.id, swaps.length > 0]).toEqual([exercise.id, true])
      for (const swap of swaps) expect(swap.primary).toContain(exercise.primary[0])
    }
  })

  it('has a gentler swap for every exercise that loads a sore joint', () => {
    const missing: string[] = []
    for (const exercise of EXERCISES)
      for (const joint of jointsStressed(exercise.id)) {
        // Every quad exercise bends the knee under load, so knees have no quad swap.
        if (joint === 'knees' && exercise.primary[0] === 'quads') continue
        if (alternatives(exercise.id, [], { avoidJoints: [joint] }).length === 0)
          missing.push(`${exercise.id} without ${joint}`)
      }
    expect(missing).toEqual([])
  })

  it('suggests machine and dumbbell presses for bench, and skips them for a sore shoulder', () => {
    const swaps = alternatives('bench-press', []).map((exercise) => exercise.id)
    expect(swaps).toContain('machine-chest-press')
    const gentle = alternatives('bench-press', [], { avoidJoints: ['shoulders'] }).map(
      (exercise) => exercise.id,
    )
    expect(gentle).toContain('machine-chest-press')
    expect(gentle).not.toContain('db-bench-press')
    expect(gentle).not.toContain('dip')
  })

  it('keeps sets and reps when swapping, and takes the plan’s weight for the new lift', () => {
    let program = setStartWeight(ppl(), 'incline-db-press', 50)
    const push = program.days[0]
    program = swapExercise(program, push.id, 0, 'incline-db-press')
    expect(program.days[0].exercises[0]).toEqual({
      exerciseId: 'incline-db-press',
      sets: 3,
      repMin: 5,
      repMax: 8,
      startWeight: 50,
    })
    program = swapExercise(program, push.id, 0, 'machine-chest-press')
    expect(program.days[0].exercises[0].startWeight).toBeNull()
  })

  it('swaps an exercise for today only, with fresh sets', () => {
    const program = ppl()
    let session = startSession(program, program.days[0], '2026-11-09', [], new Date())
    session = toggleSetDone(session, 0, 0, { weight: 135, reps: 8 })
    session = swapSessionExercise(session, 0, 'machine-chest-press')
    expect(session.exercises[0].exerciseId).toBe('machine-chest-press')
    expect(session.exercises[0].sets.every((set) => !set.done && set.weight === null)).toBe(true)
    // The plan is unchanged.
    expect(program.days[0].exercises[0].exerciseId).toBe('bench-press')
  })
})

describe('starting weights', () => {
  it('sets a starting weight on every day the exercise appears', () => {
    const program = setStartWeight(
      programFromTemplate(findTemplate('upper-lower')!, DEFAULT_WEEKDAYS[4]),
      'seated-leg-curl',
      20,
    )
    const weights = (changed: typeof program) =>
      changed.days.flatMap((day) =>
        day.exercises
          .filter((each) => each.exerciseId === 'seated-leg-curl')
          .map((each) => each.startWeight),
      )
    // Lower A and Lower B both have seated leg curls.
    expect(weights(program)).toEqual([20, 20])
    expect(weights(setStartWeight(program, 'seated-leg-curl', null))).toEqual([null, null])
    expect(weights(setStartWeight(program, 'seated-leg-curl', -5))).toEqual([null, null])
  })
})

describe('working around an injury', () => {
  it('flags the exercises that load a marked joint, and keeps the mark', () => {
    let program = toggleAvoidJoint(ppl(), 'lowerBack')
    const flagged = flaggedExercises(program).map(
      ({ day, planned }) => `${day.name}: ${planned.exerciseId}`,
    )
    // Pull uses a chest-supported row, which spares the lower back.
    expect(flagged).toEqual(['Legs: back-squat', 'Legs: romanian-deadlift'])
    expect(readProgram(JSON.parse(JSON.stringify(program)))!.avoidJoints).toEqual(['lowerBack'])
    program = toggleAvoidJoint(program, 'lowerBack')
    expect(flaggedExercises(program)).toEqual([])
  })
})
