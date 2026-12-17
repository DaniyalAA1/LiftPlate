// Turns a profile into daily nutrition targets. Every number here comes from a
// published source, named next to it, so the targets can be checked by hand.

import type { ActivityLevel, BodyGoal, HealthCondition, Profile } from './profileTypes.ts'

export type Targets = {
  /** Calories burned at complete rest (Mifflin-St Jeor). */
  restingCalories: number
  /** The standard multiplier from resting to daily calories for the activity level. */
  activityMultiplier: number
  /** Calories to keep weight steady: the student's own number, or the formula's. */
  maintenanceCalories: number
  /** True when maintenance is the number the student typed in, not the formula's. */
  maintenanceIsOwn: boolean
  /** The formula's maintenance (resting × activity), shown beside the student's own. */
  formulaMaintenanceCalories: number
  /** Calories a day added for the goal (negative for a deficit), before any floor. */
  goalCalorieChange: number
  /** True when the target was raised to the minimum for eating without supervision. */
  raisedToCalorieFloor: boolean
  /** The daily calorie target for the goal. */
  calories: number
  proteinGrams: number
  /** The range the research supports, in grams; the target is inside it. */
  proteinRangeGrams: { low: number; high: number }
  /** How the protein target was worked out. */
  proteinRule: ProteinRule
  /** True when the student chose their own protein inside the range. */
  proteinIsOwn: boolean
  /** Percent of calories from fat: the student's choice, or 25. */
  fatPercent: number
  /** Body fat used for lean mass: the student's own estimate, or one from Deurenberg. */
  bodyFatPercent: number
  bodyFatIsEstimated: boolean
  leanMassKg: number
  /** The fiber goal; more is better. */
  fiberGrams: number
  /** The least fiber that counts as enough for the day. */
  fiberMinimumGrams: number
  /** Carbohydrates: the calories left after protein and fat. */
  carbGrams: number
  /** Total fat: a share of calories. */
  fatGrams: number
  /** What to aim for: the American Heart Association's ideal; less is better. */
  sodiumGoalMilligrams: number
  /** The most sodium for the day. */
  sodiumLimitMilligrams: number
  addedSugarLimitGrams: number
  saturatedFatLimitGrams: number
  /** Plain-language notes about adjustments the calculation made. */
  notes: string[]
}

// Standard multipliers used with Mifflin-St Jeor to go from resting to daily calories.
const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
  extra: 1.9,
}

// About 7,700 calories per kilogram of body weight (the "3,500 per pound" rule).
// It is a starting estimate: the body adapts over weeks, which is why the NIH
// Body Weight Planner, which models that, can differ somewhat.
const CALORIES_PER_KG = 7700
const DAYS_PER_WEEK = 7
// The most the app allows either way, about 4 lb a week (Daniyal, 2026-11-10: choosing is
// up to the student, with a clear warning past the usual safe range).
export const MAX_DAILY_CALORIE_CHANGE = 2000
// NIH and CDC: losing 1 to 2 lb a week, a deficit of 500 to 1,000 calories a day, is safe
// and lasts. Past this the app warns.
const USUAL_MAX_DAILY_CALORIE_CHANGE = 1000
// Losing more than about 1% of body weight a week makes it harder to keep muscle.
const MAX_WEEKLY_LOSS_FRACTION = 0.01
// Gaining faster than about 1 lb a week mostly adds fat; 250 to 500 calories a day over
// maintenance is the usual advice for building muscle.
const LEAN_GAIN_DAILY_CALORIES = 500
// Profiles saved when the muscle-building goals had a fixed 250-calorie change have no
// pace of their own, so they keep that: about 0.5 lb a week.
export const SLOW_PACE_KG_PER_WEEK = (250 * DAYS_PER_WEEK) / CALORIES_PER_KG
const LOSING_GOALS: BodyGoal[] = ['loseFat', 'recomp']
const GAINING_GOALS: BodyGoal[] = ['buildMuscle', 'gainWeight']
// Commonly cited floors below which a diet should be medically supervised.
export const MINIMUM_CALORIES = { male: 1500, female: 1200 }
const ADULT_AGE = 18
// Sodium: aim for the World Health Organization's under 2,000 mg a day, and stay under the
// Dietary Guidelines' 2,300 mg limit (Daniyal, 2026-12-16: the AHA's 1,500 mg ideal "seems
// too strict" when protein has to be hit). With high blood pressure, 1,500 mg, the
// American Heart Association's ideal, is both the aim and the cap.
const SODIUM_GOAL_MILLIGRAMS = 2000
const SODIUM_LIMIT_MILLIGRAMS = 2300
const HIGH_BLOOD_PRESSURE_SODIUM_MILLIGRAMS = 1500
// Recommended Dietary Allowance of protein during pregnancy (Institute of Medicine).
const PREGNANCY_PROTEIN_GRAMS_PER_KG = 1.1
const DIETITIAN_ADVICE =
  'A registered dietitian, such as one at the campus health center, can build a plan that fits.'

