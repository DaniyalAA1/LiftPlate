// The student's weigh-ins, the smoothed trend through them, and whether the trend matches
// their goal. Stored in this browser like the food log; a signed-in student's copy also
// syncs to their account (see src/account/).

import { kgToPounds, KG_PER_POUND, MAX_WEIGHT_KG, MIN_WEIGHT_KG } from '../profile/profileForm.ts'
import type { Profile, Units } from '../profile/profileTypes.ts'
import { calculateTargets, goalDirection, SLOW_PACE_KG_PER_WEEK } from '../profile/targets.ts'
import { addDays, CALORIES_PER_KG, DAYS_PER_WEEK } from '../tracker/weekReport.ts'

/** One weigh-in a day: logging a day again replaces it. Kept in kilograms. */
export type WeightEntry = {
  date: string
  kg: number
  /** When the student weighed, as 24-hour HH:MM; missing on weigh-ins saved before it was asked. */
  time?: string
  /**
   * True when weighed before eating or drinking and after the bathroom, the conditions that
   * make days comparable; missing on weigh-ins saved before it was asked.
   */
  emptyStomach?: boolean
}

/** What a weigh-in records besides its day and weight. */
export type WeighInDetails = Pick<WeightEntry, 'time' | 'emptyStomach'>

export const WEIGHT_LOG_STORAGE_KEY = 'weight-log-v1'

// Each day, the trend moves a tenth of the way toward the scale's number (the "Hacker's
// Diet" moving average). A day of water or salt barely moves it; a real change does.
const DAILY_SMOOTHING = 0.1
// The weekly rate is fitted over the last four weeks of weigh-ins...
export const RATE_WINDOW_DAYS = 28
// ...and needs at least this many, spread over at least this many days, to mean anything.
export const MIN_WEIGH_INS = 4
export const MIN_SPAN_DAYS = 10
// Holding steady means within this much a week either way (about half a pound).
export const STEADY_KG_PER_WEEK = 0.25
// A goal that loses or gains is on track within this share of its pace, or this much.
const PACE_SHARE_ALLOWED = 0.35
const MIN_ALLOWED_KG_PER_WEEK = 0.15
// Suggested calorie changes are rounded to this, and capped, so the advice is a step to try.
const CALORIE_STEP = 50
const MAX_CALORIE_CHANGE = 500
// A suggested maintenance that differs by less than this is not worth changing.
const MIN_MAINTENANCE_CHANGE = 100
// Food logged on this many days of the window is enough to use what was eaten.
const MIN_LOGGED_DAYS = 7

