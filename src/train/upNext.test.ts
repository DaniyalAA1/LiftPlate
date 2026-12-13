import { describe, expect, it } from 'vitest'
import { NO_MY_WORKOUTS, asProgram } from './myWorkouts.ts'
import { DEFAULT_WEEKDAYS, findTemplate, programFromTemplate, type ProgramDay } from './programs.ts'
import type { WorkoutSession } from './sessions.ts'
import { lastWorkout, upNext, workoutChoices } from './upNext.ts'

const plan = programFromTemplate(findTemplate('upper-lower')!, DEFAULT_WEEKDAYS[4])
const [upperA, lowerA, upperB] = plan.days

function done(day: ProgramDay, date: string): WorkoutSession {
  return {
    id: `${day.id}-${date}`,
    date,
    dayId: day.id,
    dayName: day.name,
    unit: 'lb',
    startedAt: `${date}T22:00:00Z`,
    finishedAt: `${date}T23:00:00Z`,
    exercises: [],
  }
}

const myWorkout = (id: string, name: string): ProgramDay => ({
  id,
  name,
  exercises: [{ exerciseId: 'hammer-curl', sets: 3, repMin: 8, repMax: 12, startWeight: null }],
})
const mine = {
  ...asProgram(NO_MY_WORKOUTS, null, 'lb'),
  days: [myWorkout('my-workout:arms', 'Arm day'), myWorkout('my-workout:grip', 'Grip day')],
}

describe('what to do today', () => {
  it('follows the last plan day done, so a missed day is still next', () => {
    // Upper A on Saturday, then a travel day Monday with no workout.
    const sessions = [done(upperA, '2026-11-28')]
    expect(upNext(plan, mine, sessions)?.day.name).toBe(lowerA.name)
    expect(lastWorkout(sessions)?.dayName).toBe('Upper A')
  })

  it('keeps the plan rotation when a saved workout was the last one done', () => {
    const sessions = [
      done(upperA, '2026-11-28'),
      done(lowerA, '2026-11-30'),
      done(mine.days[0], '2026-12-02'),
    ]
    expect(lastWorkout(sessions)?.dayName).toBe('Arm day')
    expect(upNext(plan, mine, sessions)?.day.name).toBe(upperB.name)
  })

  it('rotates saved workouts in list order without a plan', () => {
    expect(upNext(null, mine, [])?.day.name).toBe('Arm day')
    expect(upNext(null, mine, [done(mine.days[0], '2026-12-01')])?.day.name).toBe('Grip day')
    expect(upNext(null, mine, [done(mine.days[1], '2026-12-02')])?.day.name).toBe('Arm day')
    expect(upNext(null, { ...mine, days: [] }, [])).toBeNull()
  })

  it('offers every plan day, then every saved workout', () => {
    const choices = workoutChoices(plan, mine)
    expect(choices.map((choice) => choice.day.name)).toEqual([
      ...plan.days.map((day) => day.name),
      'Arm day',
      'Grip day',
    ])
    expect(choices.at(-1)?.mine).toBe(true)
  })
})
