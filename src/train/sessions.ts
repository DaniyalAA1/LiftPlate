// A workout in progress or finished: the sets the student did, with weight and reps.
// Last time's numbers are the baseline for the next workout: each set starts with them,
// shown grayed, and the student keeps them or changes them.

import { estimateCalories, type NewWorkout } from '../tracker/workouts.ts'
import { uniqueId } from '../tracker/uniqueId.ts'
import type { Program, ProgramDay } from './programs.ts'

export type WeightUnit = 'lb' | 'kg'

export type LoggedSet = {
  /** In the session's unit; null when the student has not typed one and none is known. */
  weight: number | null
  reps: number | null
  done: boolean
}

export type SessionExercise = {
  exerciseId: string
  repMin: number
  repMax: number
  sets: LoggedSet[]
  /** True when the student said going lighter was on purpose, such as for better form. */
  lighterOnPurpose?: boolean
}

export type WorkoutSession = {
  id: string
  /** The day it was done, as YYYY-MM-DD. */
  date: string
  dayId: string
  dayName: string
  unit: WeightUnit
  startedAt: string
  /** Null while the workout is still going. */
  finishedAt: string | null
  exercises: SessionExercise[]
}

export const SESSIONS_STORAGE_KEY = 'training-sessions-v1'
export const MAX_WEIGHT = 2000
export const MAX_SET_REPS = 200
export const MAX_SETS_PER_EXERCISE = 12
/** Plates jump by 5 lb (two 2.5s) or 2.5 kg (two 1.25s). */
export const WEIGHT_STEP: Record<WeightUnit, number> = { lb: 5, kg: 2.5 }
const KG_PER_LB = 0.45359237

/** A weight in another unit, rounded to the nearest half pound or quarter kilogram. */
export function convertWeight(weight: number, from: WeightUnit, to: WeightUnit): number {
  if (from === to) return weight
  const converted = from === 'lb' ? weight * KG_PER_LB : weight / KG_PER_LB
  const step = to === 'lb' ? 0.5 : 0.25
  return Math.round(converted / step) * step
}

/** "135 lb", converted to the unit wanted, for labels. */
export function formatWeight(weight: number, from: WeightUnit, to: WeightUnit): string {
  return `${convertWeight(weight, from, to)} ${to}`
}

/** The finished workouts, newest first. */
export function finishedSessions(sessions: WorkoutSession[]): WorkoutSession[] {
  return sessions
    .filter((session) => session.finishedAt !== null)
    .sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''))
}

export function activeSession(sessions: WorkoutSession[]): WorkoutSession | null {
  return sessions.find((session) => session.finishedAt === null) ?? null
}

/**
 * The plan day that comes next: the one after the day of the last finished workout, so
 * a missed Monday still leaves Upper A next rather than skipping it.
 */
export function nextDay(program: Program, sessions: WorkoutSession[]): ProgramDay {
  const last = finishedSessions(sessions).find((session) =>
    program.days.some((day) => day.id === session.dayId),
  )
  if (!last) return program.days[0]
  const index = program.days.findIndex((day) => day.id === last.dayId)
  return program.days[(index + 1) % program.days.length]
}

/** The finished workouts where a set of this exercise was done, newest first. */
export function workoutsWith(exerciseId: string, sessions: WorkoutSession[]): WorkoutSession[] {
  return finishedSessions(sessions).filter((session) =>
    session.exercises.find((each) => each.exerciseId === exerciseId)?.sets.some((set) => set.done),
  )
}

/** The sets done with a weight or reps, from the last finished workout with this exercise. */
export function lastTime(
  exerciseId: string,
  sessions: WorkoutSession[],
): { sets: LoggedSet[]; unit: WeightUnit; date: string } | null {
  const [session] = workoutsWith(exerciseId, sessions)
  const exercise = session?.exercises.find((each) => each.exerciseId === exerciseId)
  if (!exercise) return null
  return {
    sets: exercise.sets.filter((set) => set.done),
    unit: session.unit,
    date: session.date,
  }
}

/**
 * The heaviest set ever done of this exercise, in the unit wanted, or null when none had
 * a weight. At the same weight, more reps wins. Sets with fewer than minReps do not count.
 */
