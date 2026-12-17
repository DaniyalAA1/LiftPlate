// Converts between what the student types in the profile form and a checked Profile.
// Form fields hold text, so a half-filled form can exist; only a complete, sensible
// form becomes a Profile.

import type {
  ActivityLevel,
  BodyGoal,
  EnjoymentBalance,
  FiberPriority,
  HealthCondition,
  MaintenanceSource,
  MealName,
  Profile,
  Sex,
  TrainingFocus,
  Units,
} from './profileTypes.ts'
import { NO_FOOD_KINDS, type FoodKindChoices } from '../likes/foodKinds.ts'
import type { RedMeatLimit } from '../plan/redMeat.ts'
import {
  calculateTargets,
  dailyCalorieChange,
  FAT_PERCENT_RANGE,
  goalDirection,
  MAX_DAILY_CALORIE_CHANGE,
  paceWarnings,
} from './targets.ts'
import { MAX_TREATS_PER_WEEK, NO_TREATS, type TreatSettings } from '../plan/treats.ts'
import { NO_RESTRICTIONS, type Restrictions } from './restrictions.ts'
import type { AdjustmentStyle } from '../tracker/mealAdjustment.ts'
import { NO_SNACK_ROUTINE, type SnackRoutine } from '../tracker/snacks.ts'
import type { WorkoutCalorieStyle } from '../tracker/workouts.ts'

export type ProfileFormValues = {
  units: Units
  age: string
  sex: Sex | ''
  heightFeet: string
  heightInches: string
  heightCm: string
  weight: string
  bodyFatPercent: string
  activityLevel: ActivityLevel | ''
  /** The student's own maintenance calories; empty to use the formula. */
  ownMaintenance: string
  ownMaintenanceSource: MaintenanceSource
  bodyGoal: BodyGoal | ''
  /** How much to lose or gain a week, typed in the student's units (lb or kg). */
  weeklyChange: string
  /** Grams of protein a day; empty to use the research rule. */
  ownProteinGrams: string
  /** Percent of calories from fat; empty for the usual 25. */
  ownFatPercent: string
  /** The weight to reach, in the student's units; empty for none. */
  goalWeight: string
  trainingFocus: TrainingFocus | ''
  eventDate: string
  goalInOwnWords: string
  // Ticked boxes, kept as they are: there is nothing typed to check.
  restrictions: Restrictions
  conditions: HealthCondition[]
  mealsEaten: MealName[]
  toGoMeals: MealName[]
  enjoymentBalance: EnjoymentBalance
  fiberPriority: FiberPriority
  foodKinds: FoodKindChoices
  redMeatLimit: RedMeatLimit
  sweetTreats: TreatSettings
  adjustAfterEating: AdjustmentStyle
  snacking: SnackRoutine
  workoutCalories: WorkoutCalorieStyle
}

export type ProfileFormField = keyof ProfileFormValues
export type ProfileFormErrors = Partial<Record<ProfileFormField, string>>

export const EMPTY_FORM: ProfileFormValues = {
  units: 'imperial',
  age: '',
  sex: '',
  heightFeet: '',
  heightInches: '',
  heightCm: '',
  weight: '',
  bodyFatPercent: '',
  activityLevel: '',
  ownMaintenance: '',
  ownMaintenanceSource: 'weightTracking',
  bodyGoal: '',
  weeklyChange: '',
  ownProteinGrams: '',
  ownFatPercent: '',
  goalWeight: '',
  trainingFocus: '',
  eventDate: '',
  goalInOwnWords: '',
  restrictions: NO_RESTRICTIONS,
  conditions: [],
  mealsEaten: [],
  toGoMeals: [],
  enjoymentBalance: 'balanced',
  fiberPriority: 'standard',
  foodKinds: NO_FOOD_KINDS,
  redMeatLimit: 'guideline',
  sweetTreats: NO_TREATS,
  adjustAfterEating: 'partway',
  snacking: NO_SNACK_ROUTINE,
  workoutCalories: 'half',
}

