// Keeps the student's workouts, estimates the calories each one burned, and works out how
// much they add to the day's targets. Stored in this browser like the food log; a
// signed-in student's copy also syncs to their account (see src/account/).

import type { Profile } from '../profile/profileTypes.ts'
import { calculateTargets, type Targets } from '../profile/targets.ts'
import type { MealBudget } from '../plan/plateBuilder.ts'
import { uniqueId } from './uniqueId.ts'

export type Intensity = 'easy' | 'moderate' | 'hard'

export const INTENSITIES: { value: Intensity; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'hard', label: 'Hard' },
]

export type ActivityKind =
  | 'lifting'
  | 'running'
  | 'cycling'
  | 'swimming'
  | 'walking'
  | 'teamSport'
  | 'hiit'
  | 'cardioMachine'
  | 'yoga'

/**
 * Energy cost in METs (multiples of resting) for easy, moderate, and hard effort, from
 * the Compendium of Physical Activities (Ainsworth et al., 2011 and the 2024 update).
 * For example, running is 8.3 at 5 mph, 9.8 at 6 mph, and 11.5 at 7.5 mph.
 */
export const ACTIVITIES: {
  value: ActivityKind
  label: string
  mets: Record<Intensity, number>
}[] = [
  { value: 'lifting', label: 'Weightlifting', mets: { easy: 3.5, moderate: 5, hard: 6 } },
  { value: 'running', label: 'Running', mets: { easy: 8.3, moderate: 9.8, hard: 11.5 } },
  { value: 'cycling', label: 'Cycling', mets: { easy: 6.8, moderate: 8, hard: 10 } },
  { value: 'swimming', label: 'Swimming laps', mets: { easy: 5.8, moderate: 8.3, hard: 9.8 } },
  { value: 'walking', label: 'Walking', mets: { easy: 3, moderate: 3.5, hard: 5 } },
  {
    value: 'teamSport',
    label: 'Basketball, soccer, or another sport',
    mets: { easy: 6, moderate: 8, hard: 10 },
  },
  {
    value: 'hiit',
    label: 'HIIT or circuit training',
    mets: { easy: 5, moderate: 8, hard: 9 },
  },
  {
    value: 'cardioMachine',
    label: 'Elliptical, stair climber, or rower',
    mets: { easy: 5, moderate: 7, hard: 9 },
  },
  { value: 'yoga', label: 'Yoga or stretching', mets: { easy: 2.5, moderate: 3, hard: 4 } },
]

export type WorkoutEntry = {
  id: string
  /** The day of the workout, as YYYY-MM-DD. */
  date: string
  activity: ActivityKind
  minutes: number
  intensity: Intensity
  /**
   * Calories burned beyond resting, which the targets already count. From the MET
   * estimate, or the student's watch or machine when they typed one in.
   */
  calories: number
  /** True when the calories came from the student's watch or machine. */
  caloriesFromDevice: boolean
  /** When it was added, as an ISO timestamp. */
  loggedAt: string
}

export type NewWorkout = Omit<WorkoutEntry, 'id' | 'loggedAt'>

/** How much of a workout's calories the day's targets add back. */
export type WorkoutCalorieStyle = 'half' | 'all' | 'trackOnly'

export const WORKOUT_CALORIE_STYLES: { value: WorkoutCalorieStyle; label: string }[] = [
  { value: 'half', label: 'Eat back half (recommended)' },
  { value: 'all', label: 'Eat back all of it' },
  { value: 'trackOnly', label: 'Just track them; keep my targets' },
]

const EAT_BACK_SHARE: Record<WorkoutCalorieStyle, number> = { half: 0.5, all: 1, trackOnly: 0 }

export const WORKOUT_STORAGE_KEY = 'workouts-v1'
export const MAX_WORKOUT_MINUTES = 300
export const MAX_WORKOUT_CALORIES = 2500
const RECENT_WORKOUTS_SHOWN = 4
const CALORIES_PER_GRAM_CARB = 4

export function activityKind(value: ActivityKind) {
  return ACTIVITIES.find((activity) => activity.value === value) ?? ACTIVITIES[0]
}

/**
 * Calories burned beyond resting: (METs − 1) × body weight in kg × hours. One MET is
 * resting, which the daily targets already include, so it is taken out.
 */
export function estimateCalories(
  activity: ActivityKind,
  intensity: Intensity,
  minutes: number,
  weightKg: number,
): number {
  const mets = activityKind(activity).mets[intensity]
  return Math.round((mets - 1) * weightKg * (minutes / 60))
}

function isValidWorkout(value: unknown): value is WorkoutEntry {
  const entry = value as WorkoutEntry
  return (
    typeof entry?.id === 'string' &&
    typeof entry.date === 'string' &&
    ACTIVITIES.some((activity) => activity.value === entry.activity) &&
    INTENSITIES.some((intensity) => intensity.value === entry.intensity) &&
    typeof entry.minutes === 'number' &&
    entry.minutes > 0 &&
    entry.minutes <= MAX_WORKOUT_MINUTES &&
    typeof entry.calories === 'number' &&
    entry.calories >= 0 &&
    entry.calories <= MAX_WORKOUT_CALORIES &&
    typeof entry.caloriesFromDevice === 'boolean' &&
    typeof entry.loggedAt === 'string'
  )
}

/** Keeps the workouts that make sense, from storage or an account. */
export function readWorkouts(stored: unknown): WorkoutEntry[] {
  return Array.isArray(stored) ? stored.filter(isValidWorkout) : []
}

