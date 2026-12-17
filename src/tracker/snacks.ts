// The student's snacking routine, described in everyday words rather than calories:
// how often they snack, what they usually have, and how they feel about it. The app
// turns this into calories set aside each day, so the meals are planned around the
// routine instead of fighting it. (Daniyal, 2026-11-02: tailor it to each person, and
// never force a routine change that works for them.)

import type { HealthCondition, Profile } from '../profile/profileTypes.ts'
import { typicalFood } from '../foods/typicalFoods.ts'
import type { NewFood } from './foodLog.ts'

export type SnackFrequency = 'rarely' | 'once' | 'few'
export type SnackFeeling = 'works' | 'structure' | 'moreFood'
export type SnackKind =
  'greekYogurt' | 'fruit' | 'proteinBar' | 'nuts' | 'chips' | 'sweets' | 'granola' | 'other'

export type SnackRoutine = {
  frequency: SnackFrequency
  usual: SnackKind[]
  feeling: SnackFeeling
}

export const NO_SNACK_ROUTINE: SnackRoutine = { frequency: 'rarely', usual: [], feeling: 'works' }

export const SNACK_FREQUENCIES: { value: SnackFrequency; label: string; perDay: number }[] = [
  { value: 'rarely', label: 'Rarely', perDay: 0 },
  { value: 'once', label: 'About once a day', perDay: 1 },
  { value: 'few', label: 'A few times a day', perDay: 2 },
]

export const SNACK_FEELINGS: { value: SnackFeeling; label: string }[] = [
  { value: 'works', label: 'It works for me' },
  { value: 'structure', label: 'I’d like more structure' },
  { value: 'moreFood', label: 'I have trouble eating enough' },
]

/**
 * Typical single portions, rounded, from common package labels: a 5.3 oz cup of
 * flavored Greek yogurt, a medium piece of fruit, a 1 oz handful of nuts or bag of
 * chips, and so on. Close enough to plan with; a student who knows better can log
 * exact numbers in the Today tab.
 */
export const SNACK_KINDS: {
  value: SnackKind
  label: string
  calories: number
  proteinGrams: number | null
}[] = [
  { value: 'greekYogurt', label: 'Greek yogurt', calories: 140, proteinGrams: 13 },
  { value: 'fruit', label: 'Fruit', calories: 100, proteinGrams: 1 },
  { value: 'proteinBar', label: 'Protein bar', calories: 200, proteinGrams: 20 },
  { value: 'nuts', label: 'Nuts', calories: 170, proteinGrams: 6 },
  { value: 'chips', label: 'Chips', calories: 160, proteinGrams: 2 },
  { value: 'sweets', label: 'Cookies or sweets', calories: 200, proteinGrams: 2 },
  { value: 'granola', label: 'Cereal or granola', calories: 200, proteinGrams: 5 },
  { value: 'other', label: 'Something else', calories: 200, proteinGrams: null },
]

// For someone who has trouble eating enough, at least this share of the day goes to
// snacks, so no single plate has to be huge.
const MORE_FOOD_SNACK_SHARE = 0.15
// A plate this big can be hard to finish; someone gaining may like to move some to snacks.
const BIG_PLATE_CALORIES = 1000
// Easy, calorie-dense ideas offered (never pushed) to someone who has trouble eating enough.
export const EASY_ADD_ONS = 'nuts, granola, peanut butter on toast, or a glass of whole milk'

export function snackKind(value: SnackKind) {
  return SNACK_KINDS.find((kind) => kind.value === value)!
}

/**
 * How many snacks a day the meals leave room for. Snacks are not always eaten and meals
 * are, so the meals aim at the whole day and a snack is suggested only when they can't
 * reach it (Daniyal, 2026-12-17). Someone who has trouble eating enough still gets room
 * for their snacks, at least one, so no plate has to be huge.
 */
export function plannedSnacksPerDay(routine: SnackRoutine): number {
  if (routine.feeling !== 'moreFood') return 0
  const perDay = SNACK_FREQUENCIES.find((option) => option.value === routine.frequency)!.perDay
  return Math.max(perDay, 1)
}

/**
 * Calories set aside each day for the usual snacks, taken out of the meals' shares. The
 * number of snacks comes from the routine, unless a day's plan chooses its own.
 */
