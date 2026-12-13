// What Clark, the in-app helper, is told about the student with each question: their
// profile, targets, training plan, and the exercises their gym can do, so answers fit
// this student and not a generic gym-goer. Built in the browser, where the profile and
// plan are, and sent along with the question as plain text.

import { calculateTargets } from '../profile/targets.ts'
import type { Profile } from '../profile/profileTypes.ts'
import {
  CORE_EXERCISES,
  equipmentLabel,
  findExercise,
  gymProblem,
  jointLabel,
} from '../train/exercises.ts'
import { WEEKDAYS, type Program } from '../train/programs.ts'

const GOAL_LABELS: Record<Profile['bodyGoal'], string> = {
  loseFat: 'lose fat (a cut)',
  recomp: 'lose fat and build muscle at once (recomposition)',
  buildMuscle: 'build muscle',
  gainWeight: 'gain weight',
  maintain: 'maintain weight',
}

const FOCUS_LABELS: Record<Profile['trainingFocus'], string> = {
  strength: 'strength training',
  endurance: 'endurance',
  teamSport: 'a team sport',
  generalHealth: 'general health',
}

function describeProfile(profile: Profile): string[] {
  const targets = calculateTargets(profile)
  const lines = [
    `Age ${profile.age}, ${profile.sex}, ${Math.round(profile.heightCm)} cm, ${Math.round(profile.weightKg)} kg.`,
    `Goal: ${GOAL_LABELS[profile.bodyGoal]}; training focus: ${FOCUS_LABELS[profile.trainingFocus]}.`,
    `Daily targets: ${targets.calories} calories, ${targets.proteinGrams} g protein.`,
  ]
  const ownWords = profile.goalInOwnWords.trim()
  if (ownWords) lines.push(`In their own words: "${ownWords}"`)
  if (profile.conditions.length > 0) {
    lines.push(`Health conditions they listed: ${profile.conditions.join(', ')}.`)
  }
  return lines
}

function describeProgram(program: Program): string[] {
  const weekdays = program.trainingWeekdays.map((day) => WEEKDAYS[day]).join(', ')
  const lines = [`Training plan: "${program.name}", on ${weekdays || 'no set days'}.`]
  for (const day of program.days) {
    const exercises = day.exercises.map((planned) => {
      const name = findExercise(planned.exerciseId, program.customExercises)?.name
      return `${name ?? planned.exerciseId} ${planned.sets}x${planned.repMin}-${planned.repMax}`
    })
    lines.push(`- ${day.name}: ${exercises.join('; ') || 'no exercises yet'}`)
  }
  const missing = program.missingEquipment.map(equipmentLabel)
  lines.push(
    missing.length > 0
      ? `Their gym does NOT have: ${missing.join(', ')}.`
      : 'Their gym has full equipment.',
  )
  const notAtGym = program.notAtGym.map(
    (id) => findExercise(id, program.customExercises)?.name ?? id,
  )
  if (notAtGym.length > 0) lines.push(`Not possible at their gym: ${notAtGym.join(', ')}.`)
  if (program.avoidJoints.length > 0) {
    lines.push(`Working around: ${program.avoidJoints.map(jointLabel).join(', ')}.`)
  }
  const atGym = CORE_EXERCISES.filter((exercise) => gymProblem(exercise.id, program) === null)
  const custom = program.customExercises.map((exercise) => exercise.name)
  lines.push(
    `Exercises their gym can do: ${[...atGym.map((exercise) => exercise.name), ...custom].join(', ')}.`,
  )
  lines.push(`They log weights in ${program.weightUnit}.`)
  return lines
}

/** Everything Clark knows about the student, or a note that they have not set it up. */
export function describeStudent(profile: Profile | null, program: Program | null): string {
  const lines = ['About this student:']
  lines.push(...(profile ? describeProfile(profile) : ['They have not filled in a profile yet.']))
  lines.push(
    ...(program
      ? describeProgram(program)
      : [
          'They have not picked a training plan, so their gym equipment is unknown: ask before naming a machine.',
        ]),
  )
  return lines.join('\n')
}
