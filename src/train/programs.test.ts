import { describe, expect, it } from 'vitest'
import { EXERCISES, MUSCLES } from './exercises.ts'
import {
  addCustomExercise,
  addDay,
  addExercise,
  moveDay,
  removeDay,
  renameDay,
  setStartWeight,
  toggleWeekday,
  updateExercise,
} from './programEditing.ts'
import {
  blankProgram,
  coverage,
  droppedByRefresh,
  newerTemplate,
  refreshFromTemplate,
  TEMPLATES_VERSION,
  DEFAULT_WEEKDAYS,
  findTemplate,
  programFromTemplate,
  readProgram,
  recommendTemplate,
  TEMPLATES,
  weekdayOf,
  weekLayout,
  weeklySets,
} from './programs.ts'

const upperLower = () => programFromTemplate(findTemplate('upper-lower')!, DEFAULT_WEEKDAYS[4])
const setsFor = (program: ReturnType<typeof upperLower>, muscle: string) =>
  weeklySets(program).find((volume) => volume.muscle === muscle)!.sets

describe('training plans', () => {
  it('suggests the split that trains each muscle twice for the days available', () => {
    expect(recommendTemplate(2).id).toBe('full-body-2')
    expect(recommendTemplate(3).id).toBe('full-body')
    expect(recommendTemplate(4).id).toBe('upper-lower')
    expect(recommendTemplate(5).id).toBe('ul-ppl')
    expect(recommendTemplate(6).id).toBe('ppl')
    // Out-of-range answers still get a plan.
    expect(recommendTemplate(0).id).toBe('full-body-2')
    expect(recommendTemplate(12).id).toBe('ppl')
  })

  it('uses only exercises the library has in every template', () => {
    const ids = new Set(EXERCISES.map((exercise) => exercise.id))
    for (const template of TEMPLATES)
      for (const day of template.days)
        for (const exercise of day.exercises) expect(ids.has(exercise.exerciseId)).toBe(true)
  })

  it('lays Upper/Lower over Monday, Tuesday, Thursday, Friday', () => {
    expect(weekLayout(upperLower())).toEqual([
      'Upper A',
      'Lower A',
      null,
      'Upper B',
      'Lower B',
      null,
      null,
    ])
    // Three plan days over two weekdays rotate, so the strip does not name them.
    const fullBody = programFromTemplate(findTemplate('full-body')!, [0, 3])
    expect(weekLayout(fullBody)).toEqual(['Train', null, null, 'Train', null, null, null])
  })

  it('gives each day its own id, even when a template repeats a name', () => {
    const program = programFromTemplate(
      {
        ...findTemplate('ppl')!,
        days: [...findTemplate('ppl')!.days, { name: 'Push', exercises: [] }],
      },
      DEFAULT_WEEKDAYS[4],
    )
    expect(new Set(program.days.map((day) => day.id)).size).toBe(4)
  })

  it('counts weekly sets, half for helping muscles, and doubles PPL on six days', () => {
    // Chest: bench 3 + incline 4 + fly 3, each once a week.
    expect(setsFor(upperLower(), 'chest')).toBe(10)
    const ppl3 = programFromTemplate(findTemplate('ppl')!, DEFAULT_WEEKDAYS[3])
    const ppl6 = programFromTemplate(findTemplate('ppl')!, DEFAULT_WEEKDAYS[6])
    expect(setsFor(ppl6, 'chest')).toBe(setsFor(ppl3, 'chest') * 2)
    // Triceps: 3 overhead + 2 pushdowns, and half of bench 3 and incline 3.
    expect(setsFor(ppl3, 'triceps')).toBe(8)
  })

  it('trains every muscle enough, and none too much, in every suggested plan', () => {
    const big = ['chest', 'shoulders', 'quads', 'hamstrings', 'glutes']
    // Before 2026-12-04 the back was one muscle, and hinges and rear delt work counted toward
    // it. Split into lats and upper back, the 2- and 3-day plans give each one fewer sets.
    const back = ['lats', 'upper-back']
    // Traps, forearms, and the other small muscles get their work from the bigger lifts.
    const small = MUSCLES.filter((muscle) => muscle.small).map((muscle) => muscle.value)
    const arms = ['biceps', 'triceps']
    const problems: string[] = []
    for (const days of [2, 3, 4, 5, 6]) {
      const template = recommendTemplate(days)
      const program = programFromTemplate(template, DEFAULT_WEEKDAYS[days])
      // Two days a week cannot reach 10 sets everywhere in a sensible session; 8 still grows.
      const bigMin = days === 2 ? 8 : 10
      const armMin = days === 2 ? 7 : 8
      const smallMin = days === 2 ? 2 : 4
      const backMin = days === 2 ? 6 : days === 3 ? 7 : 9
      for (const { muscle, sets } of weeklySets(program)) {
        if (small.includes(muscle)) continue
        const min = big.includes(muscle)
          ? bigMin
          : back.includes(muscle)
            ? backMin
            : arms.includes(muscle)
              ? armMin
              : smallMin
        if (sets < min || sets > 24)
          problems.push(`${template.id} on ${days} days: ${muscle} ${sets}`)
      }
    }
    expect(problems).toEqual([])
  })

  it('trains every part of every muscle directly in every plan', () => {
    const gaps = TEMPLATES.flatMap((template) =>
      coverage(programFromTemplate(template, DEFAULT_WEEKDAYS[4]))
        .filter((check) => !check.covered)
        .map((check) => `${template.id}: ${check.label}`),
    )
    expect(gaps).toEqual([])
  })

  it('keeps every muscle at about 10 sets or fewer in one session', () => {
    const heavy: string[] = []
    for (const template of TEMPLATES)
      for (const day of template.days) {
        // One day trained once a week gives that day's sets per muscle.
        const oneDay = programFromTemplate({ ...template, days: [day] }, [0])
        for (const { muscle, sets } of weeklySets(oneDay))
          if (sets > 10) heavy.push(`${template.id} ${day.name}: ${muscle} ${sets}`)
      }
    expect(heavy).toEqual([])
  })

  it('names what a custom plan is missing, and credits the student’s own exercises', () => {
    const blank = blankProgram([0, 2, 4])
    expect(coverage(blank).every((check) => !check.covered)).toBe(true)
    const added = addCustomExercise(blank, 'Sled push', 'quads')
    if ('error' in added) throw new Error(added.error)
    const withSled = addExercise(added.program, 'day-1', added.exerciseId)
    const covered = coverage(withSled).filter((check) => check.covered)
    expect(covered.map((check) => check.id)).toEqual(['quads'])
  })

  it('counts nothing for a plan with no training days', () => {
    const resting = { ...upperLower(), trainingWeekdays: [] }
    expect(weeklySets(resting).every((volume) => volume.sets === 0)).toBe(true)
  })

  it('reads Monday as 0 and Sunday as 6', () => {
    expect(weekdayOf('2026-11-09')).toBe(0)
    expect(weekdayOf('2026-11-08')).toBe(6)
  })

  it('keeps what makes sense from a damaged stored plan', () => {
    expect(readProgram(null)).toBeNull()
    expect(readProgram({ days: [] })).toBeNull()
    const damaged = {
      name: '  ',
      trainingWeekdays: [0, 0, 9, 2.5, 3],
      days: [
        {
          id: 'a',
          name: 'A',
          exercises: [
            { exerciseId: 'bench-press', sets: 3, repMin: 6, repMax: 8 },
            { exerciseId: 'not-an-exercise', sets: 3, repMin: 6, repMax: 8 },
            { exerciseId: 'back-squat', sets: 0, repMin: 6, repMax: 8 },
            { exerciseId: 'deadlift', sets: 3, repMin: 9, repMax: 5 },
          ],
        },
        'junk',
      ],
    }
    expect(readProgram(damaged)).toEqual({
      templateId: 'custom',
      name: 'My plan',
      trainingWeekdays: [0, 3],
      customExercises: [],
      // A plan saved before weights existed loads in pounds with no starting weights.
      weightUnit: 'lb',
      avoidJoints: [],
      missingEquipment: [],
      gymListVersion: 2,
      notAtGym: [],
      // A plan saved before versions existed counts as the first templates.
      templateVersion: 1,
      days: [
        {
          id: 'a',
          name: 'A',
          exercises: [
            { exerciseId: 'bench-press', sets: 3, repMin: 6, repMax: 8, startWeight: null },
          ],
        },
      ],
    })
  })
})

