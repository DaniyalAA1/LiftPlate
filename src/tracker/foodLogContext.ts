// Shares the food log with the Today screen and the suggested plate, without passing it
// through each component.

import { createContext, useContext } from 'react'
import type { FoodEntry, NewFood } from './foodLog.ts'

export type FoodLogState = {
  entries: FoodEntry[]
  /** Adds a food and returns the saved entry, so it can be undone. */
  add: (food: NewFood) => FoodEntry
  /** Adds several foods together and returns the saved entries. */
  addAll: (foods: NewFood[]) => FoodEntry[]
  /** Changes a saved food's name or numbers. */
  change: (id: string, food: NewFood) => void
  remove: (id: string) => void
  removeAll: (ids: string[]) => void
}

export const FoodLogContext = createContext<FoodLogState | null>(null)

export function useFoodLog(): FoodLogState {
  const foodLog = useContext(FoodLogContext)
  if (foodLog === null) throw new Error('useFoodLog must be used inside the app')
  return foodLog
}
