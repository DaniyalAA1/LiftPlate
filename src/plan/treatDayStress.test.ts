import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { withAddedSugarEstimates } from '../foods/addedSugar.ts'
import { learnLikes } from '../likes/learning.ts'
import { chooseTreatFor, NO_LIKES, type LikesData } from '../likes/likesStorage.ts'
import type { HallDayMenu } from '../menuTypes.ts'
import { calculateTargets } from '../profile/targets.ts'
import { testProfile } from '../tracker/testFixtures.ts'
import { dayAheadSlots, pairDay } from './dayPairing.ts'
import { totalsOf } from './plateBuilder.ts'
import { NO_TREATS } from './treats.ts'

// A treat added to lunch on a real ISR day: dinner adjusts, and the day stays under its limits.
const profile = { ...testProfile, sweetTreats: { ...NO_TREATS, mode: 'anytime' as const } }

function dayWith(day: string, likesData: LikesData) {
  const isr = withAddedSugarEstimates(
    JSON.parse(
      readFileSync(`src/plan/fixtures/isr-${day}-lunch-dinner.json`, 'utf8'),
    ) as HallDayMenu,
  )
  const meals = pairDay({
    slots: dayAheadSlots(isr, profile, []),
    selfServeBars: isr.selfServeBars,
    menuDate: day,
    profile,
    likesData,
    likesModel: learnLikes([]),
    foods: [],
    logs: { date: day, loggedMeals: [], foods: [], workouts: [] },
    snacksPerDay: 0,
  })
  const parts = meals.flatMap((meal) => meal.plates[0].parts)
  return { meals, parts, totals: totalsOf(parts) }
}

describe('a treat added to any meal, on real ISR days', () => {
  for (const day of ['2026-12-15', '2026-12-16']) {
    for (const mealName of ['Lunch', 'Dinner']) {
      it(`${day}, treat at ${mealName.toLowerCase()}`, () => {
        const plain = dayWith(day, NO_LIKES)
        const treat = dayWith(day, chooseTreatFor(NO_LIKES, day, mealName, true))
        const targets = calculateTargets(profile)
        expect(plain.parts.some((part) => part.role === 'treat')).toBe(false)
        expect(treat.parts.filter((part) => part.role === 'treat')).toHaveLength(1)
        // The day makes room: calories stay near the day, not a treat on top.
        expect(treat.totals.calories).toBeLessThanOrEqual(plain.totals.calories * 1.08 + 50)
        // Firm limits still hold with the treat in.
        expect(treat.totals.sodiumMilligrams).toBeLessThanOrEqual(2300)
        expect(treat.totals.sugarGrams).toBeLessThanOrEqual(targets.addedSugarLimitGrams * 1.6)
        // Protein gives up little for it. ISR 2026-12-15 is the hard case: its lean proteins
        // are salty and the plain day already sits at the 2,300 mg cap, so even a brownie's
        // 70 mg pushes some out (165 g to 142 g with a treat at dinner).
        expect(treat.totals.proteinGrams).toBeGreaterThanOrEqual(plain.totals.proteinGrams - 25)
      })
    }
  }
})