describe('updating to the latest templates', () => {
  it('offers the update only to plans from older templates, once', () => {
    const current = upperLower()
    expect(newerTemplate(current)).toBeNull()
    const old = { ...current, templateVersion: 1, days: current.days.slice(0, 3) }
    expect(newerTemplate(old)?.id).toBe('upper-lower')
    // A plan the student changed on purpose, on the current version, is left alone.
    expect(newerTemplate({ ...current, days: current.days.slice(0, 3) })).toBeNull()
    expect(newerTemplate({ ...blankProgram([0]), templateVersion: 1 })).toBeNull()
  })

  it('keeps the student’s days, units, joints, and starting weights, and names what goes', () => {
    let old = setStartWeight(upperLower(), 'bench-press', 135)
    const added = addCustomExercise(old, 'Preacher curl', 'biceps')
    if ('error' in added) throw new Error(added.error)
    old = addExercise(added.program, old.days[0].id, added.exerciseId)
    old = {
      ...old,
      templateVersion: 1,
      trainingWeekdays: [1, 2, 4, 5],
      weightUnit: 'kg',
      avoidJoints: ['knees'],
    }
    const template = newerTemplate({ ...old, days: old.days })!
    expect(droppedByRefresh(old, template)).toEqual(['Preacher curl'])
    const updated = refreshFromTemplate(old, template)
    expect(updated).toMatchObject({
      trainingWeekdays: [1, 2, 4, 5],
      weightUnit: 'kg',
      avoidJoints: ['knees'],
      templateVersion: TEMPLATES_VERSION,
    })
    expect(updated.days[0].exercises[0]).toMatchObject({
      exerciseId: 'bench-press',
      startWeight: 135,
    })
    expect(newerTemplate(updated)).toBeNull()
  })
})

