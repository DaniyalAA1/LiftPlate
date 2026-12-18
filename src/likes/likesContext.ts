// Shares the student's logged meals, ratings, and what the app has learned from them
// with every screen that needs them, without passing them through each component.

import { createContext, useContext } from 'react'
import type { LikeModel } from './learning.ts'
import type { LikesData, NewLoggedMeal, RatingMoment } from './likesStorage.ts'

export type LikesActions = {
  logMeal: (meal: NewLoggedMeal) => void
  /** Changes what an already logged meal was. */
  changeMeal: (mealId: string, meal: NewLoggedMeal) => void
  unlogMeal: (mealId: string) => void
  /** Records whether a station's line was long for a logged meal. */
  markLongLine: (mealId: string, stationName: string, long: boolean) => void
  rateMeal: (mealId: string, ratingsByDish: Record<string, number | null>) => void
  skipMeal: (mealId: string) => void
  rateDish: (dishName: string, rating: number, date: string) => void
  /** Never suggests this dish again, on any day or at any hall. */
  blockDish: (dishName: string) => void
  /** Lets a blocked dish be suggested again. */
  unblockDish: (dishName: string) => void
  /** Asks about this logged meal now, for a student who has finished eating. */
  rateNow: (mealId: string) => void
  /** Adds a treat to a meal (true), skips one (false), or follows the profile (null). */
  chooseTreat: (date: string, mealName: string, want: boolean | null) => void
}

export type LikesState = {
  data: LikesData
  model: LikeModel
  /** What decides which logged meals are ready to rate. */
  moment: RatingMoment
  actions: LikesActions
}

export const LikesContext = createContext<LikesState | null>(null)

export function useLikes(): LikesState {
  const likes = useContext(LikesContext)
  if (likes === null) throw new Error('useLikes must be used inside the app')
  return likes
}
