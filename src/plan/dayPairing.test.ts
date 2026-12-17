import { readFileSync } from 'node:fs'
import { withAddedSugarEstimates } from '../foods/addedSugar.ts'
import type { FoodKindChoices } from '../likes/foodKinds.ts'
import { calculateTargets } from '../profile/targets.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { describe, expect, it } from 'vitest'
import { learnLikes } from '../likes/learning.ts'
import { NO_LIKES } from '../likes/likesStorage.ts'
import type { HallDayMenu, Meal, MenuItem } from '../menuTypes.ts'
import type { FoodEntry } from '../tracker/foodLog.ts'
import { food, testProfile } from '../tracker/testFixtures.ts'
import { dayAheadSlots, pairDay } from './dayPairing.ts'
import { platesForMeal } from './mealPlates.ts'
import { mealBudgetForDay } from '../tracker/dayPlan.ts'
import { totalsOf, type Plate } from './plateBuilder.ts'

const date = '2026-11-11'
let nextId = 1

function dish(name: string, category: string, calories: number, protein: number, sodium: number) {
  const item: MenuItem = {
    id: nextId++,
    name,
    category,
    servingSize: 'Piece',
    traits: [],
    nutrition: {
      calories,
      proteinGrams: protein,
      fiberGrams: 4,
      sugarGrams: 2,
      sodiumMilligrams: sodium,
      totalFatGrams: calories / 40,
      saturatedFatGrams: 1,
      carbGrams: (calories - protein * 4 - (calories / 40) * 9) / 4,
    },
  }
  return item
}

// Each meal has a salty main with more protein and a plain one. Alone, each meal plays safe
// with the plain one; together, the day can afford one salty main and still stay under the
// 2,300 mg sodium cap, but not two.
function meal(name: string): Meal {
  return {
    name,
    stations: [
      {
        name: 'Grillworks',
        items: [
          dish(`${name} Salty Chicken`, 'Entrees', 600, 60, 1500),
          dish(`${name} Plain Chicken`, 'Entrees', 600, 45, 150),
          dish(`${name} Broccoli`, 'Vegetables', 40, 3, 30),
          dish(`${name} Rice`, 'Starches', 200, 4, 5),
        ],
      },
    ],
  }
}

const menu = { meals: [meal('Lunch'), meal('Dinner')] }
const likesModel = learnLikes([])
const plan = (foods: FoodEntry[] = []) =>
  pairDay({
    slots: dayAheadSlots(menu, testProfile, []),
    selfServeBars: [],
    menuDate: date,
    profile: testProfile,
    likesData: NO_LIKES,
    likesModel,
    foods,
    logs: { date, loggedMeals: [], foods, workouts: [] },
    snacksPerDay: 0,
  })
const main = (plate: Plate) => plate.parts.find((part) => part.role === 'main')!.item.name
const sodium = (plates: Plate[]) =>
  plates.reduce((sum, plate) => sum + plate.totals.sodiumMilligrams, 0)

