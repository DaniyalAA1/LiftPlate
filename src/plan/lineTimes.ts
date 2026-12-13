// How long the line at each station is likely to take, so a plate that sends the
// student to three busy stations ten minutes before closing is not suggested. Starts from
// rules, Daniyal's where known and Claude's guesses elsewhere, then learns from the
// student's "long line" taps on the meals they log.

import type { LoggedMeal } from '../likes/likesStorage.ts'
import { dayKind, type DayKind } from './mealTiming.ts'

type LineRule = {
  station: RegExp
  minutes: number
  meal?: string
  day?: DayKind
  /** Who the number came from, so guesses can be told apart and corrected. */
  source: 'Daniyal' | 'guess'
}

// Checked in order; the first rule that matches wins, so specific rules come first.
const LINE_RULES: LineRule[] = [
  // Saturday 2026-12-05, about 1:40 pm at ISR: 12 minutes at Fusion 48, and Grillworks'
  // line looked like 20 more.
  { station: /^Grillworks$/, meal: 'Lunch', day: 'weekend', minutes: 20, source: 'Daniyal' },
  { station: /^Fusion 48$/, meal: 'Lunch', day: 'weekend', minutes: 12, source: 'Daniyal' },
  // Claude's guesses: cooked-to-order and served stations take longest, self-serve ones least.
  { station: /^Grillworks$/, minutes: 10, source: 'guess' },
  { station: /^Fusion 48$/, minutes: 8, source: 'guess' },
  { station: /^Latitude$/, minutes: 8, source: 'guess' },
  { station: /inclusive solutions/i, minutes: 5, source: 'guess' },
  { station: /pasta/i, minutes: 5, source: 'guess' },
  { station: /pizza/i, minutes: 3, source: 'guess' },
  { station: /grains & greens|salad/i, minutes: 3, source: 'guess' },
  { station: /cafe|crumb|bake/i, minutes: 2, source: 'guess' },
]
const DEFAULT_RULE: LineRule = { station: /.*/, minutes: 5, source: 'guess' }

/** What a line marked "long" counts as, at least. */
const LONG_LINE_MINUTES = 20
/** What a line not marked long counts as, at most. */
const SHORT_LINE_MINUTES = 5
/** How many visits the rule counts as, so one tap moves the estimate but does not set it. */
const RULE_WEIGHT = 2
/** Only recent visits count, since lines change over a semester. */
const VISITS_REMEMBERED = 6

export type LineEstimate = {
  minutes: number
  /** "Daniyal" or "guess" for a rule alone; "learned" once the student's visits count. */
  basis: 'Daniyal' | 'guess' | 'learned'
  visits: number
}

function ruleFor(station: string, meal: string, day: DayKind): LineRule {
  return (
    LINE_RULES.find(
      (rule) =>
        rule.station.test(station) &&
        (rule.meal === undefined || rule.meal === meal) &&
        (rule.day === undefined || rule.day === day),
    ) ?? DEFAULT_RULE
  )
}

/**
 * The expected wait at a station for this meal and kind of day. Each logged meal that
 * visited the station counts as one visit: long if the student tapped "long line" for it,
 * short otherwise. The rule counts as two visits, so the estimate moves toward what the
 * student sees as they log more meals.
 */
export function lineEstimate(
  station: string,
  meal: string,
  date: string,
  loggedMeals: LoggedMeal[],
): LineEstimate {
  const day = dayKind(date)
  const rule = ruleFor(station, meal, day)
  const visits = loggedMeals
    .filter(
      (logged) =>
        logged.mealName === meal &&
        dayKind(logged.date) === day &&
        logged.dishes.some((dish) => dish.stationName === station),
    )
    .sort((first, second) => second.loggedAt.localeCompare(first.loggedAt))
    .slice(0, VISITS_REMEMBERED)
  if (visits.length === 0) return { minutes: rule.minutes, basis: rule.source, visits: 0 }
  const long = Math.max(LONG_LINE_MINUTES, rule.minutes)
  const short = Math.min(SHORT_LINE_MINUTES, rule.minutes)
  const seen = visits.reduce(
    (sum, visit) => sum + (visit.longLines?.includes(station) ? long : short),
    0,
  )
  const minutes = Math.round((rule.minutes * RULE_WEIGHT + seen) / (RULE_WEIGHT + visits.length))
  return { minutes, basis: 'learned', visits: visits.length }
}

/** The stations a plate visits, each once, in the order the plate lists them. */
export function stationsOf(stationNames: string[]): string[] {
  return [...new Set(stationNames)]
}
