// Saves the profile in this browser's storage. Without an account it stays on this device;
// a signed-in student's copy also syncs to their account (see src/account/).

import { readProfileForm, profileToForm } from './profileForm.ts'
import {
  ENJOYMENT_BALANCES,
  FIBER_PRIORITIES,
  HEALTH_CONDITIONS,
  MAINTENANCE_SOURCES,
  MEAL_NAMES,
  type OwnMaintenance,
  type Profile,
} from './profileTypes.ts'
import { LOVABLE_KINDS, SKIPPABLE_KINDS, type FoodKindChoices } from '../likes/foodKinds.ts'
import { RED_MEAT_LIMITS } from '../plan/redMeat.ts'
import {
  NO_TREATS,
  TREAT_MODES,
  TREAT_SIZES,
  WEEKDAYS,
  type TreatSettings,
} from '../plan/treats.ts'
import { AVOIDABLE_TAGS, DIETS, type Restrictions } from './restrictions.ts'
import { ADJUSTMENT_STYLES } from '../tracker/mealAdjustment.ts'
import {
  NO_SNACK_ROUTINE,
  SNACK_FEELINGS,
  SNACK_FREQUENCIES,
  SNACK_KINDS,
  type SnackRoutine,
} from '../tracker/snacks.ts'
import { WORKOUT_CALORIE_STYLES } from '../tracker/workouts.ts'

export const PROFILE_STORAGE_KEY = 'profile-v1'

/** Treat settings from saved text; profiles saved before treats existed have them off. */
function readTreats(stored: Partial<TreatSettings> | undefined): TreatSettings {
  if (stored === undefined) return NO_TREATS
  return {
    mode: TREAT_MODES.find((option) => option.value === stored.mode)?.value ?? NO_TREATS.mode,
    days: keepKnown(stored.days, WEEKDAYS),
    perWeek: typeof stored.perWeek === 'number' ? stored.perWeek : NO_TREATS.perWeek,
    size: TREAT_SIZES.find((option) => option.value === stored.size)?.value ?? NO_TREATS.size,
  }
}

/** The snacking routine from saved text; profiles saved before it existed snack rarely. */
function readSnacking(stored: Partial<SnackRoutine> | undefined): SnackRoutine {
  if (stored === undefined) return NO_SNACK_ROUTINE
  return {
    frequency:
      SNACK_FREQUENCIES.find((option) => option.value === stored.frequency)?.value ??
      NO_SNACK_ROUTINE.frequency,
    usual: keepKnown(
      stored.usual,
      SNACK_KINDS.map((kind) => kind.value),
    ),
    feeling:
      SNACK_FEELINGS.find((option) => option.value === stored.feeling)?.value ??
      NO_SNACK_ROUTINE.feeling,
  }
}

/** The student's own maintenance from saved text; profiles saved before it existed use the formula. */
function readOwnMaintenance(
  stored: Partial<OwnMaintenance> | null | undefined,
): OwnMaintenance | null {
  if (!stored || typeof stored.calories !== 'number') return null
  return {
    calories: stored.calories,
    source: MAINTENANCE_SOURCES.find((option) => option.value === stored.source)?.value ?? 'other',
  }
}

function positiveOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}

function keepKnown<Value>(list: unknown, known: readonly Value[]): Value[] {
  return Array.isArray(list) ? known.filter((value) => list.includes(value)) : []
}

/**
 * Reads a profile from saved text, such as browser storage or a backup code. Returns
 * null if the text is damaged or does not make sense as a profile.
 */
export function readStoredProfile(json: string): Profile | null {
  try {
    const stored = JSON.parse(json) as Partial<Profile>
    const restrictions: Partial<Restrictions> = stored.restrictions ?? {}
    // Profiles saved before a question existed have no answer for it, and anything
    // unrecognized in a list is dropped.
    const parsed = {
      ...stored,
      bodyFatPercent: stored.bodyFatPercent ?? null,
      ownMaintenance: readOwnMaintenance(stored.ownMaintenance),
      restrictions: {
        diets: keepKnown(
          restrictions.diets,
          DIETS.map((diet) => diet.value),
        ),
        avoid: keepKnown(restrictions.avoid, AVOIDABLE_TAGS),
        celiac: restrictions.celiac === true,
        lactoseIntolerant: restrictions.lactoseIntolerant === true,
      },
      conditions: keepKnown(
        stored.conditions,
        HEALTH_CONDITIONS.map((condition) => condition.value),
      ),
      // Before this question existed, targets were for the whole day across any meals.
      mealsEaten:
        stored.mealsEaten === undefined ? MEAL_NAMES : keepKnown(stored.mealsEaten, MEAL_NAMES),
      // Before this question existed, every meal started on "Eat here".
      toGoMeals: keepKnown(stored.toGoMeals, MEAL_NAMES),
      enjoymentBalance:
        ENJOYMENT_BALANCES.find((option) => option.value === stored.enjoymentBalance)?.value ??
        'balanced',
      // Before this question existed, fiber counted the standard amount.
      fiberPriority:
        FIBER_PRIORITIES.find((option) => option.value === stored.fiberPriority)?.value ??
        'standard',
      // Before this question existed, no kinds were loved or skipped.
      foodKinds: {
        loved: keepKnown(
          (stored.foodKinds as Partial<FoodKindChoices> | undefined)?.loved,
          LOVABLE_KINDS.map((kind) => kind.id),
        ),
        skipped: keepKnown(
          (stored.foodKinds as Partial<FoodKindChoices> | undefined)?.skipped,
          SKIPPABLE_KINDS.map((kind) => kind.id),
        ),
      },
      redMeatLimit:
        RED_MEAT_LIMITS.find((option) => option.value === stored.redMeatLimit)?.value ??
        'guideline',
      sweetTreats: readTreats(stored.sweetTreats),
      ownProteinGrams: positiveOrNull(stored.ownProteinGrams),
      ownFatPercent: positiveOrNull(stored.ownFatPercent),
      goalWeightKg: positiveOrNull(stored.goalWeightKg),
      adjustAfterEating:
        ADJUSTMENT_STYLES.find((option) => option.value === stored.adjustAfterEating)?.value ??
        'partway',
      snacking: readSnacking(stored.snacking),
      // Profiles saved before workouts could be logged get the recommended setting.
      workoutCalories:
        WORKOUT_CALORIE_STYLES.find((option) => option.value === stored.workoutCalories)?.value ??
        'half',
    } as Profile
    // Run it through the same checks as the form, so a damaged or outdated copy is
    // ignored instead of breaking the screen.
    // The choices that depend on weight and height are left out: one that no longer fits
    // must not cost the student the whole profile, and calculateTargets holds it in range.
    const result = readProfileForm({
      ...profileToForm(parsed),
      ownProteinGrams: '',
      ownFatPercent: '',
      goalWeight: '',
    })
    return 'profile' in result ? parsed : null
  } catch {
    return null
  }
}

/** Loads the saved profile, or null if there is none or it cannot be read. */
export function loadProfile(): Profile | null {
  try {
    const saved = localStorage.getItem(PROFILE_STORAGE_KEY)
    return saved === null ? null : readStoredProfile(saved)
  } catch {
    return null
  }
}

/** Removes the saved profile from this device, so the form starts empty. */
export function clearProfile() {
  try {
    localStorage.removeItem(PROFILE_STORAGE_KEY)
  } catch {
    // The browser refused storage, so there is no saved profile to remove.
  }
}

/** Saves the profile. Returns false if the browser refused, such as in private mode. */
export function saveProfile(profile: Profile): boolean {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile))
    return true
  } catch {
    return false
  }
}