export const GOAL_TEXT_MAX_LENGTH = 300
const CM_PER_INCH = 2.54
export const KG_PER_POUND = 0.45359237
const MIN_AGE = 13
const MAX_AGE = 100
const MIN_HEIGHT_CM = 120
const MAX_HEIGHT_CM = 245
const MIN_BODY_FAT_PERCENT = 3
const MAX_BODY_FAT_PERCENT = 60
export const MIN_WEIGHT_KG = 30
// World Health Organization and CDC: under 18.5 is underweight.
const LOWEST_HEALTHY_BMI = 18.5
export const MAX_WEIGHT_KG = 320
// Own maintenance: below 1,000 or above 7,000 a day is almost certainly a typo.
export const MIN_OWN_MAINTENANCE = 1000
export const MAX_OWN_MAINTENANCE = 7000
// How far from the formula's estimate an own number can be before the form mentions it.
const OWN_MAINTENANCE_NOTICE_SHARE = 0.2

// Where a new goal starts: 1 lb (0.5 kg) a week to lose fat, the usual advice, and half
// that for the slower goals, about 500 and 250 calories a day. The student can type any amount.
const STARTING_WEEKLY_CHANGE: Record<Units, Record<Exclude<BodyGoal, 'maintain'>, number>> = {
  imperial: { loseFat: 1, recomp: 0.5, buildMuscle: 0.5, gainWeight: 0.5 },
  metric: { loseFat: 0.5, recomp: 0.25, buildMuscle: 0.25, gainWeight: 0.25 },
}

/** True for goals that lose or gain weight, which ask how much a week. */
export function usesPace(bodyGoal: ProfileFormValues['bodyGoal']): boolean {
  return bodyGoal !== '' && bodyGoal !== 'maintain'
}

/** Changes the goal, starting a goal that loses or gains at its usual weekly amount. */
export function withBodyGoal(
  values: ProfileFormValues,
  bodyGoal: ProfileFormValues['bodyGoal'],
): ProfileFormValues {
  const weeklyChange =
    bodyGoal === '' || bodyGoal === 'maintain'
      ? ''
      : String(STARTING_WEEKLY_CHANGE[values.units][bodyGoal])
  return { ...values, bodyGoal, weeklyChange }
}

/** The typed weekly amount in kilograms, or null if it is empty or not a number. */
export function weeklyChangeKg(values: ProfileFormValues): number | null {
  const amount = readNumber(values.weeklyChange)
  if (amount === null) return null
  return values.units === 'imperial' ? amount * KG_PER_POUND : amount
}

/**
 * What the typed weekly amount means, shown under the field as the student types: calories a
 * day over or under maintenance, and any safety notes. Null until there is an amount to read.
 */
export function describeWeeklyChange(
  values: ProfileFormValues,
): { dailyCalories: number; direction: 'lose' | 'gain'; warnings: string[] } | null {
  if (!usesPace(values.bodyGoal) || values.bodyGoal === '') return null
  const kgPerWeek = weeklyChangeKg(values)
  if (kgPerWeek === null || kgPerWeek <= 0) return null
  const direction = goalDirection(values.bodyGoal) === 'gain' ? 'gain' : 'lose'
  const weight = readNumber(values.weight)
  const weightKg =
    weight === null ? null : values.units === 'imperial' ? weight * KG_PER_POUND : weight
  return {
    dailyCalories: dailyCalorieChange(kgPerWeek),
    direction,
    warnings: paceWarnings(values.bodyGoal, kgPerWeek, weightKg),
  }
}

/**
 * What the typed maintenance means, shown under the field: the formula's estimate to compare
 * against, and a note when the two are far apart. Null until the rest of the form is complete.
 */
