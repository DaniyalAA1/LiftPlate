// Workouts the student builds themselves and starts whenever they like. They are kept
// apart from the training plan, so changing or replacing the plan never touches them.

import type { CustomExercise } from './exercises.ts'
import { MAX_NAME_LENGTH, setWeightUnit } from './programEditing.ts'
import {
  blankProgram,
  readCustomExercises,
  readDays,
  type Program,
  type ProgramDay,
} from './programs.ts'
import { finishedSessions, type WeightUnit, type WorkoutSession } from './sessions.ts'
import { uniqueId } from '../tracker/uniqueId.ts'

export type MyWorkouts = {
  workouts: ProgramDay[]
  /** Exercises the student added themselves, kept here so they outlast the plan. */
  customExercises: CustomExercise[]
  /** The unit the starting weights are in. */
  weightUnit: WeightUnit
}

export const MY_WORKOUTS_STORAGE_KEY = 'my-workouts-v1'
export const MAX_MY_WORKOUTS = 30
// Plan days never start with this, so a logged workout shows which kind it came from.
const ID_PREFIX = 'my-workout:'

export const NO_MY_WORKOUTS: MyWorkouts = { workouts: [], customExercises: [], weightUnit: 'lb' }

export function isMyWorkoutId(dayId: string): boolean {
  return dayId.startsWith(ID_PREFIX)
}

function addMissing<Item extends { id: string }>(items: Item[], extra: Item[]): Item[] {
  return [...items, ...extra.filter((item) => !items.some((each) => each.id === item.id))]
}

/**
 * The saved workouts in the shape of a plan, so the plan's editor and workout screen work
 * on them too. Gym and injury settings, and the student's own exercises, come from the
 * real plan when there is one.
 */
export function asProgram(myWorkouts: MyWorkouts, plan: Program | null, unit: WeightUnit): Program {
  const program: Program = {
    ...(plan ?? blankProgram([])),
    templateId: 'custom',
    name: 'My workouts',
    days: myWorkouts.workouts,
    customExercises: addMissing(myWorkouts.customExercises, plan?.customExercises ?? []),
    weightUnit: myWorkouts.weightUnit,
  }
  return setWeightUnit(program, unit)
}

/** The saved workouts after an edit made to their plan shape. */
export function fromProgram(program: Program): MyWorkouts {
  return {
    workouts: program.days,
    customExercises: program.customExercises,
    weightUnit: program.weightUnit,
  }
}

/** Adds an empty workout; returns it with the updated list, or what to fix. */
export function createWorkout(
  program: Program,
  name: string,
  now: Date,
): { program: Program; workoutId: string } | { error: string } {
  const trimmed = name.trim().slice(0, MAX_NAME_LENGTH)
  if (trimmed === '') return { error: 'Give your workout a name, such as Arm day.' }
  if (program.days.some((day) => day.name.toLowerCase() === trimmed.toLowerCase()))
    return { error: `You already have a workout called ${trimmed}.` }
  if (program.days.length >= MAX_MY_WORKOUTS)
    return { error: `You can save ${MAX_MY_WORKOUTS} workouts. Delete one to make room.` }
  const workoutId = uniqueId(`${ID_PREFIX}${now.getTime()}`, program.days)
  return {
    program: {
      ...program,
      days: [...program.days, { id: workoutId, name: trimmed, exercises: [] }],
    },
    workoutId,
  }
}

/** Deletes a saved workout. The times it was done stay in the past workouts. */
export function deleteWorkout(program: Program, workoutId: string): Program {
  return { ...program, days: program.days.filter((day) => day.id !== workoutId) }
}

/** The date this workout was last finished, or null. */
export function lastDone(workoutId: string, sessions: WorkoutSession[]): string | null {
  return finishedSessions(sessions).find((session) => session.dayId === workoutId)?.date ?? null
}

/** This device's saved workouts added to the account's, in the account's unit. */
export function mergeMyWorkouts(device: MyWorkouts, account: MyWorkouts): MyWorkouts {
  if (device.workouts.length === 0) return account
  if (account.workouts.length === 0) return device
  const converted = asProgram(device, null, account.weightUnit)
  return {
    workouts: addMissing(account.workouts, converted.days).slice(0, MAX_MY_WORKOUTS),
    customExercises: addMissing(account.customExercises, converted.customExercises),
    weightUnit: account.weightUnit,
  }
}

/** Keeps the saved workouts that make sense; anything unreadable becomes none. */
export function readMyWorkouts(stored: unknown): MyWorkouts {
  const saved = stored as Partial<MyWorkouts> | null
  if (!saved || typeof saved !== 'object') return NO_MY_WORKOUTS
  const customExercises = readCustomExercises(saved.customExercises)
  return {
    workouts: readDays(saved.workouts, customExercises, MAX_MY_WORKOUTS).filter((workout) =>
      isMyWorkoutId(workout.id),
    ),
    customExercises,
    weightUnit: saved.weightUnit === 'kg' ? 'kg' : 'lb',
  }
}

export function loadMyWorkouts(): MyWorkouts {
  try {
    const saved = localStorage.getItem(MY_WORKOUTS_STORAGE_KEY)
    return saved === null ? NO_MY_WORKOUTS : readMyWorkouts(JSON.parse(saved))
  } catch {
    return NO_MY_WORKOUTS
  }
}

/** Returns false if the browser refused, such as when its storage is full. */
export function saveMyWorkouts(myWorkouts: MyWorkouts): boolean {
  try {
    localStorage.setItem(MY_WORKOUTS_STORAGE_KEY, JSON.stringify(myWorkouts))
    return true
  } catch {
    return false
  }
}