describe('planning the day together', () => {
  it('alone, each meal plays safe with its plain main', () => {
    for (const each of menu.meals) {
      const budget = mealBudgetForDay(testProfile, each.name, {
        date,
        loggedMeals: [],
        foods: [],
        workouts: [],
      }).adjusted.budget
      const { plates } = platesForMeal({
        meal: each,
        selfServeBars: [],
        menuDate: date,
        profile: testProfile,
        budget,
        likesData: NO_LIKES,
        likesModel,
        foods: [],
        toGo: false,
      })
      expect(main(plates[0])).toBe(`${each.name} Plain Chicken`)
    }
  })

  it('together, takes one salty main for more protein, and the day stays under the cap', () => {
    const [lunch, dinner] = plan()
    // The two ways to do it tie; the lunch and dinner tabs must still pick the same day.
    const day = [lunch.plates[0], dinner.plates[0]]
    expect(day.map(main).filter((name) => name.includes('Salty'))).toHaveLength(1)
    expect(sodium(day)).toBeLessThanOrEqual(2300)
  })

  it("names each plate's partner, and the best lunch's partner is the best dinner", () => {
    const [lunch, dinner] = plan()
    expect(lunch.partners.get(lunch.plates[0])).toEqual([
      { mealName: 'Dinner', plate: dinner.plates[0] },
    ])
    expect(dinner.partners.get(dinner.plates[0])).toEqual([
      { mealName: 'Lunch', plate: lunch.plates[0] },
    ])
    // Every lunch option has a dinner that goes with it.
    for (const plate of lunch.plates) expect(lunch.partners.get(plate)).toHaveLength(1)
  })

  it('plans around a snack already eaten: after salty ramen, neither meal is salty', () => {
    const ramen: FoodEntry = {
      ...food(380, date),
      name: 'Instant ramen',
      proteinGrams: 9,
      carbGrams: 52,
      fatGrams: 14,
      sodiumMilligrams: 1100,
    }
    const [lunch, dinner] = plan([ramen])
    expect([lunch.plates[0], dinner.plates[0]].map(main)).toEqual([
      'Lunch Plain Chicken',
      'Dinner Plain Chicken',
    ])
  })

  it('does not plan a main already eaten in a logged meal today', () => {
    const lunchEaten = {
      id: `${date}-Lunch`,
      date,
      mealName: 'Lunch',
      loggedAt: `${date}T12:00:00Z`,
      dishes: [{ name: 'Dinner Plain Chicken', stationName: 'Grillworks' }],
      calories: 600,
      status: 'rated' as const,
    }
    const logs = { date, loggedMeals: [lunchEaten], foods: [], workouts: [] }
    const [dinner] = pairDay({
      slots: dayAheadSlots(menu, testProfile, [lunchEaten]),
      selfServeBars: [],
      menuDate: date,
      profile: testProfile,
      likesData: { ...NO_LIKES, meals: [lunchEaten] },
      likesModel,
      foods: [],
      logs,
      snacksPerDay: 0,
    })
    expect(main(dinner.plates[0])).toBe('Dinner Salty Chicken')
  })

  describe('on real menus (ISR)', () => {
    const isrOn = (day: string) =>
      withAddedSugarEstimates(
        JSON.parse(
          readFileSync(`src/plan/fixtures/isr-${day}-lunch-dinner.json`, 'utf8'),
        ) as HallDayMenu,
      )
    const planFor = (profile: Profile, day = '2026-12-16') => {
      const isr = isrOn(day)
      const [lunch, dinner] = pairDay({
        slots: dayAheadSlots(isr, profile, []),
        selfServeBars: [],
        menuDate: day,
        profile,
        likesData: NO_LIKES,
        likesModel: learnLikes([], [], profile.foodKinds),
        foods: [],
        logs: { date: day, loggedMeals: [], foods: [], workouts: [] },
        snacksPerDay: 0,
      })
      return {
        lunch,
        dinner,
        budget: lunch.dayBudget,
        totals: totalsOf([lunch, dinner].flatMap((meal) => meal.plates[0].parts)),
      }
    }

    it('never gives up protein for foods the student loves', () => {
      // On 2026-12-15, loved kinds pulled liked but lighter mains in, and the day fell from
      // 118 g to 106 g of protein. Daniyal: "if it's between flavor and protein, protein wins".
      const loves = {
        ...testProfile,
        foodKinds: {
          loved: [
            'grilled',
            'chicken',
            'turkey',
            'mediterranean',
            'fruit',
            'vegetables',
            'softServe',
          ],
          skipped: ['plantBasedChicken'],
        } satisfies FoodKindChoices,
      }
      // Above the goal, protein may give way to flavor; below it, never.
      for (const day of ['2026-12-15', '2026-12-16']) {
        const { budget, totals } = planFor(testProfile, day)
        const floor = Math.min(totals.proteinGrams, budget.proteinGrams)
        expect(planFor(loves, day).totals.proteinGrams).toBeGreaterThanOrEqual(floor - 1)
      }
    })

    it('offers each main once per meal, as the options promise', () => {
      // Plates sized for more protein shared mains with the usual ones, so the Dinner tab
      // showed Jain Tofu Stir Fry twice on 2026-12-15, and two cards had the same key.
      const { lunch, dinner } = planFor(testProfile, '2026-12-15')
      for (const meal of [lunch, dinner]) {
        const mains = meal.plates.map(main)
        expect(new Set(mains).size).toBe(mains.length)
      }
    })

    it('reaches the protein goal where lean protein carries cholesterol', () => {
      // A firm 300 mg cholesterol limit left a 198 g protein day 39 g short, with calories
      // to spare. Cholesterol is now a soft aim that never costs protein (Daniyal, 2026-12-16).
      const { budget, totals } = planFor({ ...testProfile, weightKg: 118 })
      expect(totals.proteinGrams).toBeGreaterThanOrEqual(budget.proteinGrams * 0.95)
    })

    it('stays under the sodium cap, the added-sugar limit, and the saturated fat limit', () => {
      // On 2026-12-15 most lean protein is salty, and a 118 kg day went 55 mg over the cap.
      for (const [profile, day] of [
        [testProfile, '2026-12-16'],
        [{ ...testProfile, weightKg: 118 }, '2026-12-16'],
        [testProfile, '2026-12-15'],
        [{ ...testProfile, weightKg: 118 }, '2026-12-15'],
      ] as const) {
        const { totals } = planFor(profile, day)
        const targets = calculateTargets(profile)
        expect(totals.sodiumMilligrams).toBeLessThanOrEqual(targets.sodiumLimitMilligrams)
        expect(totals.sugarGrams).toBeLessThanOrEqual(targets.addedSugarLimitGrams)
        expect(totals.saturatedFatGrams).toBeLessThanOrEqual(targets.saturatedFatLimitGrams)
      }
    })
  })

  it('plans only the meals not eaten yet', () => {
    const slots = dayAheadSlots(menu, testProfile, [{ mealName: 'Lunch' }])
    expect(slots.map((slot) => slot.meal.name)).toEqual(['Dinner'])
  })
})
