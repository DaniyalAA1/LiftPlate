import { describe, expect, it } from 'vitest'
import type { WorkoutSession } from './sessions.ts'
import { formatMetric, workoutHistory } from './workoutHistory.ts'

function session(
  date: string,
  sets: [weight: number, reps: number, done: boolean][],
  unit: 'lb' | 'kg' = 'lb',
  dayId = 'my-workout:arms',
): WorkoutSession {
  return {
    id: `${dayId}-${date}`,
    date,
    dayId,
    dayName: 'Arm day',
    unit,
    startedAt: `${date}T22:00:00Z`,
    finishedAt: `${date}T22:40:00Z`,
    exercises: [
      {
        exerciseId: 'hammer-curl',
        repMin: 8,
        repMax: 12,
        sets: sets.map(([weight, reps, done]) => ({ weight, reps, done })),
      },
    ],
  }
}

describe('a workout’s history', () => {
  const sessions = [
    session('2026-08-01', [[25, 10, true]]),
    session('2026-11-20', [
      [30, 10, true],
      [30, 8, true],
      [30, 6, false],
    ]),
    session('2026-12-02', [[35, 9, true]]),
    session('2026-12-03', [[100, 10, true]], 'lb', 'my-workout:legs'),
  ]

  it('gives each finished workout, oldest first, counting only sets done', () => {
    const points = workoutHistory('my-workout:arms', sessions, 'lb', 'all', '2026-12-04')
    expect(points.map((point) => point.date)).toEqual(['2026-08-01', '2026-11-20', '2026-12-02'])
    // Two sets done count as 30 minutes at most, however long the workout was left open.
    expect(points[1]).toMatchObject({ volume: 540, reps: 18, minutes: 30 })
  })

  it('keeps only the chosen time range', () => {
    const month = workoutHistory('my-workout:arms', sessions, 'lb', 'month', '2026-12-04')
    expect(month.map((point) => point.date)).toEqual(['2026-11-20', '2026-12-02'])
    const year = workoutHistory('my-workout:arms', sessions, 'lb', 'year', '2026-12-04')
    expect(year).toHaveLength(3)
  })

  it('shows volume in the student’s unit, even for workouts logged in the other', () => {
    const kg = [session('2026-12-01', [[20, 10, true]], 'kg')]
    const [point] = workoutHistory('my-workout:arms', kg, 'lb', 'all', '2026-12-04')
    expect(point.volume).toBe(441)
    expect(formatMetric(4250, 'volume', 'lb')).toBe('4,250 lb')
    expect(formatMetric(1, 'reps', 'lb')).toBe('1 rep')
    expect(formatMetric(52, 'minutes', 'lb')).toBe('52 min')
  })
})
