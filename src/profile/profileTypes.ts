import type { FoodKindChoices } from '../likes/foodKinds.ts'
import type { RedMeatLimit } from '../plan/redMeat.ts'
import type { TreatSettings } from '../plan/treats.ts'
import type { AdjustmentStyle } from '../tracker/mealAdjustment.ts'
import type { SnackRoutine } from '../tracker/snacks.ts'
import type { WorkoutCalorieStyle } from '../tracker/workouts.ts'
import type { Restrictions } from './restrictions.ts'

// What a student tells the app about themselves. Measurements are stored in metric,
// whatever units the student types them in, so the calculations have one form.

export type Units = 'imperial' | 'metric'
/** Used only to pick the version of the calorie equation. */
export type Sex = 'male' | 'female'
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very' | 'extra'
export type BodyGoal = 'loseFat' | 'recomp' | 'buildMuscle' | 'gainWeight' | 'maintain'
export type TrainingFocus = 'strength' | 'endurance' | 'teamSport' | 'generalHealth'
export type EnjoymentBalance = 'nutrition' | 'balanced' | 'enjoyment'

/** How much fiber counts when a plate is chosen. */
export type FiberPriority = 'standard' | 'high'

export const FIBER_PRIORITIES: { value: FiberPriority; label: string }[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'high', label: 'High: favor high-fiber dishes' },
]

export const ENJOYMENT_BALANCES: { value: EnjoymentBalance; label: string }[] = [
  { value: 'nutrition', label: 'Nutrition first' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'enjoyment', label: 'Enjoyment first' },
]

export type MealName = 'Breakfast' | 'Lunch' | 'Dinner'
export const MEAL_NAMES: MealName[] = ['Breakfast', 'Lunch', 'Dinner']

/** Where a student's own maintenance number came from. */
export type MaintenanceSource = 'weightTracking' | 'watch' | 'other'

export const MAINTENANCE_SOURCES: { value: MaintenanceSource; label: string }[] = [
  { value: 'weightTracking', label: 'Tracking my weight and food' },
  { value: 'watch', label: 'A fitness watch or app' },
  { value: 'other', label: 'Somewhere else' },
]

/** Calories a day that keep the student's weight steady, typed in by them. */
export type OwnMaintenance = { calories: number; source: MaintenanceSource }

export type HealthCondition =
  | 'highBloodPressure'
  | 'diabetes'
  | 'kidneyDisease'
  | 'pregnantOrBreastfeeding'
  | 'disorderedEating'

export type Profile = {
  units: Units
  age: number
  sex: Sex
  heightCm: number
  weightKg: number
  /** The student's own body fat estimate, or null to estimate it from height and weight. */
  bodyFatPercent: number | null
  activityLevel: ActivityLevel
  /** The student's own maintenance calories, used in place of the formula; null to use it. */
  ownMaintenance: OwnMaintenance | null
  bodyGoal: BodyGoal
  /** How fast to lose or gain weight. Zero for goals that do not use a pace. */
  paceKgPerWeek: number
  /** Protein a day the student chose, inside the research range; missing or null to use the rule. */
  ownProteinGrams?: number | null
  /** Percent of calories from fat the student chose, 20 to 35; missing or null for 25. */
  ownFatPercent?: number | null
  /** The weight the student is working toward, if they gave one. */
  goalWeightKg?: number | null
  trainingFocus: TrainingFocus
  /** A race, tournament, or meet to prepare for, as YYYY-MM-DD, if there is one. */
  eventDate: string | null
  /** The student's long-term goal in their own words. */
  goalInOwnWords: string
  restrictions: Restrictions
  conditions: HealthCondition[]
  /** The meals the student usually eats; each gets an even share of the targets. */
  mealsEaten: MealName[]
  /** Meals the student usually takes to go; the Menu starts these on "To go". */
  toGoMeals: MealName[]
  /** How much liking a dish counts against its nutrition when building a plate. */
  enjoymentBalance: EnjoymentBalance
  /** "high" raises the fiber goal and makes fiber count more when building a plate. */
  fiberPriority: FiberPriority
  /** Kinds of food the student loves, and kinds never to suggest. */
  foodKinds: FoodKindChoices
  redMeatLimit: RedMeatLimit
  sweetTreats: TreatSettings
  /** How much later meals change when the student eats more or less than planned. */
  adjustAfterEating: AdjustmentStyle
  /** How often the student snacks, on what, and how they feel about it. */
  snacking: SnackRoutine
  /** How much of a logged workout's calories the day's targets add back. */
  workoutCalories: WorkoutCalorieStyle
}

export const ACTIVITY_LEVELS: { value: ActivityLevel; label: string }[] = [
  { value: 'sedentary', label: 'Mostly sitting, little exercise' },
  { value: 'light', label: 'Light exercise 1–3 days a week' },
  { value: 'moderate', label: 'Moderate exercise 3–5 days a week' },
  { value: 'very', label: 'Hard exercise 6–7 days a week' },
  { value: 'extra', label: 'Very hard training, or a physical job plus exercise' },
]

export const BODY_GOALS: { value: BodyGoal; label: string }[] = [
  { value: 'loseFat', label: 'Lose fat' },
  { value: 'recomp', label: 'Lose fat and build muscle' },
  { value: 'buildMuscle', label: 'Build muscle (lean or clean bulk)' },
  { value: 'gainWeight', label: 'Gain weight' },
  { value: 'maintain', label: 'Maintain my weight' },
]

export const TRAINING_FOCUSES: { value: TrainingFocus; label: string }[] = [
  { value: 'strength', label: 'Strength or physique (lifting)' },
  { value: 'endurance', label: 'Endurance (running, swimming, cycling)' },
  { value: 'teamSport', label: 'Team sport (basketball, soccer, and so on)' },
  { value: 'generalHealth', label: 'General health' },
]

export const HEALTH_CONDITIONS: { value: HealthCondition; label: string }[] = [
  { value: 'highBloodPressure', label: 'High blood pressure' },
  { value: 'diabetes', label: 'Diabetes or prediabetes' },
  { value: 'kidneyDisease', label: 'Kidney disease' },
  { value: 'pregnantOrBreastfeeding', label: 'Pregnant or breastfeeding' },
  { value: 'disorderedEating', label: 'Past or current disordered eating' },
]
