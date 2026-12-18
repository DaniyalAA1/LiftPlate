// Everything a student's account holds, and how it moves between this browser's storage
// and the account. Each browser keeps its own copy, so the app opens without waiting.

import { findHall, loadUsualHallId, saveUsualHallId, USUAL_HALL_KEY } from '../diningHalls.ts'
import {
  LIKES_STORAGE_KEY,
  loadLikes,
  mergeBlocked,
  NO_LIKES,
  readLikes,
  saveLikes,
  type LikesData,
} from '../likes/likesStorage.ts'
import {
  loadProfile,
  PROFILE_STORAGE_KEY,
  readStoredProfile,
  saveProfile,
} from '../profile/profileStorage.ts'
import type { Profile } from '../profile/profileTypes.ts'
import {
  FOOD_LOG_STORAGE_KEY,
  loadFoodLog,
  readFoodLog,
  saveFoodLog,
  type FoodEntry,
} from '../tracker/foodLog.ts'
import {
  loadWorkouts,
  readWorkouts,
  saveWorkouts,
  WORKOUT_STORAGE_KEY,
  type WorkoutEntry,
} from '../tracker/workouts.ts'
import {
  loadSavedFoods,
  mergeSavedFoods,
  readSavedFoods,
  saveSavedFoods,
  SAVED_FOODS_STORAGE_KEY,
  type SavedFood,
} from '../tracker/savedFoods.ts'
import {
  loadMyWorkouts,
  mergeMyWorkouts,
  MY_WORKOUTS_STORAGE_KEY,
  NO_MY_WORKOUTS,
  readMyWorkouts,
  saveMyWorkouts,
  type MyWorkouts,
} from '../train/myWorkouts.ts'
import { loadProgram, PROGRAM_STORAGE_KEY, saveProgram } from '../train/programStorage.ts'
import { readProgram, type Program } from '../train/programs.ts'
import {
  loadWeightLog,
  mergeWeightLogs,
  readWeightLog,
  saveWeightLog,
  WEIGHT_LOG_STORAGE_KEY,
  type WeightEntry,
} from '../trends/weightLog.ts'
import {
  loadSessions,
  readSessions,
  saveSessions,
  SESSIONS_STORAGE_KEY,
  type WorkoutSession,
} from '../train/sessions.ts'

export type AccountData = {
  profile: Profile | null
  usualHallId: string | null
  likes: LikesData
  foodLog: FoodEntry[]
  workouts: WorkoutEntry[]
  trainingPlan: Program | null
  trainingSessions: WorkoutSession[]
  myWorkouts: MyWorkouts
  weightLog: WeightEntry[]
  savedFoods: SavedFood[]
}

export const NO_ACCOUNT_DATA: AccountData = {
  profile: null,
  usualHallId: null,
  likes: NO_LIKES,
  foodLog: [],
  workouts: [],
  trainingPlan: null,
  trainingSessions: [],
  myWorkouts: NO_MY_WORKOUTS,
  weightLog: [],
  savedFoods: [],
}

export function hasAnyData(data: AccountData): boolean {
  return (
    data.profile !== null ||
    data.usualHallId !== null ||
    data.likes.meals.length > 0 ||
    data.likes.ratings.length > 0 ||
    data.likes.blocked.length > 0 ||
    data.foodLog.length > 0 ||
    data.workouts.length > 0 ||
    data.trainingPlan !== null ||
    data.trainingSessions.length > 0 ||
    data.myWorkouts.workouts.length > 0 ||
    data.weightLog.length > 0 ||
    data.savedFoods.length > 0
  )
}

/** Keeps the parts of an account's record that make sense, like loading from storage. */
export function readAccountData(stored: unknown): AccountData {
  const data = (stored ?? {}) as Partial<Record<keyof AccountData, unknown>>
  return {
    profile: data.profile ? readStoredProfile(JSON.stringify(data.profile)) : null,
    usualHallId: findHall(data.usualHallId as string | null)?.id ?? null,
    likes: readLikes(data.likes),
    foodLog: readFoodLog(data.foodLog),
    workouts: readWorkouts(data.workouts),
    trainingPlan: readProgram(data.trainingPlan),
    trainingSessions: readSessions(data.trainingSessions),
    myWorkouts: readMyWorkouts(data.myWorkouts),
    weightLog: readWeightLog(data.weightLog),
    savedFoods: readSavedFoods(data.savedFoods),
  }
}

