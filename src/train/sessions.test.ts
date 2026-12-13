import { describe, expect, it } from 'vitest'
import { updateExercise } from './programEditing.ts'
import { DEFAULT_WEEKDAYS, findTemplate, programFromTemplate } from './programs.ts'
import {
  addSet,
  baselines,
  convertWeight,
  finishSession,
  nextDay,
  personalBests,
  readSessions,
  removeSet,
  sessionMinutes,
  startSession,
  stepWeight,
  toggleSetDone,
  updateSet,
  withinWorkoutBaseline,
  type WorkoutSession,
} from './sessions.ts'

const program = programFromTemplate(findTemplate('upper-lower')!, DEFAULT_WEEKDAYS[4])
const [upperA, lowerA] = program.days
const monday = new Date('2026-11-09T22:00:00Z')

/** Upper A on a date, with bench done at the weights and reps given. */
function benchDay(date: string, sets: [number, number][], finished = true): WorkoutSession {
  let session = startSession(program, upperA, date, [], new Date(`${date}T22:00:00Z`))
  sets.forEach(([weight, reps], index) => {
    session = updateSet(session, 0, index, { weight, reps })
    session = toggleSetDone(session, 0, index, { weight: null, reps: null })
  })
  return finished ? { ...session, finishedAt: `${date}T23:00:00Z` } : session
}

describe('workout baselines', () => {
  it('starts from the plan’s starting weight before any workout', () => {
    const withStart = updateExercise(program, upperA.id, 0, { startWeight: 135 })
    const planned = withStart.days[0].exercises[0]
    // Upper A has 4 sets of bench.
    expect(baselines(planned, 'lb', 'lb', [])).toEqual(
      Array.from({ length: 4 }, () => ({ weight: 135, reps: null })),
    )
  })

  it('starts each set from the same set last time, and extra sets from the last one', () => {
    const last = benchDay('2026-11-05', [
      [135, 8],
      [135, 7],
      [125, 9],
    ])
    expect(
      baselines({ exerciseId: 'bench-press', sets: 4, startWeight: 95 }, 'lb', 'lb', [last]),
    ).toEqual([
      { weight: 135, reps: 8 },
      { weight: 135, reps: 7 },
      { weight: 125, reps: 9 },
      { weight: 125, reps: 9 },
    ])
  })

  it('uses the newest workout with that lift, from any day, and converts units', () => {
    const older = benchDay('2026-11-02', [[115, 8]])
    const newer = benchDay('2026-11-05', [[135, 8]])
    const [first] = baselines(
      { exerciseId: 'bench-press', sets: 1, startWeight: null },
      'lb',
      'kg',
      [newer, older],
    )
    expect(first).toEqual({ weight: 61.25, reps: 8 })
  })

  it('keeps last time’s numbers when ✓ is tapped on a blank set, and typed ones when changed', () => {
    let session = startSession(program, upperA, '2026-11-09', [], monday)
    const baseline = { weight: 135, reps: 8 }
    session = toggleSetDone(session, 0, 0, baseline)
    expect(session.exercises[0].sets[0]).toEqual({ weight: 135, reps: 8, done: true })
    session = updateSet(session, 0, 1, { weight: 140 })
    session = toggleSetDone(session, 0, 1, baseline)
    expect(session.exercises[0].sets[1]).toEqual({ weight: 140, reps: 8, done: true })
    // Unchecking keeps what was done, so a mis-tap loses nothing.
    session = toggleSetDone(session, 0, 1, baseline)
    expect(session.exercises[0].sets[1]).toEqual({ weight: 140, reps: 8, done: false })
  })

  it('starts a first-time set from the set above it in this workout', () => {
    const sets = [
      { weight: 135, reps: 8, done: true },
      { weight: null, reps: 6, done: false },
      { weight: null, reps: null, done: false },
    ]
    const none = { weight: null, reps: null }
    expect(withinWorkoutBaseline(none, sets, 2)).toEqual({ weight: 135, reps: 6 })
    expect(withinWorkoutBaseline(none, sets, 0)).toEqual(none)
    // Last time's numbers still come first.
    expect(withinWorkoutBaseline({ weight: 140, reps: 5 }, sets, 2)).toEqual({
      weight: 140,
      reps: 5,
    })
  })

  it('counts the bottom of the rep range when there is nothing to go by', () => {
    const session = toggleSetDone(startSession(program, upperA, '2026-11-09', [], monday), 0, 0, {
      weight: null,
      reps: null,
    })
    // Bench is 5 to 8 reps.
    expect(session.exercises[0].sets[0]).toEqual({ weight: null, reps: 5, done: true })
  })

  it('steps the weight from what is shown, never below zero', () => {
    let session = startSession(program, upperA, '2026-11-09', [], monday)
    session = stepWeight(session, 0, 0, { weight: 135, reps: 8 }, 1)
    expect(session.exercises[0].sets[0].weight).toBe(140)
    session = stepWeight(session, 0, 1, { weight: 2.5, reps: 8 }, -1)
    expect(session.exercises[0].sets[1].weight).toBe(0)
    expect(updateSet(session, 0, 2, { reps: -3 }).exercises[0].sets[2].reps).toBe(0)
    expect(updateSet(session, 0, 2, { weight: Number.NaN }).exercises[0].sets[2].weight).toBeNull()
  })
})

