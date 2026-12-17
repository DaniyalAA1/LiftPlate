// Each daily target beside the range the experts recommend, who recommends it, and where
// the student's own number sits, so a student can see their targets are within the guidelines.

import { AHA_ADDED_SUGAR_GRAMS, GUIDELINES_CALORIE_SHARE } from './targets.ts'
import type { Profile } from './profileTypes.ts'
import { goalDirection, MINIMUM_CALORIES, type Targets } from './targets.ts'

/** A goal the student aims to reach, with the range it should fall in. */
export type GoalGuideline = {
  label: string
  /** The student's target, in `unit`. */
  value: number
  unit: string
  /** The recommended range in `unit`; `high` is null for "at least" goals such as fiber. */
  range: { low: number; high: number | null } | null
  /** The range in words, such as "176–237 g". */
  rangeText: string
  /** Who recommends it. */
  source: string
}

/** A limit to stay under, with what the guidelines say. */
export type LimitGuideline = {
  label: string
  /** The student's limit, already formatted with its unit. */
  limitText: string
  /** The guideline in words, including any stricter advice. */
  guidance: string
  source: string
}

const CALORIES_PER_GRAM_CARB = 4
const CALORIES_PER_GRAM_FAT = 9
const CALORIES_PER_GRAM_SUGAR = 4
// Dietary Guidelines for Americans: acceptable shares of calories.
const CARB_SHARE = { low: 0.45, high: 0.65 }
const FAT_SHARE = { low: 0.2, high: 0.35 }
const MINIMUM_CARB_GRAMS = 130
// NIH and CDC: a deficit of up to 1,000 calories a day; for building muscle, a surplus of
// up to about 500.
const SAFE_DEFICIT = 1000
const LEAN_SURPLUS = 500

function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('en-US')
}

function rangeText(low: number, high: number, unit: string): string {
  return `${formatNumber(low)}–${formatNumber(high)}${unit}`
}

function calorieGuideline(profile: Profile, targets: Targets): GoalGuideline {
  const maintenance = targets.maintenanceCalories
  const direction = goalDirection(profile.bodyGoal)
  const base = { label: 'Calories', value: targets.calories, unit: '' }
  if (direction === 'lose' && targets.goalCalorieChange < 0) {
    const low = Math.max(MINIMUM_CALORIES[profile.sex], maintenance - SAFE_DEFICIT)
    return {
      ...base,
      range: { low, high: maintenance },
      rangeText: rangeText(low, maintenance, ''),
      source: 'NIH and CDC: lose 1 to 2 lb a week, up to 1,000 calories under maintenance.',
    }
  }
  if (direction === 'gain') {
    const high = maintenance + LEAN_SURPLUS
    return {
      ...base,
      range: { low: maintenance, high },
      rangeText: rangeText(maintenance, high, ''),
      source: 'Usual advice for gaining muscle: up to about 500 calories over maintenance.',
    }
  }
  return {
    ...base,
    range: null,
    rangeText: `maintenance, ${formatNumber(maintenance)}`,
    source: 'Eating what you burn keeps your weight steady.',
  }
}

function proteinSource(targets: Targets): string {
  const rule = targets.proteinRule
  const perKg = `${rule.rangeGramsPerKg.low} to ${rule.rangeGramsPerKg.high} g per kg`
  if (rule.basis === 'leanMass') {
    return `Helms et al. 2014 and the ISSN: ${perKg} of lean mass when lifting on a cut.`
  }
  if (rule.rangeGramsPerKg.low === rule.rangeGramsPerKg.high) {
    return `The Recommended Dietary Allowance, ${rule.gramsPerKg} g per kg, kept for kidney disease.`
  }
  if (rule.gramsPerKg === 1.1) return `Institute of Medicine: ${perKg} during pregnancy.`
  if (rule.rangeGramsPerKg.low === 1.6 && rule.rangeGramsPerKg.high === 2.2) {
    return `Morton et al. 2018 and the ISSN: ${perKg} of body weight for building muscle.`
  }
  if (rule.rangeGramsPerKg.low === 1.4) {
    return `ISSN: ${perKg} of body weight for people who exercise.`
  }
  if (rule.rangeGramsPerKg.low === 0.8) {
    return `The Recommended Dietary Allowance: at least 0.8 g per kg of body weight.`
  }
  return `Research on keeping muscle while losing weight: ${perKg} of body weight.`
}

