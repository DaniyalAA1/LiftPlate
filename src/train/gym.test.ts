import { describe, expect, it } from 'vitest'
import { alternatives, findExercise } from './exercises.ts'
import {
  adaptToGym,
  GYM_PRESETS,
  gymIssues,
  markNotAtGym,
  matchingPreset,
  rebuiltForGym,
  restoreForGym,
  restoreAtGym,
  toggleEquipment,
} from './gym.ts'
import { addCustomExercise, addExercise, toggleAvoidJoint } from './programEditing.ts'
import {
  coverage,
  DEFAULT_WEEKDAYS,
  findTemplate,
  programFromTemplate,
  readProgram,
  TEMPLATES,
  type Program,
} from './programs.ts'

const upperLower = () => programFromTemplate(findTemplate('upper-lower')!, DEFAULT_WEEKDAYS[4])
const atGym = (program: Program, presetId: string) => ({
  ...program,
  missingEquipment: GYM_PRESETS.find((preset) => preset.id === presetId)!.missing,
})
const ids = (program: Program, dayIndex: number) =>
  program.days[dayIndex].exercises.map((each) => each.exerciseId)
const totalSets = (program: Program) =>
  program.days.flatMap((day) => day.exercises).reduce((sum, each) => sum + each.sets, 0)

describe('fitting a plan to a gym', () => {
  it('fits every plan to a dumbbell gym with every part of every muscle still trained', () => {
    for (const presetId of ['dumbbells-bar', 'dumbbells'])
      for (const template of TEMPLATES) {
        const before = atGym(programFromTemplate(template, DEFAULT_WEEKDAYS[4]), presetId)
        const { program, changes } = adaptToGym(before)
        const label = `${template.id} at ${presetId}`
        expect([label, gymIssues(program)]).toEqual([label, []])
        expect([label, changes.filter((change) => change.to === null)]).toEqual([label, []])
        expect([label, coverage(program).filter((check) => !check.covered)]).toEqual([label, []])
        // The same sets, moved to exercises the gym has; no day repeats an exercise.
        expect([label, totalSets(program)]).toEqual([label, totalSets(before)])
        for (const day of program.days.keys())
          expect(new Set(ids(program, day)).size).toBe(ids(program, day).length)
      }
  })

  it('swaps each exercise for one that trains the same part of the muscle', () => {
    const { program } = adaptToGym(atGym(upperLower(), 'dumbbells'))
    // Lower A: squat, RDL, leg extension, seated leg curl, calf raise, cable crunch.
    expect(ids(program, 1)).toEqual([
      'walking-lunge',
      'db-romanian-deadlift',
      'reverse-nordic',
      'nordic-curl',
      'single-leg-calf-raise',
      'plank',
    ])
    // A pull-up bar brings back pull-ups for the lats.
    const withBar = adaptToGym(atGym(upperLower(), 'dumbbells-bar')).program
    expect(ids(withBar, 0)).toContain('pull-up')
    expect(ids(program, 0)).toContain('db-pullover')
  })

  it('keeps sets, reps, and a starting weight the plan already has for the new exercise', () => {
    const plan = atGym(upperLower(), 'dumbbells')
    const { program } = adaptToGym(plan)
    expect(program.days[1].exercises[2]).toEqual({
      ...plan.days[1].exercises[2],
      exerciseId: 'reverse-nordic',
      swappedFrom: 'leg-extension',
    })
  })

  it('gives the sets to a close exercise already in the day instead of repeating it', () => {
    const plan = upperLower()
    const day = plan.days[0]
    // Upper A with both dumbbell and cable lateral raises.
    const both = addExercise(plan, day.id, 'lateral-raise')
    const { program, changes } = adaptToGym({ ...both, missingEquipment: ['cable'] })
    const raises = program.days[0].exercises.filter((each) => each.exerciseId === 'lateral-raise')
    expect(raises).toHaveLength(1)
    expect(raises[0].sets).toBe(3 + 3)
    expect(changes).toContainEqual({
      dayName: 'Upper A',
      from: 'Cable lateral raise',
      to: 'more sets of Lateral raise',
    })
  })

  it('says when nothing the gym has fits, and leaves the exercise for the student', () => {
    // Sore knees and no machines: every quad exercise left bends the knee under load.
    const plan = toggleAvoidJoint(atGym(upperLower(), 'dumbbells'), 'knees')
    const { changes } = adaptToGym(plan)
    expect(changes).toContainEqual({ dayName: 'Lower A', from: 'Leg extension', to: null })
  })

  it('leaves a full gym and the student’s own exercises alone', () => {
    const plan = upperLower()
    expect(adaptToGym(plan)).toEqual({ program: plan, changes: [] })
    const result = addCustomExercise(atGym(plan, 'dumbbells'), 'Band pull-apart', 'shoulders')
    if ('error' in result) throw new Error(result.error)
    const withOwn = addExercise(result.program, plan.days[0].id, result.exerciseId)
    expect(ids(adaptToGym(withOwn).program, 0)).toContain(result.exerciseId)
  })
})

