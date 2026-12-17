// The week plan's scorecard: every number the app tracks, added up over the planned days and
// set against the week's goal, with which days hit it, so the student sees at a glance what
// following the plan adds up to.

import {
  addMore,
  formatMore,
  hedgedMore,
  MORE_WITH_DAILY,
  type MoreInfo,
  type MoreKey,
} from '../tracker/moreNutrients.ts'
import { formatAmount, type NutrientKey } from '../tracker/nutrients.ts'
import { CHOLESTEROL_HARMFUL_SHARE } from './plateBuilder.ts'
import type { WeekPlanDay } from './weekPlan.ts'

/** Hit, nearly (within 10% of a goal, or between the sodium aim and cap), or missed. */
export type Standing = 'hit' | 'close' | 'miss'

/**
 * How a number is judged: a goal to reach, a target to land near, a limit to stay under,
 * or sodium's aim with a firm cap above it.
 */
type Rule =
  | { kind: 'goal' }
  | { kind: 'near' }
  | { kind: 'limit' }
  /** A soft aim; past it is close up to the cap, or for cholesterol, where it costs steeply. */
  | { kind: 'aim'; capPerAim: number; capName: string }

export type ScoreDay = {
  date: string
  /** Null when no dish that day lists it. */
  amount: number | null
  target: number
  standing: Standing | null
}

export type ScoreRow = {
  key: 'calories' | NutrientKey | MoreKey
  label: string
  /** A main goal of the plan, or one of the vitamins and minerals listed below them. */
  group: 'main' | 'vitamins'
  days: ScoreDay[]
  /** What the days with a known amount add up to, and their goals added up. */
  weekAmount: number
  weekTarget: number
  /** Null when no day lists it. */
  weekStanding: Standing | null
  /** "Short 84 g", "Over the cap by 900 mg", "Hit". */
  words: string
  /** The week's amount as shown, with ≈ or ≥ when it is estimated or partly known. */
  amountText: string
  targetText: string
  /** One day's amount as shown, such as "152 g". */
  format: (amount: number) => string
}

// A goal this nearly reached counts as close, and a target this near counts as hit (as on
// a plate's bars, plateGoals.ts): labels are rounded and servings are scooped by hand.
const NEARLY = 0.9
const NEAR_HIT = 0.1
const NEAR_CLOSE = 0.15

export function judge(rule: Rule, amount: number, target: number): Standing {
  // Compared as shown, so "8 of 8 g" never reads as over.
  const shown = Math.round(amount)
  const goal = Math.round(target)
  switch (rule.kind) {
    case 'goal':
      return shown >= goal ? 'hit' : amount >= target * NEARLY ? 'close' : 'miss'
    case 'near': {
      const off = Math.abs(amount - target) / Math.max(target, 1)
      return off <= NEAR_HIT ? 'hit' : off <= NEAR_CLOSE ? 'close' : 'miss'
    }
    case 'limit':
      return shown <= goal ? 'hit' : 'miss'
    case 'aim':
      return shown <= goal ? 'hit' : shown <= Math.round(target * rule.capPerAim) ? 'close' : 'miss'
  }
}

function words(
  rule: Rule,
  standing: Standing,
  amount: number,
  target: number,
  unit: (n: number) => string,
): string {
  const gap = unit(Math.abs(amount - target))
  switch (rule.kind) {
    case 'goal':
      return standing === 'hit' ? 'Hit' : `Short ${gap}`
    case 'near':
      return standing === 'hit' ? 'On target' : `${amount < target ? 'Under' : 'Over'} by ${gap}`
    case 'limit':
      return standing === 'hit' ? 'Under the limit' : `Over by ${gap}`
    case 'aim':
      if (standing === 'hit') return 'Under the aim'
      if (standing === 'close') return `Over the aim, under the ${rule.capName}`
      return `Over the ${rule.capName} by ${unit(amount - target * rule.capPerAim)}`
  }
}

