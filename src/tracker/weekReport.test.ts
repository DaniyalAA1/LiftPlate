import { describe, expect, it } from 'vitest'
import { calculateTargets } from '../profile/targets.ts'
import { food, loggedMeal, testProfile } from './testFixtures.ts'
import {
  caloriesAsWeight,
  weekDates,
  weekNutrients,
  weekReport,
  weekVerdict,
} from './weekReport.ts'

// Wednesday, November 11, 2026.
const today = '2026-11-11'
const targets = calculateTargets(testProfile)
const share = targets.calories / 2

/** Lunch and dinner on a day, adding up to the target plus `extra`. */
function dayOfMeals(day: string, extra = 0) {
  return [loggedMeal('Lunch', share + extra, day), loggedMeal('Dinner', share, day)]
}

function report(loggedMeals = dayOfMeals('2026-11-09'), foods = [food(0, '2026-11-01')]) {
  return weekReport(testProfile, today, today, { loggedMeals, foods, workouts: [] })
}

describe('the week', () => {
  it('runs Monday to Sunday', () => {
    expect(weekDates(today)).toEqual([
      '2026-11-09',
      '2026-11-10',
      '2026-11-11',
      '2026-11-12',
      '2026-11-13',
      '2026-11-14',
      '2026-11-15',
    ])
  })

  it('reaches the goal deficit when every finished day hits its target', () => {
    const result = report([...dayOfMeals('2026-11-09'), ...dayOfMeals('2026-11-10')])
    expect(result.countedDays).toBe(2)
    expect(result.goalDeficit).toBeCloseTo(2 * (targets.maintenanceCalories - targets.calories))
    expect(result.deficit).toBeCloseTo(result.goalDeficit)
    expect(weekVerdict(result)).toBe('onTarget')
  })

  it('shows a smaller deficit after eating 500 over', () => {
    const result = report([...dayOfMeals('2026-11-09', 500), ...dayOfMeals('2026-11-10')])
    expect(result.deficit).toBeCloseTo(result.goalDeficit - 500)
    expect(weekVerdict(result)).toBe('over')
  })

  it('does not count today or a day with nothing logged', () => {
    const result = report([...dayOfMeals('2026-11-09'), ...dayOfMeals(today, 900)], [])
    expect(result.countedDays).toBe(1)
    const days = Object.fromEntries(result.days.map((day) => [day.date, day]))
    expect(days['2026-11-10'].logged).toBe(false)
    expect(days[today]).toMatchObject({ when: 'today', logged: true })
    expect(days[today].eaten).toBeCloseTo(targets.calories + 900)
    expect(days['2026-11-12'].when).toBe('future')
  })

  it('adds snacks to the day they were eaten', () => {
    const result = report(dayOfMeals('2026-11-09'), [food(300, '2026-11-09')])
    expect(result.days[0].eaten).toBeCloseTo(targets.calories + 300)
    expect(weekVerdict(result)).toBe('over')
  })

  it('turns 3,500 calories into a pound', () => {
    expect(caloriesAsWeight(3500, 'imperial')).toBe('1.0 lb')
    expect(caloriesAsWeight(-7700, 'metric')).toBe('1.0 kg')
  })
})

describe("the week's nutrients", () => {
  const nutrients = {
    proteinGrams: 80,
    carbGrams: 120,
    fatGrams: 30,
    fiberGrams: 15,
    sugarGrams: 10,
    saturatedFatGrams: 6,
    sodiumMilligrams: 900,
  }

  it('averages finished days only, and counts days with calories-only entries', () => {
    const withNutrients = (meal: ReturnType<typeof loggedMeal>) => ({ ...meal, nutrients })
    const monday = dayOfMeals('2026-11-09').map(withNutrients)
    const tuesday = [withNutrients(loggedMeal('Lunch', share, '2026-11-10'))]
    // Today's lunch is not counted until the day is over.
    const todayLunch = [withNutrients(loggedMeal('Lunch', share, today))]
    const week = weekNutrients(
      weekReport(testProfile, today, today, {
        loggedMeals: [...monday, ...tuesday, ...todayLunch],
        foods: [food(300, '2026-11-10')],
        workouts: [],
      }),
    )
    expect(week.days).toBe(2)
    expect(week.perDay.proteinGrams).toBe((160 + 80) / 2)
    expect(week.perDay.sodiumMilligrams).toBe((1800 + 900) / 2)
    expect(week.daysMissingDetails).toBe(1)
  })
})