// The app is not a medical tool. For these, it does not set a calorie deficit or raise
// protein, and it suggests a dietitian instead.
const CONDITION_NO_DEFICIT_REASONS: Partial<Record<HealthCondition, string>> = {
  diabetes:
    'With diabetes, weight-loss calories and carbohydrates are best planned with your care team.',
  kidneyDisease:
    'With kidney disease, protein and calories should be set by your doctor or dietitian.',
  pregnantOrBreastfeeding:
    'During pregnancy and breastfeeding, calorie needs go up, so the app does not set a deficit.',
  disorderedEating: 'Because of disordered eating, the app does not set a calorie deficit.',
}

/** Calories a day above or below maintenance for a weekly change, rounded to 10. */
export function dailyCalorieChange(kgPerWeek: number): number {
  return roundToTen((kgPerWeek * CALORIES_PER_KG) / DAYS_PER_WEEK)
}

/** Whether a goal loses, gains, or keeps weight. */
export function goalDirection(goal: BodyGoal): 'lose' | 'gain' | 'maintain' {
  if (LOSING_GOALS.includes(goal)) return 'lose'
  if (GAINING_GOALS.includes(goal)) return 'gain'
  return 'maintain'
}

const POUNDS_PER_KG = 2.20462

function describeWeeklyChange(kgPerWeek: number): string {
  const pounds = Math.round(kgPerWeek * POUNDS_PER_KG * 4) / 4
  const calories = dailyCalorieChange(kgPerWeek).toLocaleString('en-US')
  return `about ${calories} calories a day (${pounds} lb a week)`
}

/**
 * Safety notes for a chosen pace: past the NIH and CDC's 1 to 2 lb a week, past 1% of body
 * weight a week, or gaining faster than lean gain allows. Empty when the pace is in range.
 * The weight is left out when it is not known yet, as in a half-filled form.
 */
export function paceWarnings(goal: BodyGoal, kgPerWeek: number, weightKg: number | null): string[] {
  const calories = dailyCalorieChange(kgPerWeek)
  const direction = goalDirection(goal)
  if (direction === 'lose') {
    if (calories > USUAL_MAX_DAILY_CALORIE_CHANGE) {
      return [
        `A deficit of ${describeWeeklyChange(kgPerWeek)} is faster than the 1 to 2 lb a week (500 to 1,000 calories a day) that the NIH and CDC recommend. Losing this fast makes it harder to keep muscle and get enough nutrients, and raises the risk of gallstones, fatigue, and regaining the weight. Talk with a doctor or registered dietitian, such as at McKinley Health Center, before going this fast.`,
      ]
    }
    if (weightKg !== null && kgPerWeek > weightKg * MAX_WEEKLY_LOSS_FRACTION) {
      return [
        'This is more than about 1% of your body weight a week, which makes it harder to keep muscle. A slower pace keeps more of it.',
      ]
    }
  }
  if (direction === 'gain') {
    if (calories > USUAL_MAX_DAILY_CALORIE_CHANGE) {
      return [
        `A surplus of ${describeWeeklyChange(kgPerWeek)} is far above the usual advice of 250 to 500 calories a day, and most of the extra gain would be fat. If you need to gain weight quickly, a doctor or registered dietitian, such as at McKinley Health Center, can help plan it.`,
      ]
    }
    if (calories > LEAN_GAIN_DAILY_CALORIES) {
      return [
        'Gaining more than about 1 lb a week mostly adds fat rather than muscle. A surplus of 250 to 500 calories a day is the usual advice for building muscle.',
      ]
    }
  }
  return []
}

