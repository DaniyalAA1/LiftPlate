import { describe, expect, it } from 'vitest'
import { testProfile } from '../tracker/testFixtures.ts'
import { addDays } from '../tracker/weekReport.ts'
import {
  checkWeight,
  currentTrendKg,
  describeWeighIn,
  formatTime,
  formatWeeklyChange,
  formatWeight,
  logWeight,
  mergeWeightLogs,
  readWeightLog,
  typedWeightKg,
  weeklyChange,
  weightTrend,
  type WeightEntry,
} from './weightLog.ts'

const TODAY = '2026-12-17'

/** A weigh-in every day for `days` days up to today, changing `kgPerWeek`, with a wobble. */
function steadyLog(startKg: number, kgPerWeek: number, days: number): WeightEntry[] {
  return Array.from({ length: days }, (_, index) => ({
    date: addDays(TODAY, index - days + 1),
    // Water and salt: alternate days half a kilogram up and down.
    kg: startKg + (kgPerWeek / 7) * index + (index % 2 === 0 ? 0.5 : -0.5),
  }))
}

function known(entries: WeightEntry[]) {
  const change = weeklyChange(entries, TODAY)
  if (change.kind !== 'known') throw new Error('expected a known change')
  return change
}

describe('the weight log', () => {
  it('keeps one weigh-in a day, oldest first, and logging a day again replaces it', () => {
    let log = logWeight([], '2026-12-17', 80)
    log = logWeight(log, '2026-12-15', 81)
    log = logWeight(log, '2026-12-17', 79.5)
    expect(log).toEqual([
      { date: '2026-12-15', kg: 81 },
      { date: '2026-12-17', kg: 79.5 },
    ])
  })

  it('drops damaged weigh-ins from storage', () => {
    expect(
      readWeightLog([
        { date: '2026-12-15', kg: 95 },
        { date: 'yesterday', kg: 95 },
        { date: '2026-12-16', kg: 5 },
        { date: '2026-12-16', kg: '95' },
      ]),
    ).toEqual([{ date: '2026-12-15', kg: 95 }])
    expect(readWeightLog('not a list')).toEqual([])
  })

  it("keeps the account's weigh-in when both have the same day", () => {
    expect(
      mergeWeightLogs(
        [
          { date: '2026-12-14', kg: 90 },
          { date: '2026-12-15', kg: 91 },
        ],
        [{ date: '2026-12-15', kg: 95 }],
      ),
    ).toEqual([
      { date: '2026-12-14', kg: 90 },
      { date: '2026-12-15', kg: 95 },
    ])
  })

  it('reads pounds or kilograms as typed', () => {
    expect(typedWeightKg('180', 'imperial')).toBeCloseTo(81.65, 2)
    expect(typedWeightKg('81.6', 'metric')).toBe(81.6)
    expect(typedWeightKg('', 'imperial')).toBeNull()
    expect(typedWeightKg('heavy', 'imperial')).toBeNull()
    expect(formatWeight(81.65, 'imperial')).toBe('180.0 lb')
    expect(formatWeeklyChange(-0.2, 'imperial')).toBe('−0.4 lb a week')
    expect(formatWeeklyChange(0.1, 'metric')).toBe('+0.1 kg a week')
  })
})

describe('the trend', () => {
  it('moves only a little after one heavy morning', () => {
    const log = [
      { date: '2026-12-14', kg: 80 },
      { date: '2026-12-15', kg: 80 },
      { date: '2026-12-16', kg: 82 },
    ]
    expect(currentTrendKg(log)).toBeCloseTo(80.2, 5)
  })

  it('counts missed days as time, catching up more after a gap', () => {
    const daily = weightTrend([
      { date: '2026-12-01', kg: 80 },
      { date: '2026-12-02', kg: 81 },
    ])
    const weekLater = weightTrend([
      { date: '2026-12-01', kg: 80 },
      { date: '2026-12-08', kg: 81 },
    ])
    expect(daily[1].trendKg).toBeCloseTo(80.1, 5)
    expect(weekLater[1].trendKg).toBeGreaterThan(80.5)
  })
})

