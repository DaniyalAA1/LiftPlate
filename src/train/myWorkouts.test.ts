import { describe, expect, it } from 'vitest'
import {
  asProgram,
  createWorkout,
  deleteWorkout,
  fromProgram,
  mergeMyWorkouts,
  NO_MY_WORKOUTS,
  readMyWorkouts,
  type MyWorkouts,
} from './myWorkouts.ts'
import { addCustomExercise, addExercise, setStartWeight } from './programEditing.ts'
import { programFromTemplate, TEMPLATES } from './programs.ts'
import {
  describeSet,
  heaviestSet,
  lighterLastTime,
  nextDay,
  readSessions,
  startSession,
  type LoggedSet,
  type WorkoutSession,
} from './sessions.ts'

const now = new Date('2026-11-30T18:00:00Z')

function build(name: string, at = now): MyWorkouts {
  const created = createWorkout(asProgram(NO_MY_WORKOUTS, null, 'lb'), name, at)
  if ('error' in created) throw new Error(created.error)
  const withCurl = addExercise(created.program, created.workoutId, 'db-curl')
  return fromProgram(setStartWeight(withCurl, 'db-curl', 100))
}

function session(
  date: string,
  sets: LoggedSet[],
  change: Partial<WorkoutSession> = {},
): WorkoutSession {
  return {
    id: `session-${date}`,
    date,
    dayId: 'my-workout:1',
    dayName: 'Arm day',
    unit: 'lb',
    startedAt: `${date}T17:00:00Z`,
    finishedAt: `${date}T18:00:00Z`,
    exercises: [{ exerciseId: 'db-curl', repMin: 8, repMax: 12, sets }],
    ...change,
  }
}

describe('saved workouts', () => {
  it('needs a name no other saved workout has', () => {
    const program = asProgram(build('Arm day'), null, 'lb')
    expect(createWorkout(program, '  ', now)).toHaveProperty('error')
    expect(createWorkout(program, 'arm DAY', now)).toHaveProperty('error')
    expect(createWorkout(program, 'Leg day', now)).toHaveProperty('workoutId')
  })

  it('come back the same from storage, and drop what makes no sense', () => {
    const saved = build('Arm day')
    expect(readMyWorkouts(JSON.parse(JSON.stringify(saved)))).toEqual(saved)
    expect(readMyWorkouts('nonsense')).toEqual(NO_MY_WORKOUTS)
    const broken = { ...saved, workouts: [...saved.workouts, { id: 'upper-a', name: 'A' }, null] }
    expect(readMyWorkouts(broken).workouts).toEqual(saved.workouts)
  })

  it('keeps more than the 7 days a plan can hold', () => {
    let program = asProgram(NO_MY_WORKOUTS, null, 'lb')
    for (let count = 1; count <= 9; count++) {
      const created = createWorkout(program, `Workout ${count}`, now)
      if ('error' in created) throw new Error(created.error)
      program = created.program
    }
    const read = readMyWorkouts(JSON.parse(JSON.stringify(fromProgram(program))))
    expect(new Set(read.workouts.map((workout) => workout.id)).size).toBe(9)
  })

  it('shows starting weights in the plan’s unit', () => {
    const inKg = asProgram(build('Arm day'), null, 'kg')
    expect(inKg.days[0].exercises[0].startWeight).toBe(45.25)
  })

  it('keeps an exercise the student added to a plan that is later replaced', () => {
    const plan = programFromTemplate(TEMPLATES[0], [0])
    const added = addCustomExercise(plan, 'Cable kickback', 'triceps')
    if ('error' in added) throw new Error(added.error)
    const saved = build('Arm day')
    const edited = addExercise(
      asProgram(saved, added.program, 'lb'),
      saved.workouts[0].id,
      added.exerciseId,
    )
    const reread = readMyWorkouts(JSON.parse(JSON.stringify(fromProgram(edited))))
    expect(reread.workouts[0].exercises.map((each) => each.exerciseId)).toContain(added.exerciseId)
  })

  it('does not change which plan day comes next', () => {
    const plan = programFromTemplate(TEMPLATES[0], [0])
    const saved = asProgram(build('Arm day'), plan, 'lb')
    const done = {
      ...startSession(saved, saved.days[0], '2026-11-30', [], now),
      finishedAt: now.toISOString(),
    }
    expect(nextDay(plan, [done])).toEqual(nextDay(plan, []))
  })

  it('deletes only the workout asked for', () => {
    const program = asProgram(build('Arm day'), null, 'lb')
    const both = createWorkout(program, 'Leg day', new Date(now.getTime() + 1))
    if ('error' in both) throw new Error(both.error)
    const left = deleteWorkout(both.program, program.days[0].id)
    expect(left.days.map((day) => day.name)).toEqual(['Leg day'])
  })

  it('adds a device’s workouts to the account’s without doubling any', () => {
    const account = build('Arm day')
    const device = build('Leg day', new Date(now.getTime() + 1))
    const merged = mergeMyWorkouts(device, account)
    expect(merged.workouts.map((workout) => workout.name)).toEqual(['Arm day', 'Leg day'])
    expect(mergeMyWorkouts(device, merged)).toEqual(merged)
  })
})