type RowInput = {
  key: ScoreRow['key']
  label: string
  group: ScoreRow['group']
  rule: Rule
  amountOf: (day: WeekPlanDay) => number | null
  targetOf: (day: WeekPlanDay) => number
  format: (amount: number) => string
  /** The week's amount with its ≈ or ≥ mark, for vitamins and the rest. */
  hedged?: (amount: number) => string
}

function scoreRow(days: WeekPlanDay[], input: RowInput): ScoreRow {
  const scored: ScoreDay[] = days.map((day) => {
    const amount = input.amountOf(day)
    const target = input.targetOf(day)
    return {
      date: day.date,
      amount,
      target,
      standing: amount === null ? null : judge(input.rule, amount, target),
    }
  })
  const known = scored.filter((day) => day.amount !== null)
  const weekAmount = known.reduce((sum, day) => sum + day.amount!, 0)
  const weekTarget = known.reduce((sum, day) => sum + day.target, 0)
  const weekStanding = known.length === 0 ? null : judge(input.rule, weekAmount, weekTarget)
  return {
    key: input.key,
    label: input.label,
    group: input.group,
    days: scored,
    weekAmount,
    weekTarget,
    weekStanding,
    words:
      weekStanding === null
        ? 'Not listed'
        : words(input.rule, weekStanding, weekAmount, weekTarget, input.format),
    amountText: known.length === 0 ? '?' : (input.hedged ?? input.format)(weekAmount),
    targetText: input.format(weekTarget),
    format: input.format,
  }
}

const formatCalories = (amount: number) => `${Math.round(amount).toLocaleString('en-US')} cal`
const core = (key: NutrientKey) => (amount: number) => formatAmount(key, amount)

// Cholesterol and omega-3 are what the plan aims at beyond the label's main numbers, so they
// sit with the main goals; the other extras are vitamins and minerals.
const MAIN_EXTRAS: MoreKey[] = ['omega3Grams', 'cholesterolMilligrams']

/**
 * Every tracked number over the days given, main goals first. Only days with every meal
 * planned or eaten should be passed, or a missing meal would read as a missed goal.
 */
