import { describe, expect, it } from 'vitest'
import type { Profile } from '../profile/profileTypes.ts'
import {
  NO_SNACK_ROUTINE,
  routineNote,
  snackAllowance,
  snackNote,
  type SnackRoutine,
} from './snacks.ts'

const daniyal: SnackRoutine = { frequency: 'once', usual: ['greekYogurt'], feeling: 'works' }

describe('snackAllowance', () => {
  it('sets nothing aside for someone who rarely snacks', () => {
    expect(snackAllowance(NO_SNACK_ROUTINE, 2500)).toBe(0)
  })

  it('sets aside a typical portion of the usual snack, once a day', () => {
    expect(snackAllowance(daniyal, 2500)).toBe(140)
  })

  it('averages the usual snacks and counts each snack of the day', () => {
    const routine: SnackRoutine = {
      frequency: 'few',
      usual: ['fruit', 'proteinBar'],
      feeling: 'structure',
    }
    expect(snackAllowance(routine, 2500)).toBe(300)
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