export function heaviestSet(
  exerciseId: string,
  sessions: WorkoutSession[],
  unit: WeightUnit,
  minReps = 1,
): { weight: number; reps: number; date: string } | null {
  let heaviest: { weight: number; reps: number; date: string } | null = null
  for (const session of finishedSessions(sessions))
    for (const exercise of session.exercises) {
      if (exercise.exerciseId !== exerciseId) continue
      for (const set of exercise.sets) {
        if (!set.done || !set.weight || !set.reps || set.reps < minReps) continue
        const weight = convertWeight(set.weight, session.unit, unit)
        if (
          !heaviest ||
          weight > heaviest.weight ||
          (weight === heaviest.weight && set.reps > heaviest.reps)
        )
          heaviest = { weight, reps: set.reps, date: session.date }
      }
    }
  return heaviest
}

/** "135 lb × 8", or "8 reps" for a set with no weight, such as push-ups. */
export function describeSet(
  set: Pick<LoggedSet, 'weight' | 'reps'>,
  from: WeightUnit,
  to: WeightUnit,
): string {
  if (!set.weight) return `${set.reps ?? 0} reps`
  return `${formatWeight(set.weight, from, to)} × ${set.reps ?? 0}`
}

export type SetBaseline = { weight: number | null; reps: number | null }

/**
 * What each set starts with, grayed: last time's weight and reps for the same set (or its
 * last set, when there are more sets now), in this workout's unit. With no history the
 * plan's starting weight is used, and reps are left for the student.
 */
export function baselines(
  planned: { exerciseId: string; sets: number; startWeight: number | null },
  planUnit: WeightUnit,
  unit: WeightUnit,
  sessions: WorkoutSession[],
): SetBaseline[] {
  const previous = lastTime(planned.exerciseId, sessions)
  return Array.from({ length: planned.sets }, (_, index) => {
    if (previous) {
      const set = previous.sets[Math.min(index, previous.sets.length - 1)]
      return {
        weight: set.weight === null ? null : convertWeight(set.weight, previous.unit, unit),
        reps: set.reps,
      }
    }
    return {
      weight:
        planned.startWeight === null ? null : convertWeight(planned.startWeight, planUnit, unit),
      reps: null,
    }
  })
}

export type LighterLastTime = {
  /** The heaviest set from last time, and the one to get back to. */
  last: { weight: number; reps: number }
  before: { weight: number; reps: number }
  /** What each of today's sets would weigh, going by the workout with the heavier set. */
  weights: (number | null)[]
}

/**
 * Whether last time was lighter than a weight the student had reached, so a drop nobody
 * meant does not quietly become the new normal. It lasts until they match that weight, or
 * say lighter was on purpose, which makes the lighter weight the one to keep.
 *
 * Heaviest sets are compared, so a light warm-up is not a drop. Only a weight lifted for at
 * least the bottom of the rep range is worth getting back to, so one heavy try is not.
 */
export function lighterLastTime(
  planned: { exerciseId: string; repMin: number; setCount: number },
  sessions: WorkoutSession[],
  unit: WeightUnit,
): LighterLastTime | null {
  const { exerciseId, repMin, setCount } = planned
  const workouts = workoutsWith(exerciseId, sessions)
  const last = workouts.length > 0 ? heaviestSet(exerciseId, [workouts[0]], unit) : null
  if (!last) return null

  let before: { weight: number; reps: number } | null = null
  let workoutBefore = workouts[0]
  for (const workout of [...workouts].reverse()) {
    const heaviest = heaviestSet(exerciseId, [workout], unit)
    const inRange = heaviestSet(exerciseId, [workout], unit, repMin)
    const onPurpose = workout.exercises.find(
      (each) => each.exerciseId === exerciseId,
    )?.lighterOnPurpose
    if (onPurpose && before && heaviest && heaviest.weight < before.weight) {
      before = heaviest
      workoutBefore = workout
    } else if (inRange && (!before || inRange.weight >= before.weight)) {
      before = inRange
      workoutBefore = workout
    }
  }
  if (!before || last.weight >= before.weight) return null

  const heaviestAllowed = before.weight
  const weights = baselines({ exerciseId, sets: setCount, startWeight: null }, unit, unit, [
    workoutBefore,
  ]).map(({ weight }) => (weight === null ? null : Math.min(weight, heaviestAllowed)))
  return { last, before, weights }
}