/** Why the app will not set a calorie deficit for this profile, or null if it can. */
export function noDeficitReason(profile: Profile): string | null {
  if (profile.age < ADULT_AGE) {
    return 'Under 18, the app does not set a calorie deficit. A doctor or registered dietitian can help with a weight-loss plan.'
  }
  for (const condition of profile.conditions) {
    const reason = CONDITION_NO_DEFICIT_REASONS[condition]
    if (reason) return `${reason} ${DIETITIAN_ADVICE}`
  }
  return null
}

// Dietary Guidelines for Americans: 14 g of fiber per 1,000 calories.
const FIBER_GRAMS_PER_1000_CALORIES = 14
// Institute of Medicine Adequate Intake for adults 19 to 50, the American Heart
// Association's fiber goal too. A cut lowers calories, and with them the 14 g rule, so
// the goal never drops below this; a bigger calorie target raises it further.
const FIBER_ADEQUATE_INTAKE_GRAMS = { male: 38, female: 25 }
// The low end of the range that still counts as enough: 30 g for men, as Daniyal set,
// and the same share (about 80%) of the goal for women.
const FIBER_MINIMUM_GRAMS = { male: 30, female: 20 }
// The limits follow the American Heart Association, stricter than the Dietary Guidelines'
// under 10% of calories each (Daniyal, 2026-11-11): at most 36 g of added sugar a day for
// men and 25 g for women, and about 6% of calories from saturated fat.
export const AHA_ADDED_SUGAR_GRAMS = { male: 36, female: 25 }
export const AHA_SATURATED_FAT_SHARE = 0.06
// Dietary Guidelines: under 10% of calories, shown beside the limits. Above the calorie
// floor it is always the looser of the two.
export const GUIDELINES_CALORIE_SHARE = 0.1
const CALORIES_PER_GRAM_FAT = 9
const CALORIES_PER_GRAM_PROTEIN = 4
const CALORIES_PER_GRAM_CARB = 4
// Fat is set at 25% of calories, the middle of the Dietary Guidelines' 20–35% range,
// and carbohydrates fill the rest, leaving room for carbs to fuel training.
export const FAT_CALORIE_SHARE = 0.25
// A student may choose their own share, inside the Dietary Guidelines' range.
export const FAT_PERCENT_RANGE = { low: 20, high: 35 }
// The Dietary Guidelines' minimum daily carbohydrate (the RDA), for the brain's needs.
const MINIMUM_CARB_GRAMS = 130

/** Resting calories by the Mifflin-St Jeor equation. */
export function mifflinStJeor(profile: Profile): number {
  const base = 10 * profile.weightKg + 6.25 * profile.heightCm - 5 * profile.age
  return profile.sex === 'male' ? base + 5 : base - 161
}

function isCalorieDeficitGoal(profile: Profile): boolean {
  const deficitGoal = profile.bodyGoal === 'loseFat' || profile.bodyGoal === 'recomp'
  return deficitGoal && noDeficitReason(profile) === null
}

/** A protein rate, what weight it multiplies, and the range around it. */
export type ProteinRule = {
  gramsPerKg: number
  rangeGramsPerKg: { low: number; high: number }
  basis: 'bodyWeight' | 'leanMass'
}

/**
 * Picks the protein rule for a profile:
 * - Lifting in a calorie deficit: 2.3–3.1 g per kg of lean mass (Helms et al. 2014,
 *   repeated in the ISSN position stand), aiming at 2.5 because the review advises
 *   going higher in the range for a cut.
 * - Lifting otherwise: 1.6 g per kg of body weight, where extra protein stopped adding
 *   muscle in a meta-analysis of 49 trials (Morton et al. 2018), up to 2.2.
 * - Endurance or team sport: 1.6, and other exercise 1.4, within the ISSN's 1.4–2.0.
 * - Little exercise: the Recommended Dietary Allowance of 0.8.
 */