export function describeOwnMaintenance(
  values: ProfileFormValues,
): { formulaCalories: number; notice: string | null } | null {
  const formula = readProfileForm({ ...values, ownMaintenance: '' })
  if (!('profile' in formula)) return null
  const formulaCalories = calculateTargets(formula.profile).formulaMaintenanceCalories
  const own = readNumber(values.ownMaintenance)
  if (own === null || own < MIN_OWN_MAINTENANCE || own > MAX_OWN_MAINTENANCE) {
    return { formulaCalories, notice: null }
  }
  const share = (own - formulaCalories) / formulaCalories
  if (Math.abs(share) < OWN_MAINTENANCE_NOTICE_SHARE) return { formulaCalories, notice: null }
  const percent = Math.round(Math.abs(share) * 100)
  const direction = share > 0 ? 'above' : 'below'
  const advice =
    values.ownMaintenanceSource === 'watch'
      ? ' Watches often count more calories than you burn. Two to three weeks of steady weight while logging your food gives the most reliable number.'
      : values.ownMaintenanceSource === 'weightTracking'
        ? ' If your weight held steady for two to three weeks while you logged everything, your number is likely the better one.'
        : ' Two to three weeks of steady weight while logging your food gives the most reliable number.'
  return {
    formulaCalories,
    notice: `That is ${percent}% ${direction} the formula's estimate.${advice}`,
  }
}

/** A weekly amount in kilograms as the student's units show it, to two decimals. */
function formatWeeklyChange(kgPerWeek: number, units: Units): string {
  const amount = units === 'imperial' ? kgToPounds(kgPerWeek) : kgPerWeek
  return String(Math.round(amount * 100) / 100)
}

/** A weight as the form shows it: whole pounds, or kilograms to a tenth. */
function formatWeight(kg: number, units: Units): string {
  return String(units === 'imperial' ? Math.round(kgToPounds(kg)) : Math.round(kg * 10) / 10)
}

/** The lightest goal the app accepts: the low end of the healthy range for the height. */
function lowestHealthyWeightKg(heightCm: number): number {
  return LOWEST_HEALTHY_BMI * (heightCm / 100) ** 2
}

/** The protein range for the rest of the form, or null until that is complete. */
export function proteinRangeFor(values: ProfileFormValues): { low: number; high: number } | null {
  const rest = readProfileForm({
    ...values,
    ownProteinGrams: '',
    ownFatPercent: '',
    goalWeight: '',
  })
  return 'profile' in rest ? calculateTargets(rest.profile).proteinRangeGrams : null
}

/** Reads a number from a field, or null if the field is empty or not a number. */
function readNumber(text: string): number | null {
  if (text.trim() === '') return null
  const value = Number(text)
  return Number.isFinite(value) ? value : null
}

export function kgToPounds(kg: number): number {
  return kg / KG_PER_POUND
}

