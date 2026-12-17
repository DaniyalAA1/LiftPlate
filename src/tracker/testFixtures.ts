// Shared by the day plan and week tests: a student on a cut who eats lunch and dinner.

import type { LoggedMeal } from '../likes/likesStorage.ts'
import { NO_TREATS } from '../plan/treats.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { NO_RESTRICTIONS } from '../profile/restrictions.ts'
import type { FoodEntry } from './foodLog.ts'
import { NO_SNACK_ROUTINE } from './snacks.ts'
import { NO_FOOD_KINDS } from '../likes/foodKinds.ts'

const date = '2026-11-11'

export const testProfile: Profile = {
  units: 'imperial',
  age: 19,
  sex: 'male',
  heightCm: 178,
  weightKg: 82,
  bodyFatPercent: null,
  activityLevel: 'moderate',
  ownMaintenance: null,
  bodyGoal: 'loseFat',
  paceKgPerWeek: 0.45,
  trainingFocus: 'strength',
  eventDate: null,
  goalInOwnWords: '',
  restrictions: NO_RESTRICTIONS,
  conditions: [],
  mealsEaten: ['Lunch', 'Dinner'],
  toGoMeals: [],
  enjoymentBalance: 'balanced',
  redMeatLimit: 'guideline',
  sweetTreats: NO_TREATS,
  adjustAfterEating: 'partway',
  fiberPriority: 'standard',
  foodKinds: NO_FOOD_KINDS,
  workoutCalories: 'half',
  snacking: NO_SNACK_ROUTINE,
}

export function loggedMeal(mealName: string, calories: number, day = date): LoggedMeal {
  return {
    id: `${day}-${mealName}`,
    date: day,
    mealName,
    loggedAt: `${day}T18:00:00Z`,
    dishes: [{ name: 'Grilled Chicken Breast', stationName: 'Grillworks' }],
    calories,
    status: 'rated',
  }
}

export function food(calories: number, day = date): FoodEntry {
  return {
    id: `${day}-food-${calories}`,
    date: day,
    name: 'Medium snack',
    calories,
    proteinGrams: null,
    carbGrams: null,
    fatGrams: null,
    loggedAt: `${day}T20:00:00Z`,
  }
}