export function proteinRule(profile: Profile): ProteinRule {
  // Extra protein can strain the kidneys, so stay at the Recommended Dietary Allowance.
  if (profile.conditions.includes('kidneyDisease')) {
    return { gramsPerKg: 0.8, rangeGramsPerKg: { low: 0.8, high: 0.8 }, basis: 'bodyWeight' }
  }
  const rule = proteinRuleForTraining(profile)
  if (
    profile.conditions.includes('pregnantOrBreastfeeding') &&
    (rule.basis === 'leanMass' || rule.gramsPerKg < PREGNANCY_PROTEIN_GRAMS_PER_KG)
  ) {
    return {
      gramsPerKg: PREGNANCY_PROTEIN_GRAMS_PER_KG,
      rangeGramsPerKg: { low: PREGNANCY_PROTEIN_GRAMS_PER_KG, high: 1.6 },
      basis: 'bodyWeight',
    }
  }
  return rule
}

function proteinRuleForTraining(profile: Profile): ProteinRule {
  const lifting = profile.trainingFocus === 'strength' || profile.bodyGoal === 'buildMuscle'
  const deficit = isCalorieDeficitGoal(profile)
  if (deficit && lifting) {
    return { gramsPerKg: 2.5, rangeGramsPerKg: { low: 2.3, high: 3.1 }, basis: 'leanMass' }
  }
  if (lifting) {
    return { gramsPerKg: 1.6, rangeGramsPerKg: { low: 1.6, high: 2.2 }, basis: 'bodyWeight' }
  }
  if (profile.trainingFocus === 'generalHealth' && profile.activityLevel === 'sedentary') {
    // In a deficit, extra protein helps keep muscle even without exercise.
    return deficit
      ? { gramsPerKg: 1.2, rangeGramsPerKg: { low: 1.2, high: 1.6 }, basis: 'bodyWeight' }
      : { gramsPerKg: 0.8, rangeGramsPerKg: { low: 0.8, high: 1.2 }, basis: 'bodyWeight' }
  }
  const gramsPerKg = profile.trainingFocus === 'generalHealth' && !deficit ? 1.4 : 1.6
  return { gramsPerKg, rangeGramsPerKg: { low: 1.4, high: 2.0 }, basis: 'bodyWeight' }
}

/**
 * Estimates body fat from body mass index, age, and sex with the Deurenberg equation
 * (British Journal of Nutrition, 1991). It runs high for muscular people, so a
 * student's own estimate replaces it when given.
 */
export function deurenbergBodyFatPercent(profile: Profile): number {
  const heightMeters = profile.heightCm / 100
  const bodyMassIndex = profile.weightKg / (heightMeters * heightMeters)
  const maleTerm = profile.sex === 'male' ? 1 : 0
  return 1.2 * bodyMassIndex + 0.23 * profile.age - 10.8 * maleTerm - 5.4
}

function clamp(value: number, range: { low: number; high: number }): number {
  return Math.min(range.high, Math.max(range.low, value))
}

function roundToTen(calories: number): number {
  return Math.round(calories / 10) * 10
}