describe('marking what a gym has', () => {
  it('toggles equipment and recognizes the presets', () => {
    let plan = upperLower()
    expect(matchingPreset(plan.missingEquipment)?.id).toBe('full')
    for (const equipment of ['machine', 'barbell', 'cable', 'band', 'kettlebell'] as const)
      plan = toggleEquipment(plan, equipment)
    expect(plan.missingEquipment).toEqual(['barbell', 'kettlebell', 'cable', 'machine', 'band'])
    expect(matchingPreset(plan.missingEquipment)?.id).toBe('dumbbells-bar')
    plan = toggleEquipment(plan, 'cable')
    expect(matchingPreset(plan.missingEquipment)).toBeNull()
  })

  it('lists exercises the gym cannot do, with the reason', () => {
    const issues = gymIssues(atGym(upperLower(), 'dumbbells-bar'))
    expect(issues[0]).toMatchObject({ problem: 'needs barbell and rack' })
    expect(issues.map((issue) => issue.planned.exerciseId)).not.toContain('pull-up')
  })

  it('remembers one missing machine, swaps it everywhere, and stops offering it', () => {
    const plan = markNotAtGym(upperLower(), 'seated-leg-curl', 'lying-leg-curl')
    // Lower A and Lower B both had seated leg curls.
    expect(ids(plan, 1)).toContain('lying-leg-curl')
    expect(ids(plan, 3)).toContain('lying-leg-curl')
    expect(gymIssues(plan)).toEqual([])
    expect(alternatives('lying-leg-curl', [], plan).map((each) => each.id)).not.toContain(
      'seated-leg-curl',
    )
    const restored = restoreAtGym(plan, 'seated-leg-curl')
    expect(alternatives('lying-leg-curl', [], restored).map((each) => each.id)).toContain(
      'seated-leg-curl',
    )
  })

  it('keeps the gym through a reload and drops anything damaged', () => {
    const plan = markNotAtGym(atGym(upperLower(), 'dumbbells'), 'leg-press', 'walking-lunge')
    expect(readProgram(JSON.parse(JSON.stringify(plan)))).toMatchObject({
      missingEquipment: ['barbell', 'kettlebell', 'cable', 'machine', 'band', 'bar'],
      notAtGym: ['leg-press'],
    })
    const damaged = readProgram({
      ...plan,
      missingEquipment: ['lasers', 'cable'],
      notAtGym: [3, 'nope'],
    })
    expect(damaged).toMatchObject({ missingEquipment: ['cable'], notAtGym: [] })
    const old = readProgram({ ...plan, missingEquipment: undefined, notAtGym: undefined })
    expect(old).toMatchObject({ missingEquipment: [], notAtGym: [] })
    expect(findExercise('reverse-nordic', [])?.equipment).toBe('bodyweight')
  })
})