/** Records whether going lighter on this exercise is on purpose, such as for better form. */
export function setLighterOnPurpose(
  session: WorkoutSession,
  exerciseIndex: number,
  lighterOnPurpose: boolean,
): WorkoutSession {
  return {
    ...session,
    exercises: session.exercises.map((exercise, index) =>
      index === exerciseIndex ? { ...exercise, lighterOnPurpose } : exercise,
    ),
  }
}

/**
 * A set with nothing to go by from last time starts from the set above it in this
 * workout, so after typing 135 on a first set the next ones suggest 135 too.
 */
export function withinWorkoutBaseline(
  baseline: SetBaseline,
  sets: LoggedSet[],
  setIndex: number,
): SetBaseline {
  let { weight, reps } = baseline
  for (let index = setIndex - 1; index >= 0 && (weight === null || reps === null); index--) {
    weight ??= sets[index].weight
    reps ??= sets[index].reps
  }
  return { weight, reps }
}

/** A new workout for a plan day, with every set empty so the baselines show through. */
export function startSession(
  program: Program,
  day: ProgramDay,
  date: string,
  sessions: WorkoutSession[],
  now: Date,
): WorkoutSession {
  return {
    id: uniqueId(`session-${date}-${now.getTime()}`, sessions),
    date,
    dayId: day.id,
    dayName: day.name,
    unit: program.weightUnit,
    startedAt: now.toISOString(),
    finishedAt: null,
    exercises: day.exercises.map((planned) => ({
      exerciseId: planned.exerciseId,
      repMin: planned.repMin,
      repMax: planned.repMax,
      sets: Array.from({ length: planned.sets }, () => ({ weight: null, reps: null, done: false })),
    })),
  }
}

function changeSets(
  session: WorkoutSession,
  exerciseIndex: number,
  change: (sets: LoggedSet[]) => LoggedSet[],
): WorkoutSession {
  return {
    ...session,
    exercises: session.exercises.map((exercise, index) =>
      index === exerciseIndex ? { ...exercise, sets: change(exercise.sets) } : exercise,
    ),
  }
}

/** A weight or rep count kept in range: none below zero, none absurdly high. */
function cleanNumber(value: number | null, max: number, step: number): number | null {
  if (value === null || !Number.isFinite(value)) return null
  const rounded = Math.round(value / step) * step
  return Math.min(max, Math.max(0, rounded))
}

/** A typed weight, rounded to the quarter and kept in range. */
export function cleanWeight(weight: number | null): number | null {
  return cleanNumber(weight, MAX_WEIGHT, 0.25)
}

/** A typed rep count, as a whole number kept in range. */
export function cleanReps(reps: number | null): number | null {
  return cleanNumber(reps, MAX_SET_REPS, 1)
}

/** Changes a set's weight or reps; a blank (null) falls back to the baseline again. */
export function updateSet(
  session: WorkoutSession,
  exerciseIndex: number,
  setIndex: number,
  change: Partial<Pick<LoggedSet, 'weight' | 'reps'>>,
): WorkoutSession {
  return changeSets(session, exerciseIndex, (sets) =>
    sets.map((set, index) => {
      if (index !== setIndex) return set
      return {
        ...set,
        weight: 'weight' in change ? cleanWeight(change.weight ?? null) : set.weight,
        reps: 'reps' in change ? cleanReps(change.reps ?? null) : set.reps,
      }
    }),
  )
}

/** Moves a set's weight up or down a plate step, from what it shows (typed or baseline). */
export function stepWeight(
  session: WorkoutSession,
  exerciseIndex: number,
  setIndex: number,
  baseline: SetBaseline,
  direction: -1 | 1,
): WorkoutSession {
  const set = session.exercises[exerciseIndex].sets[setIndex]
  const shown = set.weight ?? baseline.weight ?? 0
  return updateSet(session, exerciseIndex, setIndex, {
    weight: Math.max(0, shown + direction * WEIGHT_STEP[session.unit]),
  })
}

/**
 * Checks a set off, keeping the baseline for anything left blank (tapping ✓ on a set
 * with last time's numbers means "same as last time"). Unchecking keeps what was typed.
 * Reps with no history and none typed fall back to the bottom of the range.
 */
