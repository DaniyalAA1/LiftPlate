// The student's gym: what equipment it has, and fitting a plan to it by putting the
// closest exercise it can do in place of each one it cannot.

import {
  alternatives,
  CORE_EXERCISES,
  COVERAGE,
  findExercise,
  GYM_EQUIPMENT,
  gymProblem,
  isPlanExercise,
  jointsStressed,
  sharedCoverage,
  type Equipment,
} from './exercises.ts'
import { planStartWeight } from './programEditing.ts'
import {
  findTemplate,
  GYM_LIST_VERSION,
  MAX_SETS,
  refreshFromTemplate,
  type PlannedExercise,
  type Program,
  type ProgramDay,
  type ProgramTemplate,
} from './programs.ts'

export type GymPreset = { id: string; label: string; missing: Equipment[] }

/** Common setups, so most students tap once instead of five times. */
export const GYM_PRESETS: GymPreset[] = [
  { id: 'full', label: 'Full gym', missing: [] },
  {
    id: 'dumbbells-bar',
    label: 'Dumbbells + pull-up bar',
    missing: ['barbell', 'kettlebell', 'cable', 'machine', 'band'],
  },
  {
    id: 'dumbbells',
    label: 'Dumbbells only',
    missing: ['barbell', 'kettlebell', 'cable', 'machine', 'band', 'bar'],
  },
]

/** The preset that matches exactly what is missing, if one does. */
export function matchingPreset(missing: Equipment[]): GymPreset | null {
  return (
    GYM_PRESETS.find(
      (preset) =>
        preset.missing.length === missing.length &&
        preset.missing.every((equipment) => missing.includes(equipment)),
    ) ?? null
  )
}

export function setMissingEquipment(program: Program, missing: Equipment[]): Program {
  return {
    ...program,
    missingEquipment: GYM_EQUIPMENT.map((option) => option.value).filter((equipment) =>
      missing.includes(equipment),
    ),
    gymListVersion: GYM_LIST_VERSION,
  }
}

/** Marks a piece of equipment as at the gym or not. */
export function toggleEquipment(program: Program, equipment: Equipment): Program {
  const missing = program.missingEquipment.includes(equipment)
    ? program.missingEquipment.filter((each) => each !== equipment)
    : [...program.missingEquipment, equipment]
  return setMissingEquipment(program, missing)
}

/** Undoes "not at my gym" for one exercise, so swaps can offer it again. */
export function restoreAtGym(program: Program, exerciseId: string): Program {
  return { ...program, notAtGym: program.notAtGym.filter((id) => id !== exerciseId) }
}

export type GymIssue = { day: ProgramDay; index: number; planned: PlannedExercise; problem: string }

/** The exercises in the plan that the student's gym cannot do, and why. */
export function gymIssues(program: Program): GymIssue[] {
  return program.days.flatMap((day) =>
    day.exercises.flatMap((planned, index) => {
      const problem = gymProblem(planned.exerciseId, program)
      return problem === null ? [] : [{ day, index, planned, problem }]
    }),
  )
}

export type GymChange = { dayName: string; from: string; to: string | null }

/**
 * The plan with every exercise the gym cannot do replaced by the closest one it can,
 * keeping sets and reps. A day gets an exercise it does not already have, unless the only
 * close fit is already in it: then that exercise takes the extra sets, so a day never has
 * the same exercise twice and each muscle keeps its work. An exercise with no fit at all
 * stays, listed with `to: null`.
 */
export function adaptToGym(program: Program): { program: Program; changes: GymChange[] } {
  const changes: GymChange[] = []
  const nameOf = (id: string) => findExercise(id, program.customExercises)?.name ?? 'Exercise'
  const days = program.days.map((day) => {
    const kept: PlannedExercise[] = []
    const extraSets = new Map<string, PlannedExercise[]>()
    for (const planned of day.exercises) {
      const id = planned.exerciseId
      if (gymProblem(id, program) === null) {
        kept.push({ ...planned })
        continue
      }
      // A plan exercise is swapped for another plan exercise, as before the full library.
      const fromPlan = CORE_EXERCISES.some((exercise) => exercise.id === id)
      const options = alternatives(id, program.customExercises, program).filter(
        (option) => !fromPlan || isPlanExercise(option),
      )
      const inDay = new Set([...day.exercises, ...kept].map((each) => each.exerciseId))
      const best = options[0]
      const fresh = options.find((option) => !inDay.has(option.id))
      const from = nameOf(id)
      if (
        fresh &&
        (fresh === best || sharedCoverage(id, fresh.id) >= sharedCoverage(id, best.id))
      ) {
        kept.push({
          ...planned,
          exerciseId: fresh.id,
          startWeight: planStartWeight(program, fresh.id),
          swappedFrom: planned.swappedFrom ?? id,
        })
        changes.push({ dayName: day.name, from, to: fresh.name })
      } else if (best) {
        const original = { ...planned, exerciseId: planned.swappedFrom ?? id }
        delete original.swappedFrom
        extraSets.set(best.id, [...(extraSets.get(best.id) ?? []), original])
        changes.push({ dayName: day.name, from, to: `more sets of ${best.name}` })
      } else {
        kept.push({ ...planned })
        changes.push({ dayName: day.name, from, to: null })
      }
    }
    const exercises = kept.map((each) => {
      const given = extraSets.get(each.exerciseId) ?? []
      extraSets.delete(each.exerciseId)
      if (given.length === 0) return each
      const extra = given.reduce((sum, original) => sum + original.sets, 0)
      return {
        ...each,
        sets: Math.min(MAX_SETS, each.sets + extra),
        borrowed: [...(each.borrowed ?? []), ...given],
      }
    })
    return { ...day, exercises }
  })
  return { program: { ...program, days }, changes }
}

