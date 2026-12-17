// What Clark is told about food with each question: the one meal the student is asking
// about (by name, or the one being served now or next), compactly, with the time left,
// the expected lines, the Menu tab's suggested plates, and what was eaten today.
// (Daniyal, 2026-11-21 and 2026-12-05: Clark should answer food questions too.)
//
// Only one meal is sent, without the drinks and sauces, because the whole day's menu
// used about 5,500 of the 8,000 tokens a minute Groq allows all students together, and
// long menus lost dishes at the length limit.

import { arrangeStations } from '../hallLayout.ts'
import { learnLikes } from '../likes/learning.ts'
import type { LikesData } from '../likes/likesStorage.ts'
import { formatMenuDate, pickDefaultMealName } from '../menuDisplay.ts'
import type { HallDayMenu, Meal, MenuItem } from '../menuTypes.ts'
import { formatClock, mealByHours, type MealTiming } from '../plan/mealTiming.ts'
import { whereAndHowMuch } from '../plan/plateDisplay.ts'
import type { Plate } from '../plan/plateBuilder.ts'
import { platesNow } from '../plan/platesNow.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { NO_RESTRICTIONS, restrictionProblems } from '../profile/restrictions.ts'
import { targetsForDay, type WorkoutEntry } from '../tracker/workouts.ts'
import type { FoodEntry } from '../tracker/foodLog.ts'

/** Keeps the food part well inside the free AI services' limits. */
export const MAX_FOOD_DESCRIPTION_LENGTH = 7000
const SALAD_BAR = 'Salad Bar'

export type ClarkFoodDay = {
  /** The menu on the Menu tab, or null while it loads or when today's is missing. */
  menu: HallDayMenu | null
  /** The time on campus, as minutes after midnight. */
  nowMinutes: number
  likesData: LikesData
  foods: FoodEntry[]
  workouts: WorkoutEntry[]
}

// Words students use for a meal without naming it.
const MEAL_WORDS: Record<string, RegExp> = {
  Breakfast: /\b(breakfast|this morning)\b/i,
  'Light Lunch': /\blight lunch\b/i,
  Lunch: /\blunch\b/i,
  Dinner: /\b(dinner|supper|tonight)\b/i,
}

/**
 * The meal the conversation is about: the newest student message that names a meal on
 * today's menu, else the meal being served now or next.
 */
export function mealForConversation(
  menu: HallDayMenu,
  studentTexts: string[],
  nowMinutes: number,
): Meal | null {
  if (menu.meals.length === 0) return null
  for (const text of [...studentTexts].reverse()) {
    // "Light Lunch" is checked before "Lunch", so the longer name wins.
    const named = Object.entries(MEAL_WORDS).find(
      ([name, words]) => words.test(text) && menu.meals.some((meal) => meal.name === name),
    )
    if (named) return menu.meals.find((meal) => meal.name === named[0]) ?? null
  }
  const names = menu.meals.map((meal) => meal.name)
  const name =
    mealByHours(menu.hours, names, nowMinutes) ??
    pickDefaultMealName(menu.meals, Math.floor(nowMinutes / 60))
  return menu.meals.find((meal) => meal.name === name) ?? null
}

function round(value: number | null | undefined): string {
  return value === null || value === undefined ? '?' : String(Math.round(value))
}

/** One dish as "Bun Cha (1 cup): 420cal 25P 3F 900Na". */
function describeItem(item: MenuItem, profile: Profile | null): string {
  const size = item.servingSize.trim()
  const nutrition = item.nutrition
  const numbers = nutrition
    ? `${round(nutrition.calories)}cal ${round(nutrition.proteinGrams)}P ${round(nutrition.fiberGrams)}F ${round(nutrition.sodiumMilligrams)}Na`
    : 'no label'
  let line = `- ${item.name}${size ? ` (${size})` : ''}: ${numbers}`
  const problems = restrictionProblems(item.traits, profile?.restrictions ?? NO_RESTRICTIONS)
  if (problems.length > 0) line += ` [NOT for this student: ${problems.join(', ')}]`
  return line
}

function describeTiming(mealName: string, timing: MealTiming): string | null {
  switch (timing.status) {
    case 'unknown':
      return null
    case 'before':
      return `${mealName} starts at ${formatClock(timing.opensAt)}, with food until ${formatClock(timing.endsAt)}.`
    case 'ended':
      return `${mealName} ended at ${formatClock(timing.endsAt)}; food is no longer served.`
    case 'open':
      return `${mealName} is being served: food until ${formatClock(timing.endsAt)}, ${timing.minutesLeft} minutes left${
        timing.clearOutAt === null
          ? '.'
          : `; everyone has to leave by ${formatClock(timing.clearOutAt)}.`
      } Lines must fit in the time left.`
  }
}

function describePlate(plate: Plate, number: number, lineMinutes: number): string {
  const parts = plate.parts.map(
    (part) => `${part.servings} x ${part.item.name} (${whereAndHowMuch(part)})`,
  )
  const t = plate.totals
  return `${number}. ${parts.join('; ')}. Totals: ${Math.round(t.calories)} cal, ${Math.round(t.proteinGrams)}g protein, ${Math.round(t.fiberGrams)}g fiber, ${Math.round(t.sodiumMilligrams)}mg sodium; lines about ${lineMinutes} min.`
}