/** The five goals beside their recommended ranges. */
export function goalGuidelines(profile: Profile, targets: Targets): GoalGuideline[] {
  const carbLow = Math.max(
    MINIMUM_CARB_GRAMS,
    (targets.calories * CARB_SHARE.low) / CALORIES_PER_GRAM_CARB,
  )
  const carbHigh = (targets.calories * CARB_SHARE.high) / CALORIES_PER_GRAM_CARB
  const fatLow = (targets.calories * FAT_SHARE.low) / CALORIES_PER_GRAM_FAT
  const fatHigh = (targets.calories * FAT_SHARE.high) / CALORIES_PER_GRAM_FAT
  const protein = targets.proteinRangeGrams
  return [
    calorieGuideline(profile, targets),
    {
      label: 'Protein',
      value: targets.proteinGrams,
      unit: ' g',
      range: protein.low === protein.high ? null : { low: protein.low, high: protein.high },
      rangeText:
        protein.low === protein.high
          ? `${protein.low} g`
          : rangeText(protein.low, protein.high, ' g'),
      source: proteinSource(targets),
    },
    {
      label: 'Carbs',
      value: targets.carbGrams,
      unit: ' g',
      range: { low: Math.round(carbLow), high: Math.round(carbHigh) },
      rangeText: rangeText(carbLow, carbHigh, ' g'),
      source: 'Dietary Guidelines: 45 to 65% of calories, and at least 130 g.',
    },
    {
      label: 'Fat',
      value: targets.fatGrams,
      unit: ' g',
      range: { low: Math.round(fatLow), high: Math.round(fatHigh) },
      rangeText: rangeText(fatLow, fatHigh, ' g'),
      source: 'Dietary Guidelines: 20 to 35% of calories.',
    },
    {
      label: 'Fiber',
      value: targets.fiberGrams,
      unit: ' g',
      range: { low: targets.fiberMinimumGrams, high: null },
      rangeText: `at least ${targets.fiberMinimumGrams} g, more is better`,
      source:
        profile.sex === 'male'
          ? 'American Heart Association and Institute of Medicine: 38 g a day for men, or 14 g per 1,000 calories.'
          : 'American Heart Association and Institute of Medicine: 25 g a day for women, or 14 g per 1,000 calories.',
    },
  ]
}

/** The three limits, where they come from, and the looser Dietary Guidelines. */
export function limitGuidelines(profile: Profile, targets: Targets): LimitGuideline[] {
  const guidelinesGrams = (perGram: number) =>
    Math.round((targets.calories * GUIDELINES_CALORIE_SHARE) / perGram)
  return [
    {
      label: 'Sodium',
      limitText: `${formatNumber(targets.sodiumLimitMilligrams)} mg`,
      guidance: `Aim for ${formatNumber(targets.sodiumGoalMilligrams)} mg or less.`,
      source:
        'World Health Organization: under 2,000 mg. Dietary Guidelines: under 2,300 mg. American Heart Association: 1,500 mg is ideal.',
    },
    {
      label: 'Added sugar',
      limitText: `${targets.addedSugarLimitGrams} g`,
      guidance: `Less is better. The Dietary Guidelines allow up to ${guidelinesGrams(CALORIES_PER_GRAM_SUGAR)} g (10% of calories).`,
      source: `American Heart Association: at most ${AHA_ADDED_SUGAR_GRAMS[profile.sex]} g a day for ${profile.sex === 'male' ? 'men' : 'women'}.`,
    },
    {
      label: 'Saturated fat',
      limitText: `${targets.saturatedFatLimitGrams} g`,
      guidance: `Less is better. The Dietary Guidelines allow up to ${guidelinesGrams(CALORIES_PER_GRAM_FAT)} g (10% of calories).`,
      source: 'American Heart Association: about 6% of calories, for heart health.',
    },
  ]
}

/** Where a value sits against its range. */
export function rangePosition(guideline: GoalGuideline): 'below' | 'within' | 'above' | null {
  const range = guideline.range
  if (range === null) return null
  if (guideline.value < range.low) return 'below'
  if (range.high !== null && guideline.value > range.high) return 'above'
  return 'within'
}