/** Checks the form. Returns the profile, or a message for each field that needs fixing. */
export function readProfileForm(
  values: ProfileFormValues,
): { profile: Profile } | { errors: ProfileFormErrors } {
  const errors: ProfileFormErrors = {}
  const imperial = values.units === 'imperial'

  const age = readNumber(values.age)
  if (age === null || !Number.isInteger(age) || age < MIN_AGE || age > MAX_AGE) {
    errors.age = `Enter your age in whole years, from ${MIN_AGE} to ${MAX_AGE}.`
  }

  const treats = values.sweetTreats
  if (treats.mode === 'days' && treats.days.length === 0) {
    errors.sweetTreats = 'Choose at least one treat day, or turn treats off.'
  }
  if (
    treats.mode === 'perWeek' &&
    (!Number.isInteger(treats.perWeek) ||
      treats.perWeek < 1 ||
      treats.perWeek > MAX_TREATS_PER_WEEK)
  ) {
    errors.sweetTreats = `Choose from 1 to ${MAX_TREATS_PER_WEEK} treats a week.`
  }

  if (values.sex === '') errors.sex = 'Choose one; the calorie equation has a version for each.'

  let heightCm: number | null
  if (imperial) {
    const feet = readNumber(values.heightFeet)
    const inches = values.heightInches.trim() === '' ? 0 : readNumber(values.heightInches)
    heightCm =
      feet === null || inches === null || inches < 0 || inches >= 12
        ? null
        : (feet * 12 + inches) * CM_PER_INCH
  } else {
    heightCm = readNumber(values.heightCm)
  }
  if (heightCm === null || heightCm < MIN_HEIGHT_CM || heightCm > MAX_HEIGHT_CM) {
    errors[imperial ? 'heightFeet' : 'heightCm'] = imperial
      ? 'Enter your height in feet and inches, such as 5 ft 10 in.'
      : `Enter your height in centimeters, from ${MIN_HEIGHT_CM} to ${MAX_HEIGHT_CM}.`
  }

  const weightNumber = readNumber(values.weight)
  const weightKg =
    weightNumber === null ? null : imperial ? weightNumber * KG_PER_POUND : weightNumber
  if (weightKg === null || weightKg < MIN_WEIGHT_KG || weightKg > MAX_WEIGHT_KG) {
    errors.weight = imperial
      ? 'Enter your weight in pounds, from 66 to 705.'
      : `Enter your weight in kilograms, from ${MIN_WEIGHT_KG} to ${MAX_WEIGHT_KG}.`
  }

  const bodyFatPercent =
    values.bodyFatPercent.trim() === '' ? null : readNumber(values.bodyFatPercent)
  if (
    values.bodyFatPercent.trim() !== '' &&
    (bodyFatPercent === null ||
      bodyFatPercent < MIN_BODY_FAT_PERCENT ||
      bodyFatPercent > MAX_BODY_FAT_PERCENT)
  ) {
    errors.bodyFatPercent = `Enter a percentage from ${MIN_BODY_FAT_PERCENT} to ${MAX_BODY_FAT_PERCENT}, or leave this empty.`
  }

  if (values.mealsEaten.length === 0) errors.mealsEaten = 'Choose at least one meal.'

  if (values.activityLevel === '') errors.activityLevel = 'Choose how active you are.'
  if (values.bodyGoal === '') errors.bodyGoal = 'Choose your goal.'
  if (values.trainingFocus === '') errors.trainingFocus = 'Choose what you train for.'

  const pace = usesPace(values.bodyGoal) ? weeklyChangeKg(values) : 0
  const unit = imperial ? 'pounds' : 'kilograms'
  if (pace === null || (usesPace(values.bodyGoal) && pace <= 0)) {
    const verb =
      values.bodyGoal !== '' && goalDirection(values.bodyGoal) === 'gain' ? 'gain' : 'lose'
    errors.weeklyChange = `Enter how many ${unit} to ${verb} a week, such as ${imperial ? '0.5 or 1' : '0.25 or 0.5'}. For no change, choose "Maintain my weight".`
  } else if (dailyCalorieChange(pace) > MAX_DAILY_CALORIE_CHANGE) {
    errors.weeklyChange = `Choose up to ${imperial ? '4 lb' : '1.8 kg'} a week, about ${MAX_DAILY_CALORIE_CHANGE.toLocaleString('en-US')} calories a day, the most the app allows.`
  }

  const ownMaintenance =
    values.ownMaintenance.trim() === '' ? null : readNumber(values.ownMaintenance)
  if (
    values.ownMaintenance.trim() !== '' &&
    (ownMaintenance === null ||
      ownMaintenance < MIN_OWN_MAINTENANCE ||
      ownMaintenance > MAX_OWN_MAINTENANCE)
  ) {
    errors.ownMaintenance = `Enter calories a day from ${MIN_OWN_MAINTENANCE.toLocaleString('en-US')} to ${MAX_OWN_MAINTENANCE.toLocaleString('en-US')}, or leave this empty to use the formula.`
  }

  const ownFatPercent = values.ownFatPercent.trim() === '' ? null : readNumber(values.ownFatPercent)
  if (
    values.ownFatPercent.trim() !== '' &&
    (ownFatPercent === null ||
      ownFatPercent < FAT_PERCENT_RANGE.low ||
      ownFatPercent > FAT_PERCENT_RANGE.high)
  ) {
    errors.ownFatPercent = `Enter a percentage from ${FAT_PERCENT_RANGE.low} to ${FAT_PERCENT_RANGE.high}, or leave this empty for 25%.`
  }

  const goalWeightNumber = values.goalWeight.trim() === '' ? null : readNumber(values.goalWeight)
  const goalWeightKg =
    goalWeightNumber === null ? null : imperial ? goalWeightNumber * KG_PER_POUND : goalWeightNumber
  if (values.goalWeight.trim() !== '') {
    const lowestKg = heightCm === null ? MIN_WEIGHT_KG : lowestHealthyWeightKg(heightCm)
    if (goalWeightKg === null || goalWeightKg > MAX_WEIGHT_KG) {
      errors.goalWeight = `Enter a weight in ${unit}, or leave this empty.`
    } else if (goalWeightKg < lowestKg) {
      const lowest = Math.ceil(imperial ? kgToPounds(lowestKg) : lowestKg)
      errors.goalWeight = `For your height, under ${lowest} ${unit} is below the healthy range (a body mass index of ${LOWEST_HEALTHY_BMI}). Choose a higher goal, and talk with a doctor if you think you need a lower one.`
    }
  }

  const ownProteinGrams =
    values.ownProteinGrams.trim() === '' ? null : readNumber(values.ownProteinGrams)
  if (values.ownProteinGrams.trim() !== '') {
    const range = proteinRangeFor(values)
    if (
      ownProteinGrams === null ||
      ownProteinGrams <= 0 ||
      (range !== null && (ownProteinGrams < range.low || ownProteinGrams > range.high))
    ) {
      errors.ownProteinGrams =
        range === null
          ? 'Enter grams of protein a day, or leave this empty.'
          : `Enter from ${range.low} to ${range.high} g, the range research supports for you, or leave this empty.`
    }
  }

  if (values.eventDate !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(values.eventDate)) {
    errors.eventDate = 'Enter a date, or leave this empty.'
  }

  const goalInOwnWords = values.goalInOwnWords.trim()
  if (goalInOwnWords.length > GOAL_TEXT_MAX_LENGTH) {
    errors.goalInOwnWords = `Keep this under ${GOAL_TEXT_MAX_LENGTH} characters.`
  }

  if (
    Object.keys(errors).length > 0 ||
    age === null ||
    heightCm === null ||
    weightKg === null ||
    pace === null ||
    values.sex === '' ||
    values.activityLevel === '' ||
    values.bodyGoal === '' ||
    values.trainingFocus === ''
  ) {
    return { errors }
  }

  return {
    profile: {
      units: values.units,
      age,
      sex: values.sex,
      heightCm,
      weightKg,
      bodyFatPercent,
      activityLevel: values.activityLevel,
      ownMaintenance:
        ownMaintenance === null
          ? null
          : { calories: Math.round(ownMaintenance), source: values.ownMaintenanceSource },
      bodyGoal: values.bodyGoal,
      paceKgPerWeek: pace,
      ownProteinGrams: ownProteinGrams === null ? null : Math.round(ownProteinGrams),
      ownFatPercent,
      goalWeightKg,
      trainingFocus: values.trainingFocus,
      eventDate: values.eventDate === '' ? null : values.eventDate,
      goalInOwnWords,
      restrictions: values.restrictions,
      conditions: values.conditions,
      mealsEaten: values.mealsEaten,
      toGoMeals: values.toGoMeals,
      enjoymentBalance: values.enjoymentBalance,
      fiberPriority: values.fiberPriority,
      foodKinds: values.foodKinds,
      redMeatLimit: values.redMeatLimit,
      sweetTreats: values.sweetTreats,
      adjustAfterEating: values.adjustAfterEating,
      snacking: values.snacking,
      workoutCalories: values.workoutCalories,
    },
  }
}