/** Whether the student's gym and joints allow this exercise. */
function allowed(program: Program, exerciseId: string): boolean {
  return (
    gymProblem(exerciseId, program) === null &&
    !jointsStressed(exerciseId).some((joint) => program.avoidJoints.includes(joint))
  )
}

/**
 * Undoes gym swaps the gym no longer needs: once it has the equipment again, each
 * exercise goes back to the one it replaced, and sets taken over go back to theirs.
 */
export function restoreForGym(program: Program): { program: Program; changes: GymChange[] } {
  const changes: GymChange[] = []
  const nameOf = (id: string) => findExercise(id, program.customExercises)?.name ?? 'Exercise'
  const days = program.days.map((day) => {
    const inDay = new Set(day.exercises.map((each) => each.exerciseId))
    const exercises: PlannedExercise[] = []
    for (const planned of day.exercises) {
      const { swappedFrom, borrowed, ...plain } = planned
      let current: PlannedExercise = { ...plain }
      if (swappedFrom && !allowed(program, swappedFrom)) current.swappedFrom = swappedFrom
      if (swappedFrom && allowed(program, swappedFrom) && !inDay.has(swappedFrom)) {
        current = {
          ...plain,
          exerciseId: swappedFrom,
          startWeight: planStartWeight(program, swappedFrom),
        }
        inDay.add(swappedFrom)
        changes.push({
          dayName: day.name,
          from: nameOf(planned.exerciseId),
          to: nameOf(swappedFrom),
        })
      } else if (swappedFrom && allowed(program, swappedFrom)) {
        current.swappedFrom = swappedFrom
      }
      const back = (borrowed ?? []).filter(
        (each) => allowed(program, each.exerciseId) && !inDay.has(each.exerciseId),
      )
      const keep = (borrowed ?? []).filter((each) => !back.includes(each))
      if (keep.length > 0) current.borrowed = keep
      const given = back.reduce((sum, each) => sum + each.sets, 0)
      if (given > 0) current.sets = Math.max(1, current.sets - given)
      exercises.push(current)
      for (const each of back) {
        exercises.push({ ...each, startWeight: planStartWeight(program, each.exerciseId) })
        inDay.add(each.exerciseId)
        changes.push({
          dayName: day.name,
          from: `sets of ${nameOf(current.exerciseId)}`,
          to: nameOf(each.exerciseId),
        })
      }
    }
    return { ...day, exercises }
  })
  return { program: { ...program, days }, changes }
}

/**
 * What to add for a part of a muscle the plan misses, from what the student's gym has and
 * their joints allow, such as ["dumbbell pullover"]; empty when nothing there trains it.
 */
export function coverageOptions(program: Program, slotId: string): string[] {
  const slot = COVERAGE.find((each) => each.id === slotId)
  if (!slot) return []
  return slot.exerciseIds
    .filter((id) => allowed(program, id))
    .slice(0, 2)
    .map((id) => (findExercise(id, [])?.name ?? id).toLowerCase())
}

/**
 * "My gym doesn't have this": remembers it, and puts the replacement in its place
 * everywhere in the plan, so every day that had it changes at once.
 */
export function markNotAtGym(program: Program, exerciseId: string, replacementId: string): Program {
  const startWeight = planStartWeight(program, replacementId)
  return {
    ...program,
    notAtGym: program.notAtGym.includes(exerciseId)
      ? program.notAtGym
      : [...program.notAtGym, exerciseId],
    days: program.days.map((day) => ({
      ...day,
      exercises: day.exercises.map((exercise) =>
        exercise.exerciseId === exerciseId
          ? {
              ...exercise,
              exerciseId: replacementId,
              startWeight,
              swappedFrom: exercise.swappedFrom ?? exerciseId,
            }
          : exercise,
      ),
    })),
  }
}

/**
 * The plan's template rebuilt for the gym as it is now, when that differs from the plan:
 * a way back for a plan whose swaps were not remembered, or after many changes.
 */
export function rebuiltForGym(
  program: Program,
): { template: ProgramTemplate; program: Program } | null {
  const template = findTemplate(program.templateId)
  if (!template) return null
  const rebuilt = adaptToGym(refreshFromTemplate(program, template)).program
  const exerciseIds = (plan: Program) =>
    JSON.stringify(plan.days.map((day) => day.exercises.map((each) => each.exerciseId)))
  return exerciseIds(rebuilt) === exerciseIds(program) ? null : { template, program: rebuilt }
}