function newItems<Item>(current: Item[], added: Item[], sameItem: (a: Item, b: Item) => boolean) {
  return added.filter((item) => !current.some((existing) => sameItem(existing, item)))
}

/**
 * This device's data moved into an account: its profile, usual hall, and training plan are
 * used, and its meals, ratings, never-suggest dishes, food, saved snacks, workouts (logged and saved), and weigh-ins are added to the account's, so no
 * history is lost.
 */
export function mergeDeviceIntoAccount(device: AccountData, account: AccountData): AccountData {
  const sameRating = (a: LikesData['ratings'][0], b: LikesData['ratings'][0]) =>
    a.dishName === b.dishName && a.date === b.date && a.rating === b.rating
  const sameId = (a: { id: string }, b: { id: string }) => a.id === b.id
  return {
    profile: device.profile ?? account.profile,
    usualHallId: device.usualHallId ?? account.usualHallId,
    likes: {
      meals: [...account.likes.meals, ...newItems(account.likes.meals, device.likes.meals, sameId)],
      ratings: [
        ...account.likes.ratings,
        ...newItems(account.likes.ratings, device.likes.ratings, sameRating),
      ],
      blocked: mergeBlocked(account.likes.blocked, device.likes.blocked),
    },
    foodLog: [...account.foodLog, ...newItems(account.foodLog, device.foodLog, sameId)],
    workouts: [...account.workouts, ...newItems(account.workouts, device.workouts, sameId)],
    trainingPlan: device.trainingPlan ?? account.trainingPlan,
    trainingSessions: readSessions([
      ...account.trainingSessions,
      ...newItems(account.trainingSessions, device.trainingSessions, sameId),
    ]),
    myWorkouts: mergeMyWorkouts(device.myWorkouts, account.myWorkouts),
    weightLog: mergeWeightLogs(device.weightLog, account.weightLog),
    savedFoods: mergeSavedFoods(device.savedFoods, account.savedFoods),
  }
}

function sortedKeys(_key: string, value: unknown): unknown {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
}

/** Text that is equal when two copies hold the same data. The server reorders keys. */
export function fingerprint(data: AccountData): string {
  return JSON.stringify(data, sortedKeys)
}

export function loadDeviceData(): AccountData {
  return {
    profile: loadProfile(),
    usualHallId: loadUsualHallId(),
    likes: loadLikes(),
    foodLog: loadFoodLog(),
    workouts: loadWorkouts(),
    trainingPlan: loadProgram(),
    trainingSessions: loadSessions(),
    myWorkouts: loadMyWorkouts(),
    weightLog: loadWeightLog(),
    savedFoods: loadSavedFoods(),
  }
}

export function clearDeviceData() {
  try {
    for (const key of [
      PROFILE_STORAGE_KEY,
      USUAL_HALL_KEY,
      LIKES_STORAGE_KEY,
      FOOD_LOG_STORAGE_KEY,
      WORKOUT_STORAGE_KEY,
      PROGRAM_STORAGE_KEY,
      SESSIONS_STORAGE_KEY,
      MY_WORKOUTS_STORAGE_KEY,
      WEIGHT_LOG_STORAGE_KEY,
      SAVED_FOODS_STORAGE_KEY,
    ]) {
      localStorage.removeItem(key)
    }
  } catch {
    // The browser refused storage, so there is nothing saved to clear.
  }
}

export function saveDeviceData(data: AccountData) {
  clearDeviceData()
  if (data.profile) saveProfile(data.profile)
  if (data.usualHallId) saveUsualHallId(data.usualHallId)
  saveLikes(data.likes)
  saveFoodLog(data.foodLog)
  saveWorkouts(data.workouts)
  saveProgram(data.trainingPlan)
  saveSessions(data.trainingSessions)
  saveMyWorkouts(data.myWorkouts)
  saveWeightLog(data.weightLog)
  saveSavedFoods(data.savedFoods)
}
