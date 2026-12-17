import { describe, expect, it } from 'vitest'
import type { Profile } from '../profile/profileTypes.ts'
import {
  NO_SNACK_ROUTINE,
  routineNote,
  snackAllowance,
  snackNote,
  snackToClose,
  type SnackKind,
  type SnackRoutine,
} from './snacks.ts'

const daniyal: SnackRoutine = { frequency: 'once', usual: ['greekYogurt'], feeling: 'works' }

describe('snackAllowance', () => {
  it('sets nothing aside for someone who rarely snacks', () => {
    expect(snackAllowance(NO_SNACK_ROUTINE, 2500)).toBe(0)
  })

  it('sets nothing aside by default: snacks are extra, and meals aim at the whole day', () => {
    // Daniyal, 2026-12-17: "snacks are conditional, not always eaten, meals are always eaten".
    expect(snackAllowance(daniyal, 2500)).toBe(0)
    const structured: SnackRoutine = { frequency: 'few', usual: ['nuts'], feeling: 'structure' }
    expect(snackAllowance(structured, 2500)).toBe(0)
  })

  it('sets aside a typical portion of the usual snack, once a day', () => {
    expect(snackAllowance(daniyal, 2500, 1)).toBe(140)
  })

  it('averages the usual snacks and counts each snack of the day', () => {
    const routine: SnackRoutine = {
      frequency: 'few',
      usual: ['fruit', 'proteinBar'],
      feeling: 'structure',
    }
    expect(snackAllowance(routine, 2500, 2)).toBe(300)
  })

  it('gives someone who has trouble eating enough a real share of the day for snacks', () => {
    const routine: SnackRoutine = { frequency: 'rarely', usual: [], feeling: 'moreFood' }
    expect(snackAllowance(routine, 3200)).toBe(480)
  })
})

describe('snack wording', () => {
  const profile = {
    bodyGoal: 'gainWeight',
    conditions: [],
    snacking: NO_SNACK_ROUTINE,
  } as unknown as Profile

  it('offers easy snacks to someone gaining who faces very large plates', () => {
    expect(snackNote(profile, 0, 1300)).toMatch(/Big plates hard to finish/)
  })

  it('never pushes eating more or less on someone with disordered eating', () => {
    const careful = { ...profile, conditions: ['disorderedEating'] } as Profile
    expect(snackNote(careful, 0, 1300)).toBeNull()
    const routine: SnackRoutine = { frequency: 'once', usual: ['nuts'], feeling: 'moreFood' }
    expect(routineNote(routine, 400, ['disorderedEating'])).not.toMatch(/Easy ideas/)
    expect(routineNote(routine, 400, [])).toMatch(/Easy ideas/)
  })

  it('never tells anyone to snack less', () => {
    for (const feeling of ['works', 'structure', 'moreFood'] as const) {
      const note = routineNote({ ...daniyal, feeling }, 140, [])
      expect(note).not.toMatch(/less|cut|reduce|too much/i)
    }
  })
})

describe('snackToClose', () => {
  // Daniyal's routine (2026-12-17): a Greek yogurt, a protein bar, or something else.
  const student = {
    conditions: [],
    snacking: {
      frequency: 'once',
      usual: ['greekYogurt', 'proteinBar', 'other'],
      feeling: 'works',
    } satisfies SnackRoutine,
  }

  it('suggests nothing when the meals reach protein and calories', () => {
    expect(snackToClose(student, { proteinGrams: 3, calories: 120 }, 2690)).toBeNull()
  })

  it('closes a protein gap with the fewest calories', () => {
    // Thursday 12-17: 178 of 193 g. One yogurt (13 g) falls short; one bar (20 g) closes it.
    const snack = snackToClose(student, { proteinGrams: 15, calories: 0 }, 2690)!
    expect(snack.kind).toBe('proteinBar')
    expect(snack.count).toBe(1)
    expect(snack.text).toBe(
      'Meals alone leave protein 15 g short. A protein bar (20 g protein, 200 cal) closes it.',
    )
  })

  it('says how much a snack gets when even two cannot close the gap', () => {
    // Tuesday 12-15, whose menu has almost no lean protein.
    const snack = snackToClose(student, { proteinGrams: 60, calories: 300 }, 2690)!
    expect(snack.text).toMatch(/2 protein bars \(40 g protein, 400 cal\) gets 40 g of it\.$/)
  })

  it('offers a protein snack even when the usual ones have little protein', () => {
    const chips = { ...student, snacking: { ...student.snacking, usual: ['chips'] as SnackKind[] } }
    const snack = snackToClose(chips, { proteinGrams: 10, calories: 0 }, 2690)!
    expect(snack.text).toMatch(/A Greek yogurt \(13 g protein, 140 cal\) closes it\.$/)
  })

  it('closes a day short only of calories', () => {
    const snack = snackToClose(student, { proteinGrams: 0, calories: 400 }, 2690)!
    expect(snack.text).toMatch(/^Meals alone leave you 400 calories short\./)
    expect(snack.calories).toBeGreaterThanOrEqual(400)
  })

  it('never pushes a student with disordered eating to eat more', () => {
    const careful = { ...student, conditions: ['disorderedEating' as const] }
    expect(snackToClose(careful, { proteinGrams: 30, calories: 500 }, 2690)).toBeNull()
  })
})