describe('kettlebells and bands, added to the gym list on 2026-12-04', () => {
  it('keeps a dumbbells-only gym saved before then without them', () => {
    const { gymListVersion: _, ...before } = upperLower()
    const saved = { ...before, missingEquipment: ['barbell', 'cable', 'machine', 'bar'] }
    expect(readProgram(JSON.parse(JSON.stringify(saved)))?.missingEquipment).toEqual([
      'barbell',
      'kettlebell',
      'cable',
      'machine',
      'band',
      'bar',
    ])
    // Other gyms saved before then are assumed to have them.
    const noCable = { ...before, missingEquipment: ['cable'] }
    expect(readProgram(noCable)?.missingEquipment).toEqual(['cable'])
  })

  it('keeps kettlebells and bands once the student says the gym has them', () => {
    let plan = atGym(upperLower(), 'dumbbells')
    plan = toggleEquipment(toggleEquipment(plan, 'kettlebell'), 'band')
    const reloaded = readProgram(JSON.parse(JSON.stringify(plan)))
    expect(reloaded?.missingEquipment).toEqual(['barbell', 'cable', 'machine', 'bar'])
    expect(readProgram(JSON.parse(JSON.stringify(reloaded)))?.missingEquipment).toEqual([
      'barbell',
      'cable',
      'machine',
      'bar',
    ])
  })
})

describe('going back to a bigger gym', () => {
  it('switches every swap back once the gym has the equipment again', () => {
    const original = upperLower()
    const dumbbells = adaptToGym(atGym(original, 'dumbbells')).program
    const full = { ...dumbbells, missingEquipment: [] }
    const { program, changes } = restoreForGym(full)
    expect(program.days.map((day) => day.exercises.map((each) => each.exerciseId))).toEqual(
      original.days.map((day) => day.exercises.map((each) => each.exerciseId)),
    )
    expect(changes).toContainEqual({
      dayName: 'Lower A',
      from: 'Reverse Nordic',
      to: 'Leg extension',
    })
    expect(restoreForGym(program).changes).toEqual([])
    // Only what the gym has comes back: with a bar, pull-ups return, machines do not.
    const bar = restoreForGym({ ...dumbbells, missingEquipment: ['barbell', 'cable', 'machine'] })
    expect(ids(bar.program, 2)).toContain('pull-up')
    expect(ids(bar.program, 1)).toContain('reverse-nordic')
  })

  it('gives sets taken over back to the exercise they came from', () => {
    const plan = addExercise(upperLower(), upperLower().days[0].id, 'lateral-raise')
    const cableless = adaptToGym({ ...plan, missingEquipment: ['cable'] }).program
    const { program } = restoreForGym({ ...cableless, missingEquipment: [] })
    const sets = (id: string) =>
      program.days[0].exercises.find((each) => each.exerciseId === id)?.sets
    expect([sets('lateral-raise'), sets('cable-lateral-raise')]).toEqual([3, 3])
  })

  it('remembers swaps through a reload, and a manual swap forgets them', () => {
    const dumbbells = adaptToGym(atGym(upperLower(), 'dumbbells')).program
    const reloaded = readProgram(JSON.parse(JSON.stringify(dumbbells)))!
    expect(restoreForGym({ ...reloaded, missingEquipment: [] }).changes.length).toBeGreaterThan(0)
  })

  it('rebuilds a plan whose swaps were never remembered from its template', () => {
    const forgotten = adaptToGym(atGym(upperLower(), 'dumbbells')).program
    const plain = {
      ...forgotten,
      missingEquipment: [],
      days: forgotten.days.map((day) => ({
        ...day,
        exercises: day.exercises.map(({ swappedFrom: _from, borrowed: _sets, ...rest }) => rest),
      })),
    }
    expect(restoreForGym(plain).changes).toEqual([])
    const rebuilt = rebuiltForGym(plain)!
    expect(rebuilt.template.id).toBe('upper-lower')
    expect(ids(rebuilt.program, 1)).toContain('leg-extension')
    expect(rebuiltForGym(rebuilt.program)).toBeNull()
    expect(rebuiltForGym(upperLower())).toBeNull()
  })
})