export function weekScore(
  days: WeekPlanDay[],
  /** Calories each day leaves for snacks not logged yet; the meals aim at the rest. */
  snackRoom: (day: WeekPlanDay) => number = () => 0,
): ScoreRow[] {
  if (days.length === 0) return []
  const anySnackRoom = days.some((day) => snackRoom(day) > 0)
  const weekMore: MoreInfo = addMore(days.map((day) => day.more))
  const main: RowInput[] = [
    {
      key: 'calories',
      label: anySnackRoom ? 'Calories, besides snacks' : 'Calories',
      group: 'main',
      rule: { kind: 'near' },
      amountOf: (day) => day.calories,
      targetOf: (day) => Math.max(0, day.targets.calories - snackRoom(day)),
      format: formatCalories,
    },
    {
      key: 'proteinGrams',
      label: 'Protein',
      group: 'main',
      rule: { kind: 'goal' },
      amountOf: (day) => day.nutrients.proteinGrams,
      targetOf: (day) => day.targets.proteinGrams,
      format: core('proteinGrams'),
    },
    {
      key: 'fiberGrams',
      label: 'Fiber',
      group: 'main',
      rule: { kind: 'goal' },
      amountOf: (day) => day.nutrients.fiberGrams,
      targetOf: (day) => day.targets.fiberGrams,
      format: core('fiberGrams'),
    },
    {
      key: 'carbGrams',
      label: 'Carbs',
      group: 'main',
      rule: { kind: 'near' },
      amountOf: (day) => day.nutrients.carbGrams,
      targetOf: (day) => day.targets.carbGrams,
      format: core('carbGrams'),
    },
    {
      key: 'fatGrams',
      label: 'Fat',
      group: 'main',
      rule: { kind: 'near' },
      amountOf: (day) => day.nutrients.fatGrams,
      targetOf: (day) => day.targets.fatGrams,
      format: core('fatGrams'),
    },
    {
      key: 'sodiumMilligrams',
      label: 'Sodium',
      group: 'main',
      rule: {
        kind: 'aim',
        capName: 'cap',
        capPerAim: Math.max(
          1,
          days[0].targets.sodiumLimitMilligrams / days[0].targets.sodiumGoalMilligrams,
        ),
      },
      amountOf: (day) => day.nutrients.sodiumMilligrams,
      targetOf: (day) => day.targets.sodiumGoalMilligrams,
      format: core('sodiumMilligrams'),
    },
    {
      key: 'sugarGrams',
      label: 'Added sugar',
      group: 'main',
      rule: { kind: 'limit' },
      amountOf: (day) => day.nutrients.sugarGrams,
      targetOf: (day) => day.targets.addedSugarLimitGrams,
      format: core('sugarGrams'),
    },
    {
      key: 'saturatedFatGrams',
      label: 'Saturated fat',
      group: 'main',
      rule: { kind: 'limit' },
      amountOf: (day) => day.nutrients.saturatedFatGrams,
      targetOf: (day) => day.targets.saturatedFatLimitGrams,
      format: core('saturatedFatGrams'),
    },
  ]
  const extras: RowInput[] = MORE_WITH_DAILY.map((nutrient) => ({
    key: nutrient.key,
    label: nutrient.label,
    group: MAIN_EXTRAS.includes(nutrient.key) ? 'main' : 'vitamins',
    // Cholesterol is a soft aim (Daniyal, 2026-12-16: "a softer limit but ... less than 300
    // mg if possible"): a little over is close, and missed past where the planner's cost
    // turns steep.
    rule:
      nutrient.key === 'cholesterolMilligrams'
        ? { kind: 'aim', capPerAim: CHOLESTEROL_HARMFUL_SHARE, capName: 'soft limit' }
        : { kind: nutrient.kind },
    amountOf: (day) => day.more.more?.[nutrient.key] ?? null,
    targetOf: () => nutrient.daily,
    format: (amount) => formatMore(nutrient.key, amount),
    hedged: (amount) => hedgedMore(weekMore, nutrient.key, amount),
  }))
  const rows = [...main, ...extras].map((input) => scoreRow(days, input))
  return [
    ...rows.filter((row) => row.group === 'main'),
    ...rows.filter((row) => row.group === 'vitamins'),
  ]
}

/** How many of a day's main goals it hits, for the calendar: "7 of 10". */
export function dayHits(rows: ScoreRow[], date: string): { hit: number; of: number } {
  const standings = rows
    .filter((row) => row.group === 'main')
    .map((row) => row.days.find((day) => day.date === date)?.standing ?? null)
    .filter((standing) => standing !== null)
  return { hit: standings.filter((standing) => standing === 'hit').length, of: standings.length }
}

function dateParts(date: string): Date {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day))
}

/** "Wed 16" from a YYYY-MM-DD date. */
export function shortDay(date: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).formatToParts(dateParts(date))
  const part = (type: string) => parts.find((each) => each.type === type)?.value ?? ''
  return `${part('weekday')} ${part('day')}`
}

/** The day card's element id, so a calendar row can open it. */
export const dayCardId = (date: string) => `week-day-${date}`

/** "Short: protein, omega-3. Over: sodium." for the main goals the week misses. */
export function weekVerdict(rows: ScoreRow[]): string {
  const main = rows.filter((row) => row.group === 'main' && row.weekStanding !== null)
  const hit = main.filter((row) => row.weekStanding === 'hit')
  const notHit = main.filter((row) => row.weekStanding !== 'hit')
  const under = notHit.filter((row) => row.weekAmount < row.weekTarget)
  const over = notHit.filter((row) => row.weekAmount >= row.weekTarget)
  const names = (list: ScoreRow[]) => list.map((row) => row.label.toLowerCase()).join(', ')
  const parts = [`${hit.length} of ${main.length} goals hit for the week.`]
  if (under.length > 0) parts.push(`Under: ${names(under)}.`)
  if (over.length > 0) parts.push(`Over: ${names(over)}.`)
  return parts.join(' ')
}