export function snackAllowance(
  routine: SnackRoutine,
  dailyCalories: number,
  perDay: number = plannedSnacksPerDay(routine),
): number {
  if (perDay <= 0) return 0
  const kinds = routine.usual.length > 0 ? routine.usual : (['other'] as SnackKind[])
  const average = kinds.reduce((sum, value) => sum + snackKind(value).calories, 0) / kinds.length
  const fromHabit = perDay * average
  if (routine.feeling === 'moreFood') {
    return Math.max(fromHabit, Math.round(dailyCalories * MORE_FOOD_SNACK_SHARE))
  }
  return fromHabit
}

/**
 * Protein in the calories set aside for snacks, from the usual snacks' typical protein per
 * calorie. Null when a usual snack's protein is unknown ("Something else") or none are chosen,
 * so the meals keep their even share of protein.
 */
export function snackAllowanceProtein(routine: SnackRoutine, allowance: number): number | null {
  if (allowance === 0 || routine.usual.length === 0) return null
  const kinds = routine.usual.map(snackKind)
  if (kinds.some((kind) => kind.proteinGrams === null)) return null
  const proteinPerCalorie =
    kinds.reduce((sum, kind) => sum + (kind.proteinGrams ?? 0) / kind.calories, 0) / kinds.length
  return allowance * proteinPerCalorie
}

/** The food log entry for one of the student's usual snacks. */
export function usualSnackFood(value: SnackKind, date: string): NewFood {
  const kind = snackKind(value)
  const food = typicalFood(value, kind.label, kind.calories, date)
  // The protein the meals were planned around, when the snack has one.
  return { ...food, proteinGrams: kind.proteinGrams ?? food.proteinGrams, usualSnack: true }
}

/**
 * One line about the routine for the Today tab. Neutral for everyone: it never tells
 * anyone to eat less, and for a student with past or current disordered eating it does
 * not push eating more either.
 */
export function routineNote(
  routine: SnackRoutine,
  allowance: number,
  conditions: HealthCondition[],
): string | null {
  if (allowance === 0) return null
  const calories = Math.round(allowance).toLocaleString('en-US')
  const perDay = plannedSnacksPerDay(routine)
  const snacks = perDay === 1 ? '1 snack' : `${perDay} snacks`
  if (routine.feeling === 'structure') {
    return `Your plan: ${snacks} a day, about ${calories} calories, already counted in your meals.`
  }
  if (routine.feeling === 'moreFood') {
    const ideas = conditions.includes('disorderedEating') ? '' : ` Easy ideas: ${EASY_ADD_ONS}.`
    return `About ${calories} calories of your day are for snacks, so meals don’t have to be huge.${ideas}`
  }
  return `About ${calories} calories a day are set aside for these, so logging them won’t change your meals.`
}

/**
 * One line for the suggested plates about snacks: what is set aside, or, for someone
 * trying to gain who rarely snacks and faces very large plates, a gentle option (never
 * for a student with past or current disordered eating).
 */
export function snackNote(
  profile: Profile,
  allowance: number,
  mealCalories: number,
): string | null {
  const calories = Math.round(allowance).toLocaleString('en-US')
  if (allowance > 0) {
    const kinds = profile.snacking.usual.map((value) => snackKind(value).label.toLowerCase())
    const which = kinds.length > 0 ? ` (${kinds.join(', ')})` : ''
    return `About ${calories} calories a day are set aside for your usual snacks${which}, so this plate leaves room for them.`
  }
  const gaining = profile.bodyGoal === 'buildMuscle' || profile.bodyGoal === 'gainWeight'
  if (
    gaining &&
    mealCalories >= BIG_PLATE_CALORIES &&
    !profile.conditions.includes('disorderedEating')
  ) {
    return 'Big plates hard to finish? In Profile, under snacks, choose “I have trouble eating enough” and part of this moves to easy snacks.'
  }
  return null
}

// A day this many grams short of protein, or this share short of calories, gets a snack
// suggested; less is within what labels and scoops vary by.
const SNACK_PROTEIN_GAP_GRAMS = 5
const SNACK_CALORIE_GAP_SHARE = 0.1
// Never more than this many of one snack in a suggestion.
const MOST_OF_ONE_SNACK = 2
// Offered when none of the student's usual snacks has much protein.
const PROTEIN_SNACKS: SnackKind[] = ['greekYogurt', 'proteinBar']

