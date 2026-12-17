import { describe, expect, it } from 'vitest'
import { learnLikes } from '../likes/learning.ts'
import { NO_LIKES, type LikesData } from '../likes/likesStorage.ts'
import type { HallDayMenu, MenuItem } from '../menuTypes.ts'
import { food, loggedMeal, testProfile } from '../tracker/testFixtures.ts'
import { mainOf, planWeek, type WeekPlanDay, type WeekPlanInput } from './weekPlan.ts'

let nextId = 1
function dish(name: string, category: string, calories: number, protein: number): MenuItem {
  return {
    id: nextId++,
    name,
    category,
    servingSize: '1 Each',
    traits: [],
    nutrition: {
      calories,
      proteinGrams: protein,
      fiberGrams: 5,
      sugarGrams: 2,
      sodiumMilligrams: 150,
      totalFatGrams: 8,
      saturatedFatGrams: 1,
      carbGrams: 30,
      servingGrams: 100,
    },
  }
}

/** The same dishes every day, so any variety comes from the planner. */
function menuOn(date: string, mealNames = ['Lunch', 'Dinner']): HallDayMenu {
  return {
    hall: 'ISR',
    date,
    gatheredAt: `${date}T11:00:00Z`,
    meals: mealNames.map((name) => ({
      name,
      stations: [
        {
          name: 'Grillworks',
          items: [
            dish('Grilled Chicken', 'Entrees', 250, 40),
            dish('Baked Cod', 'Entrees', 250, 39),
            dish('Roast Turkey', 'Entrees', 250, 38),
            dish('Steak', 'Entrees', 250, 41),
            dish('Broccoli', 'Vegetables', 80, 5),
            dish('Brown Rice', 'Starches', 200, 5),
          ],
        },
      ],
    })),
    selfServeBars: [],
  }
}

function plan(changes: Partial<WeekPlanInput> = {}): WeekPlanDay[] {
  return planWeek({
    menuFor: (_hall, date) => menuOn(date),
    hallId: 'isr',
    today: '2026-12-14',
    nowMinutes: 8 * 60,
    profile: testProfile,
    likesData: NO_LIKES,
    likesModel: learnLikes([]),
    foods: [],
    workouts: [],
    choices: {},
    ...changes,
  })
}

const meal = (days: WeekPlanDay[], day: number, name: string) =>
  days[day].meals.find((entry) => entry.mealName === name)!
const mains = (days: WeekPlanDay[]) =>
  days.flatMap((day) =>
    day.meals.flatMap((entry) => (entry.status === 'planned' ? [mainOf(entry.plate)] : [])),
  )

describe('planWeek', () => {
  it('plans each usual meal for seven days, without the same main two meals in a row', () => {
    const days = plan()
    expect(days.map((day) => day.date)).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ])
    const planned = mains(days)
    expect(planned).toHaveLength(14)
    for (let index = 1; index < planned.length; index += 1)
      expect(planned[index]).not.toBe(planned[index - 1])
  })

  it("keeps the week's red meat within the profile's limit, counting what was eaten", () => {
    const likesData: LikesData = {
      ...NO_LIKES,
      meals: [
        {
          ...loggedMeal('Lunch', 700, '2026-12-14'),
          dishes: [{ name: 'Burger', stationName: 'Grillworks', meat: 'red' }],
        },
      ],
    }
    const days = plan({ likesData })
    const count = days.reduce((sum, day) => sum + day.redMeatMeals, 0)
    expect(count).toBeGreaterThan(1)
    expect(count).toBeLessThanOrEqual(3)
  })

  it('shows a logged meal as eaten and counts it and the snacks in the day', () => {
    const days = plan({
      likesData: { ...NO_LIKES, meals: [loggedMeal('Lunch', 900, '2026-12-14')] },
      foods: [food(200, '2026-12-14')],
    })
    expect(meal(days, 0, 'Lunch').status).toBe('eaten')
    const dinner = meal(days, 0, 'Dinner')
    if (dinner.status !== 'planned') throw new Error('Dinner should be planned')
    expect(days[0].calories).toBe(1100 + dinner.plate.totals.calories)
  })

  it("adds a logged meal's cholesterol to its day, marked as only part of the day", () => {
    const eggLunch = {
      ...loggedMeal('Lunch', 900, '2026-12-14'),
      more: { cholesterolMilligrams: 370 },
    }
    const days = plan({ likesData: { ...NO_LIKES, meals: [eggLunch] } })
    expect(days[0].more.more?.cholesterolMilligrams).toBe(370)
    // The planned dinner's dishes do not list it, so the day reads "at least".
    expect(days[0].more.moreMissing).toContain('cholesterolMilligrams')
    expect(days[1].more.more).toBeUndefined()
  })

  it('does not plan a meal that is already over today', () => {
    const days = plan({ nowMinutes: 17 * 60 })
    expect(meal(days, 0, 'Lunch').status).toBe('over')
    expect(meal(days, 0, 'Dinner').status).toBe('planned')
    expect(meal(days, 1, 'Lunch').status).toBe('planned')
    expect(days[0].complete).toBe(false)
  })

  it('uses the posted hours to decide that a meal is over', () => {
    const menuFor = (_hall: string, date: string): HallDayMenu => ({
      ...menuOn(date),
      hours: [{ meal: 'Lunch', start: '10:30', end: '15:00' }],
    })
    expect(meal(plan({ menuFor, nowMinutes: 14.5 * 60 }), 0, 'Lunch').status).toBe('planned')
    expect(meal(plan({ menuFor, nowMinutes: 15 * 60 }), 0, 'Lunch').status).toBe('over')
  })

  it('says why a meal has no plate: not posted, or not served', () => {
    const days = plan({
      menuFor: (_hall, date) =>
        date === '2026-12-15' ? null : menuOn(date, date === '2026-12-16' ? ['Lunch'] : undefined),
    })
    expect(meal(days, 1, 'Lunch').status).toBe('noMenu')
    expect(meal(days, 2, 'Dinner').status).toBe('notServed')
    expect(days[2].complete).toBe(false)
  })

  it("follows the student's changes: another plate, another hall, or not eating there", () => {
    const halls: string[] = []
    const days = plan({
      menuFor: (hall, date) => {
        halls.push(hall)
        return menuOn(date)
      },
      choices: {
        '2026-12-14 Lunch': { main: 'Baked Cod' },
        '2026-12-14 Dinner': { hallId: 'ike' },
        '2026-12-15 Lunch': { skip: true },
      },
    })
    const lunch = meal(days, 0, 'Lunch')
    if (lunch.status !== 'planned') throw new Error('Lunch should be planned')
    expect(mainOf(lunch.plate)).toBe('Baked Cod')
    expect(meal(days, 0, 'Dinner')).toMatchObject({ status: 'planned', hallId: 'ike' })
    expect(halls.filter((hall) => hall === 'ike')).toHaveLength(1)
    expect(meal(days, 1, 'Lunch').status).toBe('skipped')
    expect(days[1].complete).toBe(false)
  })

  it('falls back to the suggested plate when the picked dish left the menu', () => {
    const days = plan({ choices: { '2026-12-14 Lunch': { main: 'Salmon' } } })
    expect(meal(days, 0, 'Lunch').status).toBe('planned')
  })
})