describe('the heaviest set', () => {
  it('counts only done sets in finished workouts, and breaks ties by reps', () => {
    const sessions = [
      session('2026-11-01', [{ weight: 40, reps: 6, done: true }]),
      session('2026-11-08', [
        { weight: 40, reps: 8, done: true },
        { weight: 90, reps: 8, done: false },
      ]),
      session('2026-11-15', [{ weight: 95, reps: 8, done: true }], { finishedAt: null }),
    ]
    expect(heaviestSet('db-curl', sessions, 'lb')).toEqual({
      weight: 40,
      reps: 8,
      date: '2026-11-08',
    })
    expect(heaviestSet('bench-press', sessions, 'lb')).toBeNull()
  })

  it('compares weights logged in different units', () => {
    const sessions = [
      session('2026-11-01', [{ weight: 50, reps: 5, done: true }]),
      session('2026-11-08', [{ weight: 30, reps: 5, done: true }], { unit: 'kg' }),
    ]
    expect(heaviestSet('db-curl', sessions, 'lb')?.weight).toBe(66)
  })

  it('describes sets without a weight by their reps', () => {
    expect(describeSet({ weight: 135, reps: 8 }, 'lb', 'lb')).toBe('135 lb × 8')
    expect(describeSet({ weight: null, reps: 12 }, 'lb', 'lb')).toBe('12 reps')
  })
})

describe('noticing that last time was lighter', () => {
  /** One workout a day, oldest first, each with one set of 9 or the sets given. */
  function history(...workouts: (number | [number, number][])[]): WorkoutSession[] {
    return workouts.map((workout, index) =>
      session(
        `2026-11-${String(index + 1).padStart(2, '0')}`,
        (typeof workout === 'number' ? [[workout, 9] as const] : workout).map(([weight, reps]) => ({
          weight,
          reps,
          done: true,
        })),
      ),
    )
  }
  const check = (sessions: WorkoutSession[], setCount = 1) =>
    lighterLastTime({ exerciseId: 'db-curl', repMin: 8, setCount }, sessions, 'lb')
  /** The same workout, with its exercise marked as lighter on purpose. */
  const onPurpose = (workout: WorkoutSession): WorkoutSession => ({
    ...workout,
    exercises: workout.exercises.map((each) => ({ ...each, lighterOnPurpose: true })),
  })

  it('gives both top sets and the weights to go back to, set by set', () => {
    const drop = check(
      history(
        [
          [125, 8],
          [120, 9],
        ],
        115,
      ),
      2,
    )
    expect(drop?.last).toMatchObject({ weight: 115, reps: 9 })
    expect(drop?.before).toMatchObject({ weight: 125, reps: 8 })
    expect(drop?.weights).toEqual([125, 120])
  })

  it('stays while the lighter weight is repeated, until the earlier one is matched', () => {
    // A bug once hid the note here, because the last two workouts matched.
    expect(check(history(125, 115, 115, 115, 115))?.before.weight).toBe(125)
    expect(check(history(125, 115, 120))?.before.weight).toBe(125)
    expect(check(history(125, 115, 125))).toBeNull()
    expect(check(history(125, 115, 130))).toBeNull()
    expect(check(history(125))).toBeNull()
    expect(check([])).toBeNull()
  })

  it('goes away when lighter was on purpose, unless the weight drops again', () => {
    const [first, second, third, fourth] = history(125, 115, 115, 105)
    expect(check([first, second, onPurpose(third)])).toBeNull()
    expect(check([first, onPurpose(second), third])).toBeNull()
    expect(check([first, onPurpose(second), third, fourth])?.before.weight).toBe(115)
    // Marked, but then heavier after all: the new weight is the one to keep.
    expect(check(history(125, 115, 130, 120).map(onPurpose).slice(0, 3))).toBeNull()
    const raised = history(125, 115, 130, 120)
    expect(check([raised[0], raised[1], onPurpose(raised[2]), raised[3]])?.before.weight).toBe(130)
  })

  it('remembers on purpose after the app is closed and opened again', () => {
    const saved = JSON.stringify(history(125, 115).map(onPurpose))
    expect(check(readSessions(JSON.parse(saved)))).toBeNull()
  })

  it('never sends anyone back to a weight done for fewer reps than their range', () => {
    expect(check(history(125, [[185, 1]], 125))).toBeNull()
    const mixed = history(
      [
        [125, 9],
        [185, 1],
      ],
      115,
    )
    expect(check(mixed, 2)?.weights).toEqual([125, 125])
  })

  it('is not fooled by a warm-up set, sets without a weight, or a change of units', () => {
    expect(
      check(
        history(125, [
          [45, 10],
          [125, 9],
        ]),
      ),
    ).toBeNull()
    const [heavier] = history(125)
    const noWeight = session('2026-11-08', [{ weight: null, reps: 9, done: true }])
    expect(check([heavier, noWeight])).toBeNull()
    const inKilograms = session('2026-11-08', [{ weight: 60, reps: 9, done: true }], { unit: 'kg' })
    expect(check([heavier, inKilograms])).toBeNull()
  })
})
