// Shares the workout log with the Today screen and the suggested plate, without passing it
// through each component.

import { createContext, useContext } from 'react'
import type { NewWorkout, WorkoutEntry } from './workouts.ts'

export type WorkoutLogState = {
  entries: WorkoutEntry[]
  /** Adds a workout and returns the saved entry, so it can be undone. */
  add: (workout: NewWorkout) => WorkoutEntry
  remove: (id: string) => void
}

export const WorkoutLogContext = createContext<WorkoutLogState | null>(null)

export function useWorkoutLog(): WorkoutLogState {
  const workoutLog = useContext(WorkoutLogContext)
  if (workoutLog === null) throw new Error('useWorkoutLog must be used inside the app')
  return workoutLog
}