/** Fills the form from a saved profile, in the units the student chose. */
export function profileToForm(profile: Profile): ProfileFormValues {
  const totalInches = Math.round(profile.heightCm / CM_PER_INCH)
  return {
    units: profile.units,
    age: String(profile.age),
    sex: profile.sex,
    heightFeet: String(Math.floor(totalInches / 12)),
    heightInches: String(totalInches % 12),
    heightCm: String(Math.round(profile.heightCm)),
    weight: formatWeight(profile.weightKg, profile.units),
    bodyFatPercent: profile.bodyFatPercent === null ? '' : String(profile.bodyFatPercent),
    activityLevel: profile.activityLevel,
    ownMaintenance: profile.ownMaintenance === null ? '' : String(profile.ownMaintenance.calories),
    ownMaintenanceSource: profile.ownMaintenance?.source ?? 'weightTracking',
    bodyGoal: profile.bodyGoal,
    // Saved profiles from before the muscle goals asked have no amount; they start fresh.
    weeklyChange: !usesPace(profile.bodyGoal)
      ? ''
      : profile.paceKgPerWeek > 0
        ? formatWeeklyChange(profile.paceKgPerWeek, profile.units)
        : String(
            STARTING_WEEKLY_CHANGE[profile.units][
              profile.bodyGoal as Exclude<BodyGoal, 'maintain'>
            ],
          ),
    ownProteinGrams: profile.ownProteinGrams ? String(profile.ownProteinGrams) : '',
    ownFatPercent: profile.ownFatPercent ? String(profile.ownFatPercent) : '',
    goalWeight: profile.goalWeightKg ? formatWeight(profile.goalWeightKg, profile.units) : '',
    trainingFocus: profile.trainingFocus,
    eventDate: profile.eventDate ?? '',
    goalInOwnWords: profile.goalInOwnWords,
    restrictions: profile.restrictions,
    conditions: profile.conditions,
    mealsEaten: profile.mealsEaten,
    toGoMeals: profile.toGoMeals,
    enjoymentBalance: profile.enjoymentBalance,
    fiberPriority: profile.fiberPriority,
    foodKinds: profile.foodKinds,
    redMeatLimit: profile.redMeatLimit,
    sweetTreats: profile.sweetTreats,
    adjustAfterEating: profile.adjustAfterEating,
    snacking: profile.snacking,
    workoutCalories: profile.workoutCalories,
  }
}

