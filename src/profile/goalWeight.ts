// How long the student's goal weight takes at the pace their calories really set, and where
// they would be on their event date.

import { addDays } from '../menuFiles.ts'
import { kgToPounds } from './profileForm.ts'
import type { Profile } from './profileTypes.ts'
import type { Targets } from './targets.ts'

const CALORIES_PER_KG = 7700
const DAYS_PER_WEEK = 7
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000
// Closer than this is there already: weight moves more than this in a day.
const AT_GOAL_KG = 0.5
// Slower than this, a date would be a guess years away.
const SLOWEST_KG_PER_WEEK = 0.05

function weightText(kg: number, units: Profile['units']): string {
  return units === 'imperial' ? `${Math.round(kgToPounds(kg))} lb` : `${kg.toFixed(1)} kg`
}

/** "February 7" , with the year when it is not this one. */
function dateText(date: string, today: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(date) - Date.parse(today)) / MILLISECONDS_PER_DAY)
}

/** Plain sentences about the goal weight and event date; empty when neither is set. */
export function goalWeightSummary(profile: Profile, targets: Targets, today: string): string[] {
  const { units, weightKg, eventDate } = profile
  const goalKg = profile.goalWeightKg ?? null
  // From the calories actually set, so a raised floor or a blocked deficit counts.
  const kgPerWeek =
    ((targets.calories - targets.maintenanceCalories) * DAYS_PER_WEEK) / CALORIES_PER_KG
  const moving = Math.abs(kgPerWeek) >= SLOWEST_KG_PER_WEEK
  const lines: string[] = []

  if (goalKg !== null) {
    const toGo = goalKg - weightKg
    const goal = weightText(goalKg, units)
    if (Math.abs(toGo) < AT_GOAL_KG) {
      lines.push(`You are at your goal of ${goal}. “Maintain my weight” keeps you there.`)
    } else if (!moving || Math.sign(toGo) !== Math.sign(kgPerWeek)) {
      lines.push(
        `Your goal is ${goal}, ${weightText(Math.abs(toGo), units)} ${toGo < 0 ? 'down' : 'up'}, but your calories are set to ${
          !moving ? 'keep your weight steady' : kgPerWeek < 0 ? 'lose' : 'gain'
        }. Change your body goal above to head there.`,
      )
    } else {
      const weeks = Math.ceil(toGo / kgPerWeek)
      const arrival = addDays(today, weeks * DAYS_PER_WEEK)
      lines.push(
        `${weightText(Math.abs(toGo), units)} to go to ${goal}: about ${weeks} ${weeks === 1 ? 'week' : 'weeks'} at your pace, around ${dateText(arrival, today)}.`,
      )
    }
  }

  const daysToEvent = eventDate === null ? 0 : daysUntil(eventDate, today)
  if (eventDate !== null && daysToEvent > 0 && moving) {
    const projected = weightKg + (kgPerWeek * daysToEvent) / DAYS_PER_WEEK
    // Nobody passes the goal on purpose, so the projection stops there.
    const passesGoal =
      goalKg !== null &&
      Math.sign(goalKg - weightKg) === Math.sign(kgPerWeek) &&
      Math.abs(projected - weightKg) > Math.abs(goalKg - weightKg)
    lines.push(
      `By your event on ${dateText(eventDate, today)} you would be ${
        passesGoal ? 'at your goal already' : `about ${weightText(projected, units)}`
      }.`,
    )
  }
  return lines
}
