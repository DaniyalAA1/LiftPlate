// What to do at the gym today: the last workout finished, and what logically follows it.
// The plan's rotation goes by the last plan day done, not the weekday, so a missed day
// (a travel day, say) is still next. Without a plan, saved workouts rotate in list order.

import { isMyWorkoutId } from './myWorkouts.ts'
import type { Program, ProgramDay } from './programs.ts'
import { finishedSessions, nextDay, type WorkoutSession } from './sessions.ts'

export type WorkoutChoice = { day: ProgramDay; source: Program; mine: boolean }

/** The most recent finished workout of any kind, or null before the first one. */
export function lastWorkout(sessions: WorkoutSession[]): WorkoutSession | null {
  return finishedSessions(sessions)[0] ?? null
}

/** The saved workout after the last one done, in list order; the first before any. */
export function nextMyWorkout(myWorkouts: Program, sessions: WorkoutSession[]): ProgramDay | null {
  const workouts = myWorkouts.days.filter((day) => day.exercises.length > 0)
  if (workouts.length === 0) return null
  const last = finishedSessions(sessions).find((session) =>
    workouts.some((day) => day.id === session.dayId),
  )
  if (!last) return workouts[0]
  const index = workouts.findIndex((day) => day.id === last.dayId)
  return workouts[(index + 1) % workouts.length]
}

/** Every plan day, then every saved workout with exercises, to choose from. */
export function workoutChoices(program: Program | null, myWorkouts: Program): WorkoutChoice[] {
  return [
    ...(program?.days ?? []).map((day) => ({ day, source: program!, mine: false })),
    ...myWorkouts.days
      .filter((day) => day.exercises.length > 0 && isMyWorkoutId(day.id))
      .map((day) => ({ day, source: myWorkouts, mine: true })),
  ]
}

/** What comes next: the plan's next day when there is a plan, else the next saved workout. */
export function upNext(
  program: Program | null,
  myWorkouts: Program,
  sessions: WorkoutSession[],
): WorkoutChoice | null {
  if (program && program.days.length > 0)
    return { day: nextDay(program, sessions), source: program, mine: false }
  const mine = nextMyWorkout(myWorkouts, sessions)
  return mine ? { day: mine, source: myWorkouts, mine: true } : null
}