export function isValidWeightKg(kg: number): boolean {
  return Number.isFinite(kg) && kg >= MIN_WEIGHT_KG && kg <= MAX_WEIGHT_KG
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

function isValidEntry(value: unknown): value is WeightEntry {
  const entry = value as WeightEntry
  return (
    typeof entry?.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(entry.date) &&
    typeof entry.kg === 'number' &&
    isValidWeightKg(entry.kg)
  )
}

/** Only the parts of a stored weigh-in that make sense; a damaged time or answer is dropped. */
function cleanEntry(entry: WeightEntry): WeightEntry {
  return {
    date: entry.date,
    kg: entry.kg,
    ...(typeof entry.time === 'string' && TIME_PATTERN.test(entry.time)
      ? { time: entry.time }
      : {}),
    ...(typeof entry.emptyStomach === 'boolean' ? { emptyStomach: entry.emptyStomach } : {}),
  }
}

/**
 * Whether a weigh-in counts toward the trend. One after eating or drinking can read a few
 * pounds heavy, so only those known to be after a meal are left out.
 */
export function countsTowardTrend(entry: WeightEntry): boolean {
  return entry.emptyStomach !== false
}

function byDate(entries: WeightEntry[]): WeightEntry[] {
  return [...entries].sort((a, b) => a.date.localeCompare(b.date))
}

/** Keeps the weigh-ins that make sense, one a day, oldest first. */
export function readWeightLog(stored: unknown): WeightEntry[] {
  if (!Array.isArray(stored)) return []
  const byDay = new Map<string, WeightEntry>()
  for (const entry of stored.filter(isValidEntry)) byDay.set(entry.date, cleanEntry(entry))
  return byDate([...byDay.values()])
}

export function loadWeightLog(): WeightEntry[] {
  try {
    const saved = localStorage.getItem(WEIGHT_LOG_STORAGE_KEY)
    return saved === null ? [] : readWeightLog(JSON.parse(saved))
  } catch {
    return []
  }
}

/** Saves the weigh-ins. Returns false if the browser refused, such as in private mode. */
export function saveWeightLog(entries: WeightEntry[]): boolean {
  try {
    localStorage.setItem(WEIGHT_LOG_STORAGE_KEY, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}

/** The log with this day's weigh-in added, or replaced if the day had one. */
export function logWeight(
  entries: WeightEntry[],
  date: string,
  kg: number,
  details: WeighInDetails = {},
): WeightEntry[] {
  return byDate([
    ...entries.filter((entry) => entry.date !== date),
    cleanEntry({ date, kg, ...details }),
  ])
}

export function removeWeight(entries: WeightEntry[], date: string): WeightEntry[] {
  return entries.filter((entry) => entry.date !== date)
}

/** Weigh-ins from this device that the account lacks join it; the account's win a shared day. */
export function mergeWeightLogs(device: WeightEntry[], account: WeightEntry[]): WeightEntry[] {
  const accountDays = new Set(account.map((entry) => entry.date))
  return byDate([...account, ...device.filter((entry) => !accountDays.has(entry.date))])
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000)
}

export type TrendPoint = WeightEntry & {
  /** The trend at this day, or null before the first weigh-in that counts. */
  trendKg: number | null
  counted: boolean
}

/**
 * Each weigh-in with the smoothed trend at that day. Missed days still count as time. A
 * weigh-in after eating or drinking leaves the trend where it was.
 */
export function weightTrend(entries: WeightEntry[]): TrendPoint[] {
  const points: TrendPoint[] = []
  let last: { date: string; trendKg: number } | null = null
  for (const entry of byDate(entries)) {
    const counted = countsTowardTrend(entry)
    if (counted) {
      const days = last === null ? 0 : Math.max(1, daysBetween(last.date, entry.date))
      const trendKg: number =
        last === null
          ? entry.kg
          : last.trendKg + (1 - (1 - DAILY_SMOOTHING) ** days) * (entry.kg - last.trendKg)
      last = { date: entry.date, trendKg }
    }
    points.push({ ...entry, trendKg: last?.trendKg ?? null, counted })
  }
  return points
}

/** The trend at the latest weigh-in that counts, which the profile's weight follows. */
export function currentTrendKg(entries: WeightEntry[]): number | null {
  return weightTrend(entries).at(-1)?.trendKg ?? null
}

export type WeeklyChange =
  | { kind: 'known'; kgPerWeek: number; weighIns: number; spanDays: number; from: string }
  | { kind: 'notEnough'; weighIns: number; spanDays: number }

/**
 * How fast weight is changing, from a straight line fitted through the last four weeks of
 * weigh-ins. A fitted line uses every weigh-in, so one heavy morning moves it little.
 */
export function weeklyChange(entries: WeightEntry[], today: string): WeeklyChange {
  const from = addDays(today, -(RATE_WINDOW_DAYS - 1))
  const recent = entries.filter(
    (entry) => entry.date >= from && entry.date <= today && countsTowardTrend(entry),
  )
  const spanDays = recent.length < 2 ? 0 : daysBetween(recent[0].date, recent.at(-1)!.date)
  if (recent.length < MIN_WEIGH_INS || spanDays < MIN_SPAN_DAYS)
    return { kind: 'notEnough', weighIns: recent.length, spanDays }
  const xs = recent.map((entry) => daysBetween(recent[0].date, entry.date))
  const meanX = xs.reduce((sum, x) => sum + x, 0) / xs.length
  const meanY = recent.reduce((sum, entry) => sum + entry.kg, 0) / recent.length
  let covariance = 0
  let variance = 0
  recent.forEach((entry, index) => {
    covariance += (xs[index] - meanX) * (entry.kg - meanY)
    variance += (xs[index] - meanX) ** 2
  })
  return {
    kind: 'known',
    kgPerWeek: (covariance / variance) * DAYS_PER_WEEK,
    weighIns: recent.length,
    spanDays,
    from: recent[0].date,
  }
}

export type WeightCheck = {
  status: 'onTrack' | 'eatingTooLittle' | 'eatingTooMuch'
  /** The change a week the goal calls for: 0 to hold steady, negative to lose. */
  goalKgPerWeek: number
  /** How far either way still counts as on track. */
  allowedKgPerWeek: number
  /** Calories a day to add (positive) or take away to get back on track; 0 when on track. */
  calorieChange: number
  /** Maintenance worked out from what was eaten and how weight moved. */
  estimatedMaintenance: number
  /** True when estimatedMaintenance used logged food; false when it assumed the target. */
  fromLoggedFood: boolean
  /** Worth offering to save as the student's own maintenance. */
  suggestMaintenance: boolean
  /**
   * The change a week the calorie target itself leads to, when it differs from the goal's:
   * a recomp whose target is a deficit loses weight even when eaten exactly. Else null.
   */
  targetKgPerWeek: number | null
}

/**
 * The weekly change a goal calls for: the pace in the profile, the same one the calorie
 * target is set from. A recomp loses slowly at its pace (Daniyal, 2026-12-17: "slowly lose
 * 1 lb a week, i want to lose fat and build muscle").
 */
export function goalChangeKgPerWeek(profile: Profile): number {
  if (profile.bodyGoal === 'maintain') return 0
  const pace = profile.paceKgPerWeek > 0 ? profile.paceKgPerWeek : SLOW_PACE_KG_PER_WEEK
  const direction = goalDirection(profile.bodyGoal)
  return direction === 'lose' ? -pace : direction === 'gain' ? pace : 0
}

function roundToStep(calories: number): number {
  return Math.round(calories / CALORIE_STEP) * CALORIE_STEP
}

/**
 * Whether the weight trend matches the goal, and if not, roughly how many calories a day
 * would bring it back: each kilogram a week is about 1,100 calories a day.
 * `loggedCalories` is what the student logged each day of the same weeks, if they did.
 */
export function checkWeight(
  profile: Profile,
  change: Extract<WeeklyChange, { kind: 'known' }>,
  loggedCalories: number[] = [],
): WeightCheck {
  const goalKgPerWeek = goalChangeKgPerWeek(profile)
  const allowedKgPerWeek =
    goalKgPerWeek === 0
      ? STEADY_KG_PER_WEEK
      : Math.max(MIN_ALLOWED_KG_PER_WEEK, Math.abs(goalKgPerWeek) * PACE_SHARE_ALLOWED)
  const off = change.kgPerWeek - goalKgPerWeek
  const status =
    off < -allowedKgPerWeek
      ? 'eatingTooLittle'
      : off > allowedKgPerWeek
        ? 'eatingTooMuch'
        : 'onTrack'
  const caloriesPerDay = (kgPerWeek: number) => (kgPerWeek * CALORIES_PER_KG) / DAYS_PER_WEEK
  const rawChange = status === 'onTrack' ? 0 : -caloriesPerDay(off)
  const calorieChange =
    Math.sign(rawChange) * Math.min(MAX_CALORIE_CHANGE, Math.abs(roundToStep(rawChange)))

  const targets = calculateTargets(profile)
  const fromLoggedFood = loggedCalories.length >= MIN_LOGGED_DAYS
  const eatenPerDay = fromLoggedFood
    ? loggedCalories.reduce((sum, calories) => sum + calories, 0) / loggedCalories.length
    : targets.calories
  const estimatedMaintenance = roundToStep(eatenPerDay - caloriesPerDay(change.kgPerWeek))
  const targetKgPerWeek =
    ((targets.calories - targets.maintenanceCalories) * DAYS_PER_WEEK) / CALORIES_PER_KG
  return {
    status,
    goalKgPerWeek,
    allowedKgPerWeek,
    calorieChange,
    estimatedMaintenance,
    fromLoggedFood,
    suggestMaintenance:
      status !== 'onTrack' &&
      Math.abs(estimatedMaintenance - targets.maintenanceCalories) >= MIN_MAINTENANCE_CHANGE,
    targetKgPerWeek:
      Math.abs(targetKgPerWeek - goalKgPerWeek) > allowedKgPerWeek ? targetKgPerWeek : null,
  }
}

/** A weight in the student's units, to a tenth: "207.8 lb". */
export function formatWeight(kg: number, units: Units): string {
  const amount = units === 'imperial' ? kgToPounds(kg) : kg
  return `${amount.toFixed(1)} ${units === 'imperial' ? 'lb' : 'kg'}`
}

/** A weekly change with its sign: "−0.4 lb a week", "+0.2 kg a week", "0.0 lb a week". */
export function formatWeeklyChange(kgPerWeek: number, units: Units): string {
  const amount = units === 'imperial' ? kgToPounds(kgPerWeek) : kgPerWeek
  const rounded = Math.round(amount * 10) / 10
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : ''
  return `${sign}${Math.abs(rounded).toFixed(1)} ${units === 'imperial' ? 'lb' : 'kg'} a week`
}

/** "7:42 am" for a time saved as 24-hour HH:MM. */
export function formatTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number)
  const suffix = hours < 12 ? 'am' : 'pm'
  return `${hours % 12 === 0 ? 12 : hours % 12}:${String(minutes).padStart(2, '0')} ${suffix}`
}

/** How a weigh-in was taken, for lists and the graph: "7:42 am, empty stomach". */
export function describeWeighIn(entry: WeightEntry): string | null {
  const conditions =
    entry.emptyStomach === true
      ? 'empty stomach'
      : entry.emptyStomach === false
        ? 'after eating or drinking'
        : null
  const parts = [entry.time ? formatTime(entry.time) : null, conditions].filter(Boolean)
  return parts.length === 0 ? null : parts.join(', ')
}

/** A weight typed in the student's units, in kilograms; null if it is not a number. */
export function typedWeightKg(text: string, units: Units): number | null {
  if (text.trim() === '') return null
  const amount = Number(text)
  if (!Number.isFinite(amount)) return null
  return units === 'imperial' ? amount * KG_PER_POUND : amount
}

/** The accepted range in the student's units, for the error message. */
export function weightRangeText(units: Units): string {
  return units === 'imperial'
    ? `${Math.ceil(kgToPounds(MIN_WEIGHT_KG))} to ${Math.floor(kgToPounds(MAX_WEIGHT_KG))} lb`
    : `${MIN_WEIGHT_KG} to ${MAX_WEIGHT_KG} kg`
}