export function toggleSetDone(
  session: WorkoutSession,
  exerciseIndex: number,
  setIndex: number,
  baseline: SetBaseline,
): WorkoutSession {
  const exercise = session.exercises[exerciseIndex]
  return changeSets(session, exerciseIndex, (sets) =>
    sets.map((set, index) => {
      if (index !== setIndex) return set
      if (set.done) return { ...set, done: false }
      return {
        weight: set.weight ?? baseline.weight,
        reps: set.reps ?? baseline.reps ?? exercise.repMin,
        done: true,
      }
    }),
  )
}

/**
 * Swaps an exercise for today only (the machine is taken, or something hurts), keeping
 * the number of sets. Its sets start fresh, since numbers from a different lift do not
 * carry over.
 */
export function swapSessionExercise(
  session: WorkoutSession,
  exerciseIndex: number,
  exerciseId: string,
): WorkoutSession {
  return {
    ...session,
    exercises: session.exercises.map((exercise, index) =>
      index === exerciseIndex
        ? {
            ...exercise,
            exerciseId,
            lighterOnPurpose: undefined,
            sets: exercise.sets.map(() => ({ weight: null, reps: null, done: false })),
          }
        : exercise,
    ),
  }
}

/** Adds a set like the last one, up to a limit. */
export function addSet(session: WorkoutSession, exerciseIndex: number): WorkoutSession {
  return changeSets(session, exerciseIndex, (sets) =>
    sets.length >= MAX_SETS_PER_EXERCISE
      ? sets
      : [...sets, { weight: null, reps: null, done: false }],
  )
}

/** Removes the last set not yet done; an exercise keeps at least one set. */
export function removeSet(session: WorkoutSession, exerciseIndex: number): WorkoutSession {
  return changeSets(session, exerciseIndex, (sets) => {
    if (sets.length <= 1) return sets
    const lastOpen = sets.map((set) => set.done).lastIndexOf(false)
    return lastOpen === -1 ? sets : sets.filter((_, index) => index !== lastOpen)
  })
}

export function doneSetCount(session: WorkoutSession): number {
  return session.exercises.reduce(
    (sum, exercise) => sum + exercise.sets.filter((set) => set.done).length,
    0,
  )
}

/** Total weight moved: weight × reps over the sets done. */
export function sessionVolume(session: WorkoutSession): number {
  return session.exercises.reduce(
    (sum, exercise) =>
      sum +
      exercise.sets
        .filter((set) => set.done)
        .reduce((setSum, set) => setSum + (set.weight ?? 0) * (set.reps ?? 0), 0),
    0,
  )
}

/**
 * Minutes the workout took. A workout left open for hours (the phone went in a pocket)
 * counts at most 4 minutes a set done, with half an hour at least, so it does not claim
 * hours of lifting.
 */
export function sessionMinutes(session: WorkoutSession, finishedAt: Date): number {
  const elapsed = (finishedAt.getTime() - new Date(session.startedAt).getTime()) / 60000
  const cap = Math.max(30, doneSetCount(session) * 4)
  return Math.max(1, Math.min(300, cap, Math.round(elapsed)))
}

/**
 * Finishes the workout and gives the workout-log entry for it, so its calories reach the
 * day's targets like any logged workout. Weightlifting is counted at moderate effort.
 */
export function finishSession(
  session: WorkoutSession,
  now: Date,
  weightKg: number | null,
): { session: WorkoutSession; workout: NewWorkout | null } {
  const finished = { ...session, finishedAt: now.toISOString() }
  if (weightKg === null || doneSetCount(session) === 0) return { session: finished, workout: null }
  const minutes = sessionMinutes(session, now)
  return {
    session: finished,
    workout: {
      date: session.date,
      activity: 'lifting',
      minutes,
      intensity: 'moderate',
      calories: estimateCalories('lifting', 'moderate', minutes, weightKg),
      caloriesFromDevice: false,
    },
  }
}

/**
 * The best set's estimated one-rep max (Epley: weight × (1 + reps ÷ 30)) for each finished
 * workout with this exercise, oldest first, for the progress chart.
 */