export type SnackSuggestion = {
  kind: SnackKind
  count: number
  proteinGrams: number
  calories: number
  /** "Meals alone leave protein 15 g short. A protein bar (20 g protein, 200 cal) closes it." */
  text: string
}

const article = (label: string) => (/^[aeiou]/i.test(label) ? 'an' : 'a')

/**
 * A snack for a day the meals can't complete, chosen from the student's usual snacks: the
 * fewest calories that close the protein gap, or for a day short only of calories, the
 * smallest that closes that. Null when the meals reach both, or for a student with past or
 * current disordered eating, who is never pushed to eat more.
 */
export function snackToClose(
  profile: Pick<Profile, 'snacking' | 'conditions'>,
  short: { proteinGrams: number; calories: number },
  calorieTarget: number,
): SnackSuggestion | null {
  if (profile.conditions.includes('disorderedEating')) return null
  const proteinGap = Math.round(short.proteinGrams)
  const calorieGap = Math.round(short.calories)
  const needsProtein = proteinGap >= SNACK_PROTEIN_GAP_GRAMS
  if (!needsProtein && calorieGap < calorieTarget * SNACK_CALORIE_GAP_SHARE) return null

  const usual = profile.snacking.usual.map(snackKind)
  const withProtein = usual.filter((kind) => (kind.proteinGrams ?? 0) >= 10)
  const options = needsProtein
    ? withProtein.length > 0
      ? withProtein
      : PROTEIN_SNACKS.map(snackKind)
    : usual.filter((kind) => kind.value !== 'other').length > 0
      ? usual.filter((kind) => kind.value !== 'other')
      : [snackKind('fruit'), ...PROTEIN_SNACKS.map(snackKind)]
  const gapOf = (kind: (typeof SNACK_KINDS)[number]) =>
    needsProtein ? proteinGap / (kind.proteinGrams ?? 1) : calorieGap / kind.calories
  const choices = options.flatMap((kind) => {
    const count = Math.min(MOST_OF_ONE_SNACK, Math.max(1, Math.ceil(gapOf(kind))))
    const proteinGrams = (kind.proteinGrams ?? 0) * count
    const calories = kind.calories * count
    const closes = needsProtein ? proteinGrams >= proteinGap : calories >= calorieGap
    return [{ kind, count, proteinGrams, calories, closes }]
  })
  // The fewest calories among those that close the gap; when none does, the most protein.
  const closing = choices.filter((choice) => choice.closes)
  const best =
    closing.length > 0
      ? closing.reduce((first, second) => (second.calories < first.calories ? second : first))
      : choices.reduce((first, second) =>
          second.proteinGrams > first.proteinGrams ? second : first,
        )

  // "protein bar", but "Greek yogurt" keeps its capital.
  const label = best.kind.label.startsWith('Greek')
    ? best.kind.label
    : best.kind.label.toLowerCase()
  // "2 protein bars", "2 Greek yogurts"; others, such as nuts, by the serving.
  const what =
    best.count === 1
      ? `${article(label)} ${label}`
      : best.kind.value === 'proteinBar' || best.kind.value === 'greekYogurt'
        ? `${best.count} ${label}s`
        : `${best.count} servings of ${label}`
  const numbers = `${best.proteinGrams} g protein, ${best.calories} cal`
  const gapText = needsProtein
    ? `Meals alone leave protein ${proteinGap} g short.`
    : `Meals alone leave you ${calorieGap.toLocaleString('en-US')} calories short.`
  const fix = best.closes
    ? `${what[0].toUpperCase()}${what.slice(1)} (${numbers}) closes it.`
    : `${what[0].toUpperCase()}${what.slice(1)} (${numbers}) gets ${needsProtein ? `${best.proteinGrams} g` : `${best.calories} cal`} of it.`
  return {
    kind: best.kind.value,
    count: best.count,
    proteinGrams: best.proteinGrams,
    calories: best.calories,
    text: `${gapText} ${fix}`,
  }
}
