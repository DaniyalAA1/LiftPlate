// Changes a student makes to their plan. Each returns a new plan and leaves the old one
// as it was, so the screen can save the result and undo is simple.

import { customExerciseId, type Joint, type Muscle } from './exercises.ts'
import { convertWeight, MAX_WEIGHT, type WeightUnit } from './sessions.ts'
import {
  MAX_DAYS,
  MAX_EXERCISES_PER_DAY,
  MAX_REPS,
  MAX_SETS,
  newDayId,
  type PlannedExercise,
  type Program,
  type ProgramDay,
} from './programs.ts'

export const MAX_NAME_LENGTH = 40

function cleanName(name: string, fallback: string): string {
  const trimmed = name.trim().slice(0, MAX_NAME_LENGTH)
  return trimmed === '' ? fallback : trimmed
}

function changeDay(program: Program, dayId: string, change: (day: ProgramDay) => ProgramDay) {
  return {
    ...program,
    days: program.days.map((day) => (day.id === dayId ? change(day) : day)),
  }
}

function moved<Item>(items: Item[], index: number, direction: -1 | 1): Item[] {
  const target = index + direction
  if (index < 0 || target < 0 || target >= items.length) return items
  const copy = [...items]
  ;[copy[index], copy[target]] = [copy[target], copy[index]]
  return copy
}

export function renameProgram(program: Program, name: string): Program {
  return { ...program, name: cleanName(name, program.name) }
}

export function setTrainingWeekdays(program: Program, weekdays: number[]): Program {
  const valid = [...new Set(weekdays)].filter(
    (day) => Number.isInteger(day) && day >= 0 && day <= 6,
  )
  return { ...program, trainingWeekdays: valid.sort((a, b) => a - b) }
}

export function toggleWeekday(program: Program, weekday: number): Program {
  const has = program.trainingWeekdays.includes(weekday)
  return setTrainingWeekdays(
    program,
    has
      ? program.trainingWeekdays.filter((day) => day !== weekday)
      : [...program.trainingWeekdays, weekday],
  )
}

export function addDay(program: Program): Program {
  if (program.days.length >= MAX_DAYS) return program
  const name = `Day ${program.days.length + 1}`
  return {
    ...program,
    days: [...program.days, { id: newDayId(name, program.days), name, exercises: [] }],
  }
}

/** Removes a day; a plan always keeps at least one. */
export function removeDay(program: Program, dayId: string): Program {
  if (program.days.length <= 1) return program
  return { ...program, days: program.days.filter((day) => day.id !== dayId) }
}

export function renameDay(program: Program, dayId: string, name: string): Program {
  return changeDay(program, dayId, (day) => ({ ...day, name: cleanName(name, day.name) }))
}

export function moveDay(program: Program, dayId: string, direction: -1 | 1): Program {
  const index = program.days.findIndex((day) => day.id === dayId)
  return { ...program, days: moved(program.days, index, direction) }
}

/** Adds an exercise at 3 sets of 8 to 12, a sound default the student can change. */
export function addExercise(program: Program, dayId: string, exerciseId: string): Program {
  return changeDay(program, dayId, (day) =>
    day.exercises.length >= MAX_EXERCISES_PER_DAY
      ? day
      : {
          ...day,
          exercises: [
            ...day.exercises,
            { exerciseId, sets: 3, repMin: 8, repMax: 12, startWeight: null },
          ],
        },
  )
}

export function removeExercise(program: Program, dayId: string, index: number): Program {
  return changeDay(program, dayId, (day) => ({
    ...day,
    exercises: day.exercises.filter((_, position) => position !== index),
  }))
}

export function moveExercise(
  program: Program,
  dayId: string,
  index: number,
  direction: -1 | 1,
): Program {
  return changeDay(program, dayId, (day) => ({
    ...day,
    exercises: moved(day.exercises, index, direction),
  }))
}

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, Math.round(value)))

/**
 * Changes an exercise's sets or rep range, kept in sensible bounds: 1 to 10 sets, 1 to 100
 * reps, and the low end of the range never above the high end.
 */