/** Switches units, converting any height and weight already typed in. */
export function changeUnits(values: ProfileFormValues, units: Units): ProfileFormValues {
  if (values.units === units) return values
  const converted = { ...values, units }
  const changeKg = weeklyChangeKg(values)
  if (changeKg !== null) converted.weeklyChange = formatWeeklyChange(changeKg, units)
  const goalWeight = readNumber(values.goalWeight)
  if (goalWeight !== null) {
    const goalKg = values.units === 'imperial' ? goalWeight * KG_PER_POUND : goalWeight
    converted.goalWeight = formatWeight(goalKg, units)
  }
  const weight = readNumber(values.weight)
  if (units === 'metric') {
    if (weight !== null) converted.weight = String(Math.round(weight * KG_PER_POUND * 10) / 10)
    const feet = readNumber(values.heightFeet)
    const inches = values.heightInches.trim() === '' ? 0 : readNumber(values.heightInches)
    if (feet !== null && inches !== null) {
      converted.heightCm = String(Math.round((feet * 12 + inches) * CM_PER_INCH))
    }
  } else {
    if (weight !== null) converted.weight = String(Math.round(kgToPounds(weight)))
    const heightCm = readNumber(values.heightCm)
    if (heightCm !== null) {
      const totalInches = Math.round(heightCm / CM_PER_INCH)
      converted.heightFeet = String(Math.floor(totalInches / 12))
      converted.heightInches = String(totalInches % 12)
    }
  }
  return converted
}