export function loadWorkouts(): WorkoutEntry[] {
  try {
    const saved = localStorage.getItem(WORKOUT_STORAGE_KEY)
    return saved === null ? [] : readWorkouts(JSON.parse(saved))
  } catch {
    return []
  }
}

/** Saves the workouts. Returns false if the browser refused, such as in private mode. */
export function saveWorkouts(entries: WorkoutEntry[]): boolean {
  try {
    localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}

export function addWorkout(entries: WorkoutEntry[], workout: NewWorkout, now: Date) {
  const entry: WorkoutEntry = {
    ...workout,
    id: uniqueId(`workout-${workout.date}-${now.getTime()}`, entries),
    loggedAt: now.toISOString(),
  }
  return [...entries, entry]
}

export function removeWorkout(entries: WorkoutEntry[], id: string): WorkoutEntry[] {
  return entries.filter((entry) => entry.id !== id)
}

export function workoutsOn(entries: WorkoutEntry[], date: string): WorkoutEntry[] {
  return entries.filter((entry) => entry.date === date)
}

/** Workouts logged before, newest first, each kind and length once, for one-tap logging. */
export function recentWorkouts(entries: WorkoutEntry[]): WorkoutEntry[] {
  const seen = new Set<string>()
  const recent: WorkoutEntry[] = []
  for (const entry of [...entries].reverse()) {
    const key = `${entry.activity}-${entry.minutes}-${entry.intensity}`
    if (seen.has(key)) continue
    seen.add(key)
    recent.push(entry)
    if (recent.length === RECENT_WORKOUTS_SHOWN) break
  }
  return recent
}

export type WeekSummary = { workouts: number; minutes: number; calories: number }

/** The workouts in the Monday-to-Sunday week that starts on weekStartDate. */
export function weekSummary(
  entries: WorkoutEntry[],
  weekStartDate: string,
  weekOf: (date: string) => string,
): WeekSummary {
  const week = entries.filter((entry) => weekOf(entry.date) === weekStartDate)
  return {
    workouts: week.length,
    minutes: week.reduce((sum, entry) => sum + entry.minutes, 0),
    calories: week.reduce((sum, entry) => sum + entry.calories, 0),
  }
}

export type WorkoutBonus = {
  /** Calories burned in today's workouts. */
  burned: number
  /** How many of them the day's targets add back. */
  added: number
}

export function workoutBonus(
  entries: WorkoutEntry[],
  date: string,
  style: WorkoutCalorieStyle,
): WorkoutBonus {
  const burned = workoutsOn(entries, date).reduce((sum, entry) => sum + entry.calories, 0)
  return { burned, added: Math.round(burned * EAT_BACK_SHARE[style]) }
}

/**
 * The day's targets with its workouts added back. The added calories go to carbs, which
 * fuel training and refill the muscles afterward; protein is already set by body weight,
 * and fiber follows the calories as usual.
 */
export function targetsForDay(profile: Profile, entries: WorkoutEntry[], date: string): Targets {
  const targets = calculateTargets(profile)
  const { added } = workoutBonus(entries, date, profile.workoutCalories)
  if (added === 0) return targets
  return {
    ...targets,
    calories: targets.calories + added,
    carbGrams: targets.carbGrams + Math.round(added / CALORIES_PER_GRAM_CARB),
  }
}

/**
 * A meal's budget with its part of the day's workout calories added. They go to carbs,
 * which fuel training and refill the muscles; fiber follows the calories as usual.
 */
export function withWorkoutCalories(budget: MealBudget, calories: number): MealBudget {
  if (calories <= 0) return budget
  return {
    ...budget,
    calories: budget.calories + calories,
    carbGrams: budget.carbGrams + calories / CALORIES_PER_GRAM_CARB,
    fiberGrams: budget.fiberGrams * ((budget.calories + calories) / budget.calories),
  }
}

export type WorkoutFormValues = {
  activity: ActivityKind
  minutes: string
  intensity: Intensity
  /** From a watch or machine; blank to use the estimate. */
  deviceCalories: string
}

export const EMPTY_WORKOUT_FORM: WorkoutFormValues = {
  activity: 'lifting',
  minutes: '',
  intensity: 'moderate',
  deviceCalories: '',
}

/** Checks a workout typed in. Minutes are required; calories from a device are optional. */
export function readWorkoutForm(
  values: WorkoutFormValues,
  date: string,
  weightKg: number,
): { workout: NewWorkout } | { error: string } {
  const minutes = Number(values.minutes)
  if (values.minutes.trim() === '' || !Number.isFinite(minutes) || minutes <= 0)
    return { error: 'Enter how many minutes you worked out.' }
  if (Math.round(minutes) < 1) return { error: 'Enter at least 1 minute.' }
  if (minutes > MAX_WORKOUT_MINUTES)
    return { error: `Enter ${MAX_WORKOUT_MINUTES} minutes or fewer, or log it in parts.` }
  let calories = estimateCalories(values.activity, values.intensity, minutes, weightKg)
  const fromDevice = values.deviceCalories.trim() !== ''
  if (fromDevice) {
    const typed = Number(values.deviceCalories)
    if (!Number.isFinite(typed) || typed <= 0 || typed > MAX_WORKOUT_CALORIES)
      return {
        error: `Calories from your watch must be from 1 to ${MAX_WORKOUT_CALORIES.toLocaleString('en-US')}, or blank.`,
      }
    calories = Math.round(typed)
  }
  return {
    workout: {
      date,
      activity: values.activity,
      minutes: Math.round(minutes),
      intensity: values.intensity,
      calories,
      caloriesFromDevice: fromDevice,
    },
  }
}