export function strengthHistory(
  exerciseId: string,
  sessions: WorkoutSession[],
  unit: WeightUnit,
): { date: string; oneRepMax: number; best: LoggedSet }[] {
  const points: { date: string; oneRepMax: number; best: LoggedSet }[] = []
  for (const session of [...finishedSessions(sessions)].reverse()) {
    const exercise = session.exercises.find((each) => each.exerciseId === exerciseId)
    let best: { oneRepMax: number; set: LoggedSet } | null = null
    for (const set of exercise?.sets ?? []) {
      if (!set.done || !set.weight || !set.reps) continue
      const weight = convertWeight(set.weight, session.unit, unit)
      const oneRepMax = set.reps === 1 ? weight : weight * (1 + set.reps / 30)
      if (!best || oneRepMax > best.oneRepMax) best = { oneRepMax, set: { ...set, weight } }
    }
    if (best)
      points.push({ date: session.date, oneRepMax: Math.round(best.oneRepMax), best: best.set })
  }
  return points
}

function isLoggedSet(value: unknown): value is LoggedSet {
  const set = value as LoggedSet
  const okNumber = (number: unknown, max: number) =>
    number === null || (typeof number === 'number' && number >= 0 && number <= max)
  return (
    typeof set === 'object' &&
    set !== null &&
    okNumber(set.weight, MAX_WEIGHT) &&
    okNumber(set.reps, MAX_SET_REPS) &&
    typeof set.done === 'boolean'
  )
}

function readSession(value: unknown): WorkoutSession | null {
  const session = value as WorkoutSession
  if (
    typeof session?.id !== 'string' ||
    typeof session.date !== 'string' ||
    typeof session.dayId !== 'string' ||
    typeof session.dayName !== 'string' ||
    (session.unit !== 'lb' && session.unit !== 'kg') ||
    typeof session.startedAt !== 'string' ||
    (session.finishedAt !== null && typeof session.finishedAt !== 'string') ||
    !Array.isArray(session.exercises)
  )
    return null
  return {
    ...session,
    exercises: session.exercises
      .filter(
        (exercise) =>
          typeof exercise?.exerciseId === 'string' &&
          Number.isInteger(exercise.repMin) &&
          Number.isInteger(exercise.repMax) &&
          Array.isArray(exercise.sets),
      )
      .map((exercise) => ({
        exerciseId: exercise.exerciseId,
        repMin: exercise.repMin,
        repMax: exercise.repMax,
        sets: exercise.sets.filter(isLoggedSet).slice(0, MAX_SETS_PER_EXERCISE),
        ...(exercise.lighterOnPurpose === true && { lighterOnPurpose: true }),
      })),
  }
}

/** Keeps the workouts that make sense; only the newest unfinished one stays open. */
export function readSessions(stored: unknown): WorkoutSession[] {
  if (!Array.isArray(stored)) return []
  const sessions = stored.map(readSession).filter((session) => session !== null)
  const open = sessions.filter((session) => session.finishedAt === null)
  const keepOpen = open.at(-1)
  return sessions.filter((session) => session.finishedAt !== null || session === keepOpen)
}

export function loadSessions(): WorkoutSession[] {
  try {
    const saved = localStorage.getItem(SESSIONS_STORAGE_KEY)
    return saved === null ? [] : readSessions(JSON.parse(saved))
  } catch {
    return []
  }
}

export function saveSessions(sessions: WorkoutSession[]): boolean {
  try {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions))
    return true
  } catch {
    return false
  }
}

export type PersonalBest = { exerciseId: string; weight: number; reps: number }

/**
 * The exercises where this workout's best set beat every earlier one (by estimated one-rep
 * max). An exercise done for the first time is not a "best", as there is nothing to beat.
 */
export function personalBests(session: WorkoutSession, earlier: WorkoutSession[]): PersonalBest[] {
  const bests: PersonalBest[] = []
  for (const exercise of session.exercises) {
    const before = strengthHistory(exercise.exerciseId, earlier, session.unit)
    if (before.length === 0) continue
    const now = strengthHistory(
      exercise.exerciseId,
      [{ ...session, finishedAt: 'now' }],
      session.unit,
    )
    const previousBest = Math.max(...before.map((point) => point.oneRepMax))
    if (now.length > 0 && now[0].oneRepMax > previousBest)
      bests.push({
        exerciseId: exercise.exerciseId,
        weight: now[0].best.weight ?? 0,
        reps: now[0].best.reps ?? 0,
      })
  }
  return bests
}
