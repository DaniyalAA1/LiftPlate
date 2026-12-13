import { describe, expect, it } from 'vitest'
import { weekStart } from '../plan/redMeat.ts'
import {
  addWorkout,
  EMPTY_WORKOUT_FORM,
  estimateCalories,
  readWorkoutForm,
  readWorkouts,
  recentWorkouts,
  weekSummary,
  workoutBonus,
  type NewWorkout,
} from './workouts.ts'

const run: NewWorkout = {
  date: '2026-11-07',
  activity: 'running',
  minutes: 30,
  intensity: 'moderate',
  calories: 300,
  caloriesFromDevice: false,
}

describe('workouts', () => {
  it('estimates calories beyond resting from the Compendium METs', () => {
    // Running at 6 mph is 9.8 METs: (9.8 − 1) × 77 kg × 0.5 h.
    expect(estimateCalories('running', 'moderate', 30, 77)).toBe(339)
    // An hour of hard lifting is 6 METs: 5 × 77.
    expect(estimateCalories('lifting', 'hard', 60, 77)).toBe(385)
  })

  it('reads the form, preferring the watch’s calories when given', () => {
    const values = { ...EMPTY_WORKOUT_FORM, activity: 'running' as const, minutes: '30' }
    expect(readWorkoutForm(values, '2026-11-07', 77)).toEqual({
      workout: { ...run, calories: 339 },
    })
    expect(readWorkoutForm({ ...values, deviceCalories: '410' }, '2026-11-07', 77)).toEqual({
      workout: { ...run, calories: 410, caloriesFromDevice: true },
    })
    expect(readWorkoutForm({ ...values, minutes: '' }, '2026-11-07', 77)).toEqual({
      error: 'Enter how many minutes you worked out.',
    })
    expect('error' in readWorkoutForm({ ...values, minutes: '900' }, '2026-11-07', 77)).toBe(true)
    expect('error' in readWorkoutForm({ ...values, deviceCalories: '-5' }, '2026-11-07', 77)).toBe(
      true,
    )
  })

  it('adds back the share the profile chose', () => {
    const entries = addWorkout([], run, new Date('2026-11-07T15:00:00Z'))
    expect(workoutBonus(entries, '2026-11-07', 'half')).toEqual({ burned: 300, added: 150 })
    expect(workoutBonus(entries, '2026-11-07', 'all').added).toBe(300)
    expect(workoutBonus(entries, '2026-11-07', 'trackOnly').added).toBe(0)
    expect(workoutBonus(entries, '2026-11-08', 'all').added).toBe(0)
  })

  it('sums the week and offers recent workouts once each', () => {
    let entries = addWorkout([], run, new Date('2026-11-02T15:00:00Z'))
    entries = addWorkout(entries, { ...run, date: '2026-11-04' }, new Date('2026-11-04T15:00:00Z'))
    // The next Monday starts a new week.
    entries = addWorkout(entries, { ...run, date: '2026-11-09' }, new Date('2026-11-09T15:00:00Z'))
    expect(weekSummary(entries, weekStart('2026-11-07'), weekStart)).toEqual({
      workouts: 2,
      minutes: 60,
      calories: 600,
    })
    expect(recentWorkouts(entries)).toHaveLength(1)
  })

  it('rejects a workout that would round to zero minutes, which storage would drop', () => {
    const values = { ...EMPTY_WORKOUT_FORM, minutes: '0.4' }
    expect(readWorkoutForm(values, '2026-11-07', 77)).toEqual({ error: 'Enter at least 1 minute.' })
    const kept = readWorkoutForm({ ...values, minutes: '0.6' }, '2026-11-07', 77)
    expect(
      'workout' in kept && readWorkouts(addWorkout([], kept.workout, new Date())),
    ).toHaveLength(1)
  })

  it('gives two workouts logged in the same millisecond different ids', () => {
    const now = new Date('2026-11-07T18:00:00Z')
    const twice = addWorkout(addWorkout([], run, now), run, now)
    expect(new Set(twice.map((entry) => entry.id)).size).toBe(2)
  })

  it('drops damaged entries from storage', () => {
    const entries = addWorkout([], run, new Date('2026-11-07T15:00:00Z'))
    expect(readWorkouts([...entries, { ...entries[0], minutes: -1 }, 'junk'])).toEqual(entries)
    expect(readWorkouts(null)).toEqual([])
  })
})