describe('the workout rotation', () => {
  it('picks the day after the last one done, wrapping around', () => {
    expect(nextDay(program, []).name).toBe('Upper A')
    expect(nextDay(program, [benchDay('2026-11-05', [[135, 8]])]).name).toBe('Lower A')
    const lowerB = { ...benchDay('2026-11-06', [[135, 8]]), dayId: program.days[3].id }
    expect(nextDay(program, [lowerB]).name).toBe('Upper A')
  })

  it('ignores unfinished workouts and days since removed from the plan', () => {
    expect(nextDay(program, [benchDay('2026-11-05', [[135, 8]], false)]).name).toBe('Upper A')
    const gone = { ...benchDay('2026-11-05', [[135, 8]]), dayId: 'deleted-day' }
    expect(nextDay(program, [gone]).name).toBe('Upper A')
  })
})

describe('finishing a workout', () => {
  it('logs it as weightlifting so its calories reach the day', () => {
    let session = startSession(program, lowerA, '2026-11-09', [], monday)
    for (const index of [0, 1, 2])
      session = toggleSetDone(session, 0, index, { weight: 185, reps: 6 })
    const { session: done, workout } = finishSession(
      session,
      new Date(monday.getTime() + 45 * 60000),
      82,
    )
    expect(done.finishedAt).not.toBeNull()
    // Three sets cap a 45-minute session at 30 minutes: (5 − 1) METs × 82 kg × 0.5 h.
    expect(workout).toEqual({
      date: '2026-11-09',
      activity: 'lifting',
      minutes: 30,
      intensity: 'moderate',
      calories: 164,
      caloriesFromDevice: false,
    })
  })

  it('does not log calories with no sets done or no profile', () => {
    const session = startSession(program, lowerA, '2026-11-09', [], monday)
    expect(finishSession(session, monday, 82).workout).toBeNull()
    const oneSet = toggleSetDone(session, 0, 0, { weight: 185, reps: 6 })
    expect(finishSession(oneSet, monday, null).workout).toBeNull()
  })

  it('does not count a workout left open overnight as hours of lifting', () => {
    let session = startSession(program, upperA, '2026-11-09', [], monday)
    for (const index of [0, 1, 2])
      session = toggleSetDone(session, 0, index, { weight: 135, reps: 8 })
    const nextMorning = new Date(monday.getTime() + 10 * 60 * 60000)
    expect(sessionMinutes(session, nextMorning)).toBe(30)
    expect(sessionMinutes(session, monday)).toBe(1)
  })

  it('finds a new personal best, but not on the first time doing a lift', () => {
    const before = benchDay('2026-11-05', [[135, 8]])
    const better = benchDay('2026-11-09', [[140, 8]])
    expect(personalBests(better, [before])).toEqual([
      { exerciseId: 'bench-press', weight: 140, reps: 8 },
    ])
    expect(personalBests(better, [])).toEqual([])
    expect(personalBests(benchDay('2026-11-09', [[130, 8]]), [before])).toEqual([])
  })
})

describe('sets and storage', () => {
  it('adds and removes sets, keeping done sets and at least one', () => {
    let session = startSession(program, upperA, '2026-11-09', [], monday)
    session = addSet(session, 0)
    expect(session.exercises[0].sets).toHaveLength(5)
    session = toggleSetDone(session, 0, 4, { weight: 135, reps: 8 })
    session = removeSet(session, 0)
    // The open set 4 went, and the done set 5 stayed.
    expect(session.exercises[0].sets.map((set) => set.done)).toEqual([false, false, false, true])
    for (let i = 0; i < 5; i++) session = removeSet(session, 0)
    expect(session.exercises[0].sets).toHaveLength(1)
  })

  it('keeps only the newest unfinished workout and drops damaged ones', () => {
    const open1 = benchDay('2026-11-08', [], false)
    const open2 = { ...benchDay('2026-11-09', [], false), id: 'newer' }
    const done = benchDay('2026-11-05', [[135, 8]])
    const kept = readSessions([open1, done, { junk: true }, open2, null])
    expect(kept.map((session) => session.id)).toEqual([done.id, 'newer'])
    expect(readSessions('not a list')).toEqual([])
  })

  it('rounds converted weights to plates people can load', () => {
    expect(convertWeight(100, 'kg', 'lb')).toBe(220.5)
    expect(convertWeight(225, 'lb', 'kg')).toBe(102)
    expect(convertWeight(45, 'lb', 'lb')).toBe(45)
  })
})