describe('changing a plan', () => {
  it('keeps sets and reps in bounds and the rep range in order', () => {
    const program = upperLower()
    const dayId = program.days[0].id
    const first = (changed: typeof program) => changed.days[0].exercises[0]
    expect(first(updateExercise(program, dayId, 0, { sets: 0 })).sets).toBe(1)
    expect(first(updateExercise(program, dayId, 0, { sets: 50 })).sets).toBe(10)
    // Bench is 5 to 8: raising the low end to 12 raises the high end with it.
    expect(first(updateExercise(program, dayId, 0, { repMin: 12 }))).toMatchObject({
      repMin: 12,
      repMax: 12,
    })
    // Lowering the high end to 4 brings the low end down.
    expect(first(updateExercise(program, dayId, 0, { repMax: 4 }))).toMatchObject({
      repMin: 4,
      repMax: 4,
    })
    expect(first(updateExercise(program, dayId, 0, { repMin: Number.NaN }))).toMatchObject({
      repMin: 5,
    })
    expect(first(updateExercise(program, dayId, 0, { repMax: 500 })).repMax).toBe(100)
  })

  it('always keeps one day, and names new days uniquely', () => {
    let program = upperLower()
    for (const day of program.days.slice(1)) program = removeDay(program, day.id)
    expect(program.days).toHaveLength(1)
    expect(removeDay(program, program.days[0].id).days).toHaveLength(1)
    program = addDay(addDay(program))
    expect(program.days.map((day) => day.name)).toEqual(['Upper A', 'Day 2', 'Day 3'])
    program = renameDay(program, program.days[1].id, 'Day 3')
    program = addDay(program)
    expect(new Set(program.days.map((day) => day.id)).size).toBe(4)
  })

  it('ignores a blank rename and moves at the ends', () => {
    const program = upperLower()
    expect(renameDay(program, program.days[0].id, '   ').days[0].name).toBe('Upper A')
    expect(moveDay(program, program.days[0].id, -1)).toEqual(program)
    expect(moveDay(program, program.days[0].id, 1).days[0].name).toBe('Lower A')
  })

  it('adds a student’s own exercise once, and it counts toward its muscle', () => {
    const program = upperLower()
    const dayId = program.days[0].id
    expect(addCustomExercise(program, '  ', 'glutes')).toEqual({
      error: 'Give the exercise a name.',
    })
    const added = addCustomExercise(program, 'Cable kickback', 'glutes')
    if ('error' in added) throw new Error(added.error)
    const again = addCustomExercise(added.program, 'cable KICKBACK', 'glutes')
    if ('error' in again) throw new Error(again.error)
    expect(again.program.customExercises).toHaveLength(1)
    const withIt = addExercise(added.program, dayId, added.exerciseId)
    expect(setsFor(withIt, 'glutes')).toBe(setsFor(program, 'glutes') + 3)
    // It survives a save and load.
    expect(readProgram(JSON.parse(JSON.stringify(withIt)))).toEqual(withIt)
  })

  it('toggles training days and keeps them in order', () => {
    const program = toggleWeekday(toggleWeekday(upperLower(), 6), 0)
    expect(program.trainingWeekdays).toEqual([1, 3, 4, 6])
  })
})