/** What was eaten today, from logged meals and foods. */
function describeEaten(day: ClarkFoodDay, date: string): string[] {
  const meals = day.likesData.meals.filter((meal) => meal.date === date)
  const foods = day.foods.filter((food) => food.date === date)
  if (meals.length === 0 && foods.length === 0) return ['Eaten so far today: nothing logged.']
  return [
    'Eaten so far today:',
    ...meals.map(
      (meal) =>
        `- ${meal.mealName}: ${meal.dishes.map((dish) => dish.name).join(', ')}${meal.calories === undefined ? '' : ` (${Math.round(meal.calories)} cal)`}`,
    ),
    ...foods.map((food) => `- ${food.name} (${Math.round(food.calories)} cal)`),
  ]
}

/** Everything Clark knows about today's food for this conversation. */
export function describeTodaysFood(
  day: ClarkFoodDay,
  profile: Profile | null,
  studentTexts: string[],
): string {
  const { menu } = day
  if (!menu) {
    return "Today's menu: not loaded in the app right now, so do not name dining hall dishes; suggest opening the Menu tab. General nutrition questions can still be answered."
  }
  const meal = mealForConversation(menu, studentTexts, day.nowMinutes)
  if (meal === null) return `No meals are posted at ${menu.hall} today.`
  const others = menu.meals.filter((other) => other !== meal).map((other) => other.name)
  const shown = arrangeStations(menu).meals.find((candidate) => candidate.name === meal.name)
  const plan = profile
    ? platesNow({
        meal,
        selfServeBars: menu.selfServeBars,
        menuDate: menu.date,
        hallName: menu.hall,
        profile,
        likesData: day.likesData,
        likesModel: learnLikes(day.likesData.ratings, day.likesData.blocked, profile.foodKinds),
        foods: day.foods,
        workouts: day.workouts,
        toGo: profile.toGoMeals.some((name) => name === meal.name),
        dayMeals: menu.meals,
        hours: menu.hours,
        nowMinutes: day.nowMinutes,
      })
    : null

  const lines = [
    `Food at ${menu.hall} today (${formatMenuDate(menu.date)}). Only ${meal.name} is given below${
      others.length > 0
        ? `; today's other meals (${others.join(', ')}) are not, so if they ask about one, tell them to ask about it by name`
        : ''
    }.`,
  ]
  const timing = plan?.timing ?? null
  const timingLine = timing ? describeTiming(meal.name, timing) : null
  if (timingLine) lines.push(timingLine)
  lines.push(`${meal.name} dishes, per serving (cal, P = g protein, F = g fiber, Na = mg sodium):`)
  // The salad bar is listed by name only: its 50-odd items would crowd out the dishes.
  const saladBar = new Set(menu.selfServeBars.find((bar) => bar.name === SALAD_BAR)?.items ?? [])
  for (const station of shown?.stations ?? meal.stations) {
    const line = plan ? `, line about ${plan.estimateFor(station.name).minutes} min` : ''
    lines.push(`${station.name}${line}:`)
    const barItems = station.items.filter((item) => saladBar.has(item))
    for (const item of station.items.filter((dish) => !saladBar.has(dish))) {
      lines.push(describeItem(item, profile))
    }
    if (barItems.length > 0) {
      lines.push(`  Salad bar here (names only): ${barItems.map((item) => item.name).join(', ')}`)
    }
  }

  if (profile && plan) {
    const targets = targetsForDay(profile, day.workouts, menu.date)
    lines.push(
      `Today's targets after logged workouts: ${targets.calories} cal, ${targets.proteinGrams}g protein. This meal's share: ${Math.round(plan.adjusted.budget.calories)} cal, ${Math.round(plan.adjusted.budget.proteinGrams)}g protein, ${Math.round(plan.adjusted.budget.fiberGrams)}g fiber.`,
    )
    lines.push(...describeEaten(day, menu.date))
    if (plan.plates.length === 0) {
      lines.push(`The Menu tab has no suggested plate for ${meal.name} that fits.`)
    } else {
      lines.push(`The Menu tab's suggested plates for ${meal.name}, best fit first:`)
      plan.plates.forEach((plate, index) => {
        const stations = [
          ...new Set(
            plate.parts.filter((part) => part.role !== 'treat').map((part) => part.stationName),
          ),
        ]
        const minutes = stations.reduce(
          (sum, station) => sum + plan.estimateFor(station).minutes,
          0,
        )
        lines.push(describePlate(plate, index + 1, minutes))
      })
    }
  }

  const description = lines.join('\n')
  return description.length > MAX_FOOD_DESCRIPTION_LENGTH
    ? `${description.slice(0, MAX_FOOD_DESCRIPTION_LENGTH)}\n(Cut for length: some dishes are missing, so do not say a dish is not served.)`
    : description
}