describe('time and conditions', () => {
  it('keeps a weigh-in’s time and whether it was on an empty stomach, dropping damaged ones', () => {
    const log = logWeight([], '2026-12-17', 80, { time: '07:42', emptyStomach: true })
    expect(log).toEqual([{ date: '2026-12-17', kg: 80, time: '07:42', emptyStomach: true }])
    expect(
      readWeightLog([{ date: '2026-12-17', kg: 80, time: '7 am', emptyStomach: 'yes' }]),
    ).toEqual([{ date: '2026-12-17', kg: 80 }])
  })

  it('reads times the way a phone shows them', () => {
    expect(formatTime('07:42')).toBe('7:42 am')
    expect(formatTime('00:05')).toBe('12:05 am')
    expect(formatTime('12:30')).toBe('12:30 pm')
    expect(formatTime('19:00')).toBe('7:00 pm')
    expect(describeWeighIn({ date: '2026-12-17', kg: 80, time: '07:42', emptyStomach: true })).toBe(
      '7:42 am, empty stomach',
    )
    expect(describeWeighIn({ date: '2026-12-17', kg: 80, emptyStomach: false })).toBe(
      'after eating or drinking',
    )
    expect(describeWeighIn({ date: '2026-12-17', kg: 80 })).toBeNull()
  })

  it('leaves a weigh-in after eating out of the trend and the weekly change', () => {
    const log = [
      { date: '2026-12-14', kg: 80, emptyStomach: true },
      { date: '2026-12-15', kg: 83, emptyStomach: false },
    ]
    const trend = weightTrend(log)
    expect(trend[1]).toMatchObject({ counted: false, trendKg: 80 })
    expect(currentTrendKg(log)).toBe(80)
    expect(currentTrendKg([{ date: '2026-12-15', kg: 83, emptyStomach: false }])).toBeNull()

    const steady = steadyLog(80, 0, 28)
    const withMeals = steady.map((entry, index) =>
      index % 3 === 0 ? { ...entry, kg: entry.kg + 2, emptyStomach: false } : entry,
    )
    expect(known(withMeals).kgPerWeek).toBeCloseTo(
      known(steady.filter((_, index) => index % 3 !== 0)).kgPerWeek,
      5,
    )
  })
})

describe('the weekly change', () => {
  it('waits for enough weigh-ins over enough days', () => {
    expect(weeklyChange(steadyLog(80, 0, 3), TODAY)).toEqual({
      kind: 'notEnough',
      weighIns: 3,
      spanDays: 2,
    })
    expect(weeklyChange(steadyLog(80, 0, 8), TODAY).kind).toBe('notEnough')
    expect(weeklyChange(steadyLog(80, 0, 11), TODAY).kind).toBe('known')
  })

  it('sees through daily swings to the real rate', () => {
    expect(known(steadyLog(80, -0.5, 28)).kgPerWeek).toBeCloseTo(-0.5, 1)
    expect(known(steadyLog(80, 0, 28)).kgPerWeek).toBeCloseTo(0, 1)
  })

  it('uses only the last four weeks', () => {
    const oldLoss = steadyLog(100, -1, 60).map((entry) =>
      entry.date < addDays(TODAY, -27) ? entry : { ...entry, kg: 92 },
    )
    expect(known(oldLoss).kgPerWeek).toBeCloseTo(0, 1)
  })
})

describe('checking the weight against the goal', () => {
  const recomp = { ...testProfile, bodyGoal: 'recomp' as const }

  it('calls a recomp on track while it loses at its pace, a pound a week', () => {
    const check = checkWeight(recomp, known(steadyLog(80, -0.45, 28)))
    expect(check.status).toBe('onTrack')
    expect(check.goalKgPerWeek).toBeCloseTo(-0.45, 5)
    expect(check.calorieChange).toBe(0)
    expect(check.suggestMaintenance).toBe(false)
    expect(check.targetKgPerWeek).toBeNull()
  })

  it('says a recomp holding steady is eating more than its pace needs', () => {
    const check = checkWeight(recomp, known(steadyLog(80, 0, 28)))
    expect(check.status).toBe('eatingTooMuch')
    // A pound a week is about 500 calories a day; the made-up swings move the fit a little.
    expect(check.calorieChange).toBeGreaterThanOrEqual(-500)
    expect(check.calorieChange).toBeLessThanOrEqual(-450)
  })

  it('says a recomp losing two pounds a week is eating too little', () => {
    const check = checkWeight(recomp, known(steadyLog(80, -0.9, 28)))
    expect(check.status).toBe('eatingTooLittle')
    expect(check.calorieChange).toBe(500)
  })

  it('says gaining faster than the goal is eating too much', () => {
    const bulk = { ...testProfile, bodyGoal: 'buildMuscle' as const, paceKgPerWeek: 0.25 }
    const check = checkWeight(bulk, known(steadyLog(80, 0.75, 28)))
    expect(check.status).toBe('eatingTooMuch')
    expect(check.calorieChange).toBeLessThan(0)
  })

  it('works out maintenance from logged food when there is enough of it', () => {
    const change = known(steadyLog(80, -1, 28))
    const fromFood = checkWeight(recomp, change, Array(10).fill(2400))
    expect(fromFood.fromLoggedFood).toBe(true)
    // 2,400 eaten while losing about 1,100 a day: maintenance near 3,500.
    expect(fromFood.estimatedMaintenance).toBeGreaterThanOrEqual(3450)
    expect(fromFood.estimatedMaintenance).toBeLessThanOrEqual(3550)
    expect(fromFood.suggestMaintenance).toBe(true)
    expect(checkWeight(recomp, change, Array(3).fill(2400)).fromLoggedFood).toBe(false)
  })
})