export function updateExercise(
  program: Program,
  dayId: string,
  index: number,
  change: Partial<Omit<PlannedExercise, 'exerciseId'>>,
): Program {
  return changeDay(program, dayId, (day) => ({
    ...day,
    exercises: day.exercises.map((exercise, position) => {
      if (position !== index) return exercise
      const next = { ...exercise, ...change }
      const sets = clamp(Number.isFinite(next.sets) ? next.sets : exercise.sets, 1, MAX_SETS)
      let repMin = clamp(Number.isFinite(next.repMin) ? next.repMin : exercise.repMin, 1, MAX_REPS)
      let repMax = clamp(Number.isFinite(next.repMax) ? next.repMax : exercise.repMax, 1, MAX_REPS)
      // Whichever end was just changed wins, and the other follows it.
      if (repMin > repMax) {
        if (change.repMin !== undefined) repMax = repMin
        else repMin = repMax
      }
      let startWeight = exercise.startWeight
      if ('startWeight' in change) {
        const typed = change.startWeight
        startWeight =
          typed === null || typed === undefined || !Number.isFinite(typed) || typed <= 0
            ? null
            : Math.min(MAX_WEIGHT, Math.round(typed * 4) / 4)
      }
      return { ...exercise, sets, repMin, repMax, startWeight }
    }),
  }))
}

/** Adds an exercise the library does not have; returns the plan and the new exercise's id. */
export function addCustomExercise(
  program: Program,
  name: string,
  muscle: Muscle,
): { program: Program; exerciseId: string } | { error: string } {
  const trimmed = name.trim().slice(0, MAX_NAME_LENGTH)
  if (trimmed === '') return { error: 'Give the exercise a name.' }
  const existing = program.customExercises.find(
    (exercise) => exercise.name.toLowerCase() === trimmed.toLowerCase(),
  )
  if (existing) return { program, exerciseId: existing.id }
  const id = customExerciseId(trimmed, program.customExercises)
  return {
    program: {
      ...program,
      customExercises: [...program.customExercises, { id, name: trimmed, muscle }],
    },
    exerciseId: id,
  }
}

/** Switches the plan between pounds and kilograms, converting its starting weights. */
export function setWeightUnit(program: Program, unit: WeightUnit): Program {
  if (program.weightUnit === unit) return program
  return {
    ...program,
    weightUnit: unit,
    days: program.days.map((day) => ({
      ...day,
      exercises: day.exercises.map((exercise) => ({
        ...exercise,
        startWeight:
          exercise.startWeight === null
            ? null
            : convertWeight(exercise.startWeight, program.weightUnit, unit),
      })),
    })),
  }
}

/** The starting weight set for this exercise anywhere in the plan, or null. */
export function planStartWeight(program: Program, exerciseId: string): number | null {
  for (const day of program.days)
    for (const exercise of day.exercises)
      if (exercise.exerciseId === exerciseId && exercise.startWeight !== null)
        return exercise.startWeight
  return null
}

/**
 * Sets an exercise's starting weight everywhere it appears in the plan, so bench in
 * Upper A and bench in Push start from the same number. Blank (null) clears it.
 */
export function setStartWeight(
  program: Program,
  exerciseId: string,
  weight: number | null,
): Program {
  const clean =
    weight === null || !Number.isFinite(weight) || weight <= 0
      ? null
      : Math.min(MAX_WEIGHT, Math.round(weight * 4) / 4)
  return {
    ...program,
    days: program.days.map((day) => ({
      ...day,
      exercises: day.exercises.map((exercise) =>
        exercise.exerciseId === exerciseId ? { ...exercise, startWeight: clean } : exercise,
      ),
    })),
  }
}

/**
 * Puts another exercise in this one's place, keeping its sets and reps. Its starting
 * weight comes from the plan if that exercise is elsewhere in it, since a different lift
 * moves a different weight.
 */
export function swapExercise(
  program: Program,
  dayId: string,
  index: number,
  exerciseId: string,
): Program {
  const startWeight = planStartWeight(program, exerciseId)
  return changeDay(program, dayId, (day) => ({
    ...day,
    exercises: day.exercises.map((exercise, position) =>
      position === index
        ? {
            exerciseId,
            sets: exercise.sets,
            repMin: exercise.repMin,
            repMax: exercise.repMax,
            startWeight,
          }
        : exercise,
    ),
  }))
}

export function toggleAvoidJoint(program: Program, joint: Joint): Program {
  const avoiding = program.avoidJoints.includes(joint)
  return {
    ...program,
    avoidJoints: avoiding
      ? program.avoidJoints.filter((each) => each !== joint)
      : [...program.avoidJoints, joint],
  }
}