export function calculateTargets(profile: Profile): Targets {
  const notes: string[] = []
  const restingCalories = mifflinStJeor(profile)
  const formulaMaintenanceCalories = restingCalories * ACTIVITY_MULTIPLIERS[profile.activityLevel]
  const maintenanceCalories = profile.ownMaintenance?.calories ?? formulaMaintenanceCalories

  const direction = goalDirection(profile.bodyGoal)
  const pace = profile.paceKgPerWeek > 0 ? profile.paceKgPerWeek : SLOW_PACE_KG_PER_WEEK
  const sign = direction === 'lose' ? -1 : direction === 'gain' ? 1 : 0
  let adjustment = sign * Math.min(dailyCalorieChange(pace), MAX_DAILY_CALORIE_CHANGE)

  const deficitBlockedBy = noDeficitReason(profile)
  if (adjustment < 0 && deficitBlockedBy) {
    adjustment = 0
    notes.push(deficitBlockedBy)
  } else if (direction !== 'maintain') {
    notes.push(...paceWarnings(profile.bodyGoal, pace, profile.weightKg))
  }
  if (profile.conditions.includes('kidneyDisease')) {
    notes.push(
      'With kidney disease, protein stays at the standard 0.8 g per kg rather than going higher.',
    )
  }

  const highBloodPressure = profile.conditions.includes('highBloodPressure')
  if (highBloodPressure) {
    notes.push(
      'With high blood pressure, the sodium limit is 1,500 mg, the American Heart Association’s ideal limit.',
    )
  }

  let calories = maintenanceCalories + adjustment
  const minimum = MINIMUM_CALORIES[profile.sex]
  const raisedToCalorieFloor = calories < minimum
  if (raisedToCalorieFloor) {
    calories = minimum
    notes.push(
      `The target was raised to ${minimum} calories, the usual floor for eating without medical supervision.`,
    )
  }
  calories = roundToTen(calories)

  const bodyFatIsEstimated = profile.bodyFatPercent === null
  const bodyFatPercent = profile.bodyFatPercent ?? deurenbergBodyFatPercent(profile)
  const leanMassKg = profile.weightKg * (1 - bodyFatPercent / 100)
  const protein = proteinRule(profile)
  const proteinBaseKg = protein.basis === 'leanMass' ? leanMassKg : profile.weightKg
  const proteinRangeGrams = {
    low: Math.round(proteinBaseKg * protein.rangeGramsPerKg.low),
    high: Math.round(proteinBaseKg * protein.rangeGramsPerKg.high),
  }
  // Held inside the range, which moves when the student's weight or goal changes later.
  const proteinGrams = profile.ownProteinGrams
    ? clamp(profile.ownProteinGrams, proteinRangeGrams)
    : Math.round(proteinBaseKg * protein.gramsPerKg)
  const fatPercent = profile.ownFatPercent
    ? clamp(profile.ownFatPercent, FAT_PERCENT_RANGE)
    : FAT_CALORIE_SHARE * 100
  const fatGrams = Math.round((calories * fatPercent) / 100 / CALORIES_PER_GRAM_FAT)
  const carbGrams = Math.max(
    0,
    Math.round(
      (calories - proteinGrams * CALORIES_PER_GRAM_PROTEIN - fatGrams * CALORIES_PER_GRAM_FAT) /
        CALORIES_PER_GRAM_CARB,
    ),
  )
  const fiberByCalories = Math.round((calories / 1000) * FIBER_GRAMS_PER_1000_CALORIES)
  const fiberAdequateIntake = FIBER_ADEQUATE_INTAKE_GRAMS[profile.sex]
  const fiberGrams = Math.max(fiberByCalories, fiberAdequateIntake)
  if (carbGrams < MINIMUM_CARB_GRAMS) {
    notes.push(
      `Protein and fat leave ${carbGrams} g of carbs, under the ${MINIMUM_CARB_GRAMS} g daily minimum in the Dietary Guidelines. Consider a smaller deficit.`,
    )
  }
  return {
    restingCalories: Math.round(restingCalories),
    activityMultiplier: ACTIVITY_MULTIPLIERS[profile.activityLevel],
    maintenanceCalories: profile.ownMaintenance
      ? Math.round(maintenanceCalories)
      : roundToTen(maintenanceCalories),
    maintenanceIsOwn: profile.ownMaintenance !== null,
    formulaMaintenanceCalories: roundToTen(formulaMaintenanceCalories),
    goalCalorieChange: adjustment,
    raisedToCalorieFloor,
    calories,
    proteinGrams,
    proteinRangeGrams,
    proteinRule: protein,
    proteinIsOwn: Boolean(profile.ownProteinGrams),
    fatPercent,
    bodyFatPercent: Math.round(bodyFatPercent * 10) / 10,
    bodyFatIsEstimated,
    leanMassKg: Math.round(leanMassKg * 10) / 10,
    fiberGrams,
    fiberMinimumGrams: Math.min(FIBER_MINIMUM_GRAMS[profile.sex], fiberGrams),
    carbGrams,
    fatGrams,
    sodiumGoalMilligrams: highBloodPressure
      ? HIGH_BLOOD_PRESSURE_SODIUM_MILLIGRAMS
      : SODIUM_GOAL_MILLIGRAMS,
    sodiumLimitMilligrams: highBloodPressure
      ? HIGH_BLOOD_PRESSURE_SODIUM_MILLIGRAMS
      : SODIUM_LIMIT_MILLIGRAMS,
    addedSugarLimitGrams: AHA_ADDED_SUGAR_GRAMS[profile.sex],
    saturatedFatLimitGrams: Math.round(
      (calories * AHA_SATURATED_FAT_SHARE) / CALORIES_PER_GRAM_FAT,
    ),
    notes,
  }
}
