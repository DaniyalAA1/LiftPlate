// Training plans: the ready-made splits the app suggests, the student's own copy of one
// (which they can change freely), and the weekly sets per muscle a plan adds up to.

import {
  COVERAGE,
  JOINTS,
  MUSCLES,
  findExercise,
  jointsStressed,
  readMuscle,
  GYM_EQUIPMENT,
  type CustomExercise,
  type Equipment,
  type Joint,
  type Muscle,
} from './exercises.ts'
import { MAX_WEIGHT, type WeightUnit } from './sessions.ts'

export type PlannedExercise = {
  exerciseId: string
  sets: number
  repMin: number
  repMax: number
  /** The weight to start from before there is a workout to go by, in the plan's unit. */
  startWeight: number | null
  /** The exercise this one replaced because the gym lacked it, to switch back later. */
  swappedFrom?: string
  /** Exercises the gym lacked whose sets this one took over, to give back later. */
  borrowed?: PlannedExercise[]
}

export type ProgramDay = { id: string; name: string; exercises: PlannedExercise[] }

export type Program = {
  /** The template it started from, or "custom" for one built from scratch. */
  templateId: string
  name: string
  days: ProgramDay[]
  /** The weekdays the student trains, 0 for Monday to 6 for Sunday. */
  trainingWeekdays: number[]
  customExercises: CustomExercise[]
  weightUnit: WeightUnit
  /** Joints the student is working around; swaps steer clear of them. */
  avoidJoints: Joint[]
  /** Equipment the student's gym does not have; swaps and new plans leave it out. */
  missingEquipment: Equipment[]
  /** 2 once the gym list has kettlebells and bands (2026-12-04); missing on older saves. */
  gymListVersion?: number
  /** Exercises the student marked as not possible at their gym, such as one machine. */
  notAtGym: string[]
  /** The version of the templates this plan was made from or last checked against. */
  templateVersion: number
}

/**
 * Raised whenever the templates change, so a plan made from an older version can offer
 * the update once. Version 2 (November 2026) rebuilt every split from the research notes.
 */
export const TEMPLATES_VERSION = 2

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const MAX_DAYS = 7
export const MAX_EXERCISES_PER_DAY = 15
export const MAX_SETS = 10
export const MAX_REPS = 100

const planned = (
  exerciseId: string,
  sets: number,
  repMin: number,
  repMax: number,
): PlannedExercise => ({ exerciseId, sets, repMin, repMax, startWeight: null })

// Every plan follows the same rules, from published research:
// - each muscle about twice a week, 10 to 20 hard sets a week (Pelland et al. 2024;
//   Schoenfeld et al. 2017), and no more than about 10 for one muscle in one session;
// - every muscle head trained directly: side and rear delts (pressing mostly works the
//   front), the triceps long head with overhead extensions (Maeo et al. 2023), the
//   hamstrings with a hip hinge and a seated curl (Maeo et al. 2021), and the rectus
//   femoris with leg extensions, which squats barely grow;
// - big lifts first for 5 to 10 reps, smaller ones after for 10 to 20.
const UPPER_A = [
  planned('bench-press', 4, 5, 8),
  planned('barbell-row', 3, 6, 10),
  planned('lat-pulldown', 3, 8, 12),
  planned('db-shoulder-press', 2, 8, 12),
  planned('cable-lateral-raise', 3, 12, 20),
  planned('overhead-triceps-extension', 3, 10, 15),
  planned('incline-db-curl', 3, 10, 15),
]
const LOWER_A = [
  planned('back-squat', 3, 5, 8),
  planned('romanian-deadlift', 3, 6, 10),
  planned('leg-extension', 2, 10, 15),
  planned('seated-leg-curl', 3, 10, 15),
  planned('standing-calf-raise', 3, 10, 15),
  planned('cable-crunch', 3, 10, 15),
]
const UPPER_B = [
  planned('incline-db-press', 4, 8, 12),
  planned('pull-up', 3, 6, 10),
  planned('chest-supported-row', 3, 8, 12),
  planned('cable-fly', 2, 12, 15),
  planned('lateral-raise', 3, 12, 20),
  planned('rear-delt-fly', 3, 12, 20),
  planned('triceps-pushdown', 3, 10, 15),
  planned('hammer-curl', 2, 10, 15),
]
const LOWER_B = [
  planned('leg-press', 3, 8, 12),
  planned('hip-thrust', 3, 8, 12),
  planned('bulgarian-split-squat', 2, 8, 12),
  planned('seated-leg-curl', 3, 10, 15),
  planned('leg-extension', 2, 12, 15),
  planned('seated-calf-raise', 3, 12, 20),
  planned('hanging-leg-raise', 3, 10, 15),
]
const PUSH = [
  planned('bench-press', 3, 5, 8),
  planned('incline-db-press', 3, 8, 12),
  planned('cable-fly', 2, 12, 15),
  planned('lateral-raise', 4, 12, 20),
  planned('overhead-triceps-extension', 3, 10, 15),
  planned('triceps-pushdown', 2, 10, 15),
]
const PULL = [
  planned('pull-up', 3, 6, 10),
  planned('chest-supported-row', 3, 8, 12),
  planned('seated-cable-row', 2, 10, 12),
  planned('rear-delt-fly', 3, 12, 20),
  planned('incline-db-curl', 3, 10, 15),
  planned('hammer-curl', 2, 10, 15),
]
const LEGS = [
  planned('back-squat', 3, 5, 8),
  planned('romanian-deadlift', 3, 6, 10),
  planned('leg-extension', 3, 10, 15),
  planned('seated-leg-curl', 3, 10, 15),
  planned('hip-thrust', 2, 8, 12),
  planned('standing-calf-raise', 4, 10, 15),
  planned('cable-crunch', 3, 10, 15),
]

export type ProgramTemplate = {
  id: string
  name: string
  /** Days a week it is built for; the app suggests it for these. */
  bestFor: number[]
  summary: string
  /** Why it works, in a sentence, for the suggestion. */
  why: string
  days: { name: string; exercises: PlannedExercise[] }[]
}

export const TEMPLATES: ProgramTemplate[] = [
  {
    id: 'full-body-2',
    name: 'Full Body ×2',
    bestFor: [1, 2],
    summary: 'Two longer full-body days (A, B), each hitting every muscle.',
    why: 'With 2 days, each session trains every muscle with a few more sets, so each still gets about 8 or more hard sets a week: enough to grow, and plenty to keep muscle on a cut.',
    days: [
      {
        name: 'Full Body A',
        exercises: [
          planned('back-squat', 3, 5, 8),
          planned('bench-press', 4, 5, 8),
          planned('barbell-row', 3, 6, 10),
          planned('seated-leg-curl', 4, 10, 15),
          planned('lateral-raise', 3, 12, 20),
          planned('overhead-triceps-extension', 2, 10, 15),
          planned('incline-db-curl', 2, 10, 15),
          planned('standing-calf-raise', 2, 10, 15),
        ],
      },
      {
        name: 'Full Body B',
        exercises: [
          planned('romanian-deadlift', 3, 6, 10),
          planned('incline-db-press', 4, 8, 12),
          planned('lat-pulldown', 3, 8, 12),
          planned('leg-press', 3, 8, 12),
          planned('leg-extension', 2, 10, 15),
          planned('rear-delt-fly', 2, 12, 20),
          planned('lateral-raise', 2, 12, 20),
          planned('triceps-pushdown', 2, 10, 15),
          planned('hammer-curl', 2, 10, 15),
          planned('cable-crunch', 2, 10, 15),
        ],
      },
    ],
  },
  {
    id: 'full-body',
    name: 'Full Body',
    bestFor: [3],
    summary: 'Three full-body days (A, B, C) in rotation.',
    why: 'With 3 days, training everything each time works each muscle about 3 times a week with only a few sets each session, so every workout stays fresh and short.',
    days: [
      {
        name: 'Full Body A',
        exercises: [
          planned('back-squat', 4, 5, 8),
          planned('bench-press', 4, 5, 8),
          planned('barbell-row', 3, 6, 10),
          planned('seated-leg-curl', 3, 10, 15),
          planned('lateral-raise', 3, 12, 20),
          planned('overhead-triceps-extension', 2, 10, 15),
          planned('standing-calf-raise', 2, 10, 15),
        ],
      },
      {
        name: 'Full Body B',
        exercises: [
          planned('romanian-deadlift', 3, 6, 10),
          planned('incline-db-press', 3, 8, 12),
          planned('lat-pulldown', 3, 8, 12),
          planned('leg-extension', 3, 10, 15),
          planned('rear-delt-fly', 2, 12, 20),
          planned('incline-db-curl', 2, 10, 15),
          planned('cable-crunch', 2, 10, 15),
        ],
      },
      {
        name: 'Full Body C',
        exercises: [
          planned('bulgarian-split-squat', 3, 8, 12),
          planned('machine-chest-press', 3, 8, 12),
          planned('pull-up', 3, 6, 10),
          planned('lying-leg-curl', 3, 10, 15),
          planned('cable-lateral-raise', 2, 12, 20),
          planned('triceps-pushdown', 2, 10, 15),
          planned('hammer-curl', 2, 10, 15),
          planned('seated-calf-raise', 2, 12, 20),
          planned('hanging-leg-raise', 2, 10, 15),
        ],
      },
    ],
  },
  {
    id: 'upper-lower',
    name: 'Upper / Lower',
    bestFor: [4],
    summary: 'Upper A, Lower A, Upper B, Lower B.',
    why: 'With 4 days, each muscle is trained twice a week in shorter sessions than full body. A days lead with heavy barbell lifts (bench, row, squat, Romanian deadlift); B days use different angles (incline, pull-ups, leg press, hip thrusts) so every part of each muscle gets work.',
    days: [
      { name: 'Upper A', exercises: UPPER_A },
      { name: 'Lower A', exercises: LOWER_A },
      { name: 'Upper B', exercises: UPPER_B },
      { name: 'Lower B', exercises: LOWER_B },
    ],
  },
  {
    id: 'ul-ppl',
    name: 'Upper / Lower + Push / Pull / Legs',
    bestFor: [5],
    summary: 'Upper, Lower, then Push, Pull, Legs.',
    why: 'With 5 days, this keeps every muscle at twice a week, which a plain push/pull/legs cannot do in 5 days.',
    days: [
      { name: 'Upper', exercises: UPPER_A },
      { name: 'Lower', exercises: LOWER_A },
      { name: 'Push', exercises: PUSH },
      { name: 'Pull', exercises: PULL },
      { name: 'Legs', exercises: LOWER_B },
    ],
  },
  {
    id: 'ppl',
    name: 'Push / Pull / Legs',
    bestFor: [6, 7],
    summary: 'Push, Pull, Legs, run twice a week on 6 days (or once on 3).',
    why: 'With 6 days, running it twice trains each muscle twice a week with plenty of sets; on 3 days it is once a week, so Full Body suits 3 days better.',
    days: [
      { name: 'Push', exercises: PUSH },
      { name: 'Pull', exercises: PULL },
      { name: 'Legs', exercises: LEGS },
    ],
  },
  {
    id: 'arnold',
    name: 'Arnold Split',
    bestFor: [],
    summary: 'Chest & Back, Shoulders & Arms, Legs, best twice a week on 6 days.',
    why: 'Pairs opposite muscles for big pumps; it needs 6 days to hit each muscle twice.',
    days: [
      {
        name: 'Chest & Back',
        exercises: [
          planned('bench-press', 3, 5, 8),
          planned('pull-up', 3, 6, 10),
          planned('incline-db-press', 3, 8, 12),
          planned('chest-supported-row', 3, 8, 12),
          planned('cable-fly', 2, 12, 15),
          planned('lat-pulldown', 2, 10, 12),
        ],
      },
      {
        name: 'Shoulders & Arms',
        exercises: [
          planned('db-shoulder-press', 3, 8, 12),
          planned('lateral-raise', 3, 12, 20),
          planned('rear-delt-fly', 2, 12, 20),
          planned('incline-db-curl', 3, 10, 15),
          planned('overhead-triceps-extension', 3, 10, 15),
          planned('hammer-curl', 2, 10, 15),
          planned('triceps-pushdown', 2, 10, 15),
        ],
      },
      { name: 'Legs', exercises: LEGS },
    ],
  },
  {
    id: 'body-part',
    name: 'Body Part Split',
    bestFor: [],
    summary: 'Chest, Back, Shoulders, Arms, Legs: one big day per muscle on 5 days.',
    why: 'Each muscle gets one long session a week. With the same weekly sets it builds about as much as twice a week, but the second half of each session counts for less, so the splits above are a little better.',
    days: [
      {
        name: 'Chest',
        exercises: [
          planned('bench-press', 3, 5, 8),
          planned('incline-db-press', 3, 8, 12),
          planned('cable-fly', 3, 12, 15),
          planned('cable-crunch', 3, 10, 15),
        ],
      },
      {
        name: 'Back',
        exercises: [
          planned('pull-up', 3, 6, 10),
          planned('barbell-row', 3, 6, 10),
          planned('lat-pulldown', 2, 8, 12),
          planned('seated-cable-row', 2, 10, 12),
          planned('hanging-leg-raise', 3, 10, 15),
        ],
      },
      {
        name: 'Shoulders',
        exercises: [
          planned('overhead-press', 2, 5, 8),
          planned('lateral-raise', 3, 12, 20),
          planned('cable-lateral-raise', 2, 12, 20),
          planned('rear-delt-fly', 3, 12, 20),
        ],
      },
      {
        name: 'Arms',
        exercises: [
          planned('incline-db-curl', 3, 10, 15),
          planned('overhead-triceps-extension', 3, 10, 15),
          planned('barbell-curl', 3, 8, 12),
          planned('skull-crusher', 3, 8, 12),
          planned('hammer-curl', 2, 10, 15),
          planned('triceps-pushdown', 2, 10, 15),
        ],
      },
      {
        name: 'Legs',
        exercises: [
          planned('back-squat', 3, 5, 8),
          planned('romanian-deadlift', 3, 6, 10),
          planned('leg-press', 3, 8, 12),
          planned('leg-extension', 3, 10, 15),
          planned('seated-leg-curl', 3, 10, 15),
          planned('standing-calf-raise', 4, 10, 15),
        ],
      },
    ],
  },
]

/** The usual training weekdays for a number of days, spread out to leave rest between. */
export const DEFAULT_WEEKDAYS: Record<number, number[]> = {
  1: [0],
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 4, 5],
  6: [0, 1, 2, 3, 4, 5],
  7: [0, 1, 2, 3, 4, 5, 6],
}

export function findTemplate(id: string): ProgramTemplate | null {
  return TEMPLATES.find((template) => template.id === id) ?? null
}

/** The split the app suggests for this many training days a week. */
export function recommendTemplate(daysPerWeek: number): ProgramTemplate {
  const days = Math.min(MAX_DAYS, Math.max(1, Math.round(daysPerWeek)))
  return TEMPLATES.find((template) => template.bestFor.includes(days)) ?? TEMPLATES[0]
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

/** A day id not used yet in this plan. */
export function newDayId(name: string, days: { id: string }[]): string {
  const base = slug(name) || 'day'
  let id = base
  let count = 2
  while (days.some((day) => day.id === id)) {
    id = `${base}-${count}`
    count += 1
  }
  return id
}

/** The student's own copy of a template, trained on the weekdays given. */
export function programFromTemplate(
  template: ProgramTemplate,
  trainingWeekdays: number[],
  weightUnit: WeightUnit = 'lb',
): Program {
  const days: ProgramDay[] = []
  for (const day of template.days) {
    days.push({
      id: newDayId(day.name, days),
      name: day.name,
      exercises: day.exercises.map((exercise) => ({ ...exercise })),
    })
  }
  return {
    templateId: template.id,
    name: template.name,
    days,
    trainingWeekdays: [...trainingWeekdays].sort((a, b) => a - b),
    customExercises: [],
    weightUnit,
    avoidJoints: [],
    missingEquipment: [],
    gymListVersion: GYM_LIST_VERSION,
    notAtGym: [],
    templateVersion: TEMPLATES_VERSION,
  }
}

/** A plan to build from scratch: one empty day. */
export function blankProgram(trainingWeekdays: number[], weightUnit: WeightUnit = 'lb'): Program {
  return {
    templateId: 'custom',
    name: 'My plan',
    days: [{ id: 'day-1', name: 'Day 1', exercises: [] }],
    trainingWeekdays: [...trainingWeekdays].sort((a, b) => a - b),
    customExercises: [],
    weightUnit,
    avoidJoints: [],
    missingEquipment: [],
    gymListVersion: GYM_LIST_VERSION,
    notAtGym: [],
    templateVersion: TEMPLATES_VERSION,
  }
}

export type MuscleVolume = { muscle: Muscle; sets: number }

/**
 * Hard sets a week for each muscle: a set counts fully for the muscles an exercise mainly
 * trains, and half for the ones that help. The plan's days run in a rotation over the
 * training weekdays, so a week holds (weekdays ÷ days) of each day on average.
 */
export function weeklySets(program: Program): MuscleVolume[] {
  const totals = new Map<Muscle, number>(MUSCLES.map((muscle) => [muscle.value, 0]))
  if (program.days.length === 0) return MUSCLES.map((muscle) => ({ muscle: muscle.value, sets: 0 }))
  const timesPerWeek = program.trainingWeekdays.length / program.days.length
  for (const day of program.days) {
    for (const plannedExercise of day.exercises) {
      const exercise = findExercise(plannedExercise.exerciseId, program.customExercises)
      if (!exercise) continue
      const sets = plannedExercise.sets * timesPerWeek
      for (const muscle of exercise.primary) totals.set(muscle, (totals.get(muscle) ?? 0) + sets)
      for (const muscle of exercise.secondary)
        totals.set(muscle, (totals.get(muscle) ?? 0) + sets / 2)
    }
  }
  return MUSCLES.map((muscle) => ({
    muscle: muscle.value,
    sets: Math.round((totals.get(muscle.value) ?? 0) * 10) / 10,
  }))
}

/**
 * Roughly 10 to 20 hard sets a muscle a week grows muscle for most people (Schoenfeld and
 * colleagues' 2017 meta-analysis and later reviews); fewer still keeps it on a cut.
 */
export const VOLUME_GUIDE = { low: 10, high: 20 }

export type VolumeLevel = 'low' | 'good' | 'high'

export function volumeLevel(sets: number): VolumeLevel {
  if (sets < VOLUME_GUIDE.low) return 'low'
  return sets > VOLUME_GUIDE.high ? 'high' : 'good'
}

function isPlannedExercise(value: unknown): value is Omit<PlannedExercise, 'startWeight'> {
  const exercise = value as PlannedExercise
  return (
    typeof exercise?.exerciseId === 'string' &&
    Number.isInteger(exercise.sets) &&
    exercise.sets >= 1 &&
    exercise.sets <= MAX_SETS &&
    Number.isInteger(exercise.repMin) &&
    Number.isInteger(exercise.repMax) &&
    exercise.repMin >= 1 &&
    exercise.repMin <= exercise.repMax &&
    exercise.repMax <= MAX_REPS
  )
}

/** The student's own exercises from storage, keeping the ones that make sense. */
export function readCustomExercises(stored: unknown): CustomExercise[] {
  if (!Array.isArray(stored)) return []
  return stored.flatMap((exercise) => {
    const muscle = readMuscle(exercise?.muscle)
    const usable =
      typeof exercise?.id === 'string' &&
      typeof exercise.name === 'string' &&
      exercise.name.trim() !== '' &&
      muscle !== null
    return usable ? [{ id: exercise.id, name: exercise.name, muscle }] : []
  })
}

/** Days (or saved workouts) from storage, keeping the exercises the app knows. */
export function readDays(
  stored: unknown,
  customExercises: CustomExercise[],
  maxDays: number,
): ProgramDay[] {
  if (!Array.isArray(stored)) return []
  return stored
    .filter((day): day is ProgramDay => typeof day?.id === 'string' && typeof day.name === 'string')
    .slice(0, maxDays)
    .map((day) => ({
      id: day.id,
      name: day.name,
      exercises: (Array.isArray(day.exercises) ? day.exercises : [])
        .filter(isPlannedExercise)
        .filter((exercise) => findExercise(exercise.exerciseId, customExercises) !== null)
        .map((exercise) => readPlannedExercise(exercise, customExercises))
        .slice(0, MAX_EXERCISES_PER_DAY),
    }))
}

/** A stored plan, keeping the parts that make sense; null if nothing usable is left. */
export function readProgram(stored: unknown): Program | null {
  const program = stored as Partial<Program> | null
  if (!program || typeof program !== 'object' || !Array.isArray(program.days)) return null
  const customExercises = readCustomExercises(program.customExercises)
  const days = readDays(program.days, customExercises, MAX_DAYS)
  const weekdays = Array.isArray(program.trainingWeekdays)
    ? [...new Set(program.trainingWeekdays)]
        .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
        .sort((a, b) => a - b)
    : []
  if (days.length === 0) return null
  return {
    templateId: typeof program.templateId === 'string' ? program.templateId : 'custom',
    name: typeof program.name === 'string' && program.name.trim() ? program.name : 'My plan',
    days,
    trainingWeekdays: weekdays,
    customExercises,
    weightUnit: program.weightUnit === 'kg' ? 'kg' : 'lb',
    templateVersion:
      typeof program.templateVersion === 'number' && Number.isInteger(program.templateVersion)
        ? program.templateVersion
        : 1,
    avoidJoints: Array.isArray(program.avoidJoints)
      ? JOINTS.map((joint) => joint.value).filter((joint) => program.avoidJoints!.includes(joint))
      : [],
    missingEquipment:
      program.gymListVersion === GYM_LIST_VERSION
        ? readMissingEquipment(program.missingEquipment)
        : fromBeforeKettlebells(readMissingEquipment(program.missingEquipment)),
    gymListVersion: GYM_LIST_VERSION,
    notAtGym: Array.isArray(program.notAtGym)
      ? [...new Set(program.notAtGym)].filter(
          (id): id is string =>
            typeof id === 'string' && findExercise(id, customExercises) !== null,
        )
      : [],
  }
}

export const GYM_LIST_VERSION = 2

function readMissingEquipment(stored: unknown): Equipment[] {
  if (!Array.isArray(stored)) return []
  return GYM_EQUIPMENT.map((option) => option.value).filter((equipment) =>
    stored.includes(equipment),
  )
}

/**
 * Kettlebells and bands joined the gym list on 2026-12-04. A gym saved before then as
 * exactly "Dumbbells + pull-up bar" or "Dumbbells only" had neither, so it still lacks
 * them; any other gym is assumed to have them until the student says otherwise.
 */
function fromBeforeKettlebells(missing: Equipment[]): Equipment[] {
  const presets: Equipment[][] = [
    ['barbell', 'cable', 'machine'],
    ['barbell', 'cable', 'machine', 'bar'],
  ]
  const wasPreset = presets.some(
    (preset) =>
      preset.length === missing.length && preset.every((equipment) => missing.includes(equipment)),
  )
  if (!wasPreset) return missing
  return GYM_EQUIPMENT.map((option) => option.value).filter(
    (equipment) =>
      missing.includes(equipment) || equipment === 'kettlebell' || equipment === 'band',
  )
}

function readPlannedExercise(
  exercise: Omit<PlannedExercise, 'startWeight'>,
  customExercises: CustomExercise[],
): PlannedExercise {
  const stored = exercise as Partial<PlannedExercise>
  const read: PlannedExercise = {
    exerciseId: exercise.exerciseId,
    sets: exercise.sets,
    repMin: exercise.repMin,
    repMax: exercise.repMax,
    startWeight: readStartWeight(stored.startWeight),
  }
  if (typeof stored.swappedFrom === 'string' && findExercise(stored.swappedFrom, customExercises))
    read.swappedFrom = stored.swappedFrom
  const borrowed = Array.isArray(stored.borrowed)
    ? stored.borrowed
        .filter(isPlannedExercise)
        .filter((each) => findExercise(each.exerciseId, customExercises) !== null)
        .map((each) => readPlannedExercise(each, customExercises))
    : []
  if (borrowed.length > 0) read.borrowed = borrowed
  return read
}

function readStartWeight(value: unknown): number | null {
  return typeof value === 'number' && value > 0 && value <= MAX_WEIGHT ? value : null
}

/** Monday is 0, as the plan's weekdays are. */
export function weekdayOf(date: string): number {
  return (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7
}

/**
 * Which plan day falls on each training weekday this week. The days run in order over the
 * training weekdays; when they do not divide evenly the rotation carries into next week,
 * so the strip says so instead of guessing.
 */
export function weekLayout(program: Program): (string | null)[] {
  const fits =
    program.days.length > 0 &&
    program.trainingWeekdays.length > 0 &&
    program.trainingWeekdays.length % program.days.length === 0
  return WEEKDAYS.map((_, weekday) => {
    const position = program.trainingWeekdays.indexOf(weekday)
    if (position === -1) return null
    return fits ? program.days[position % program.days.length].name : 'Train'
  })
}

/** The muscles a day mainly trains, in the order its exercises first train them. */
export function dayMuscles(program: Program, day: ProgramDay): Muscle[] {
  const muscles: Muscle[] = []
  for (const planned of day.exercises) {
    const exercise = findExercise(planned.exerciseId, program.customExercises)
    for (const muscle of exercise?.primary ?? []) {
      if (!muscles.includes(muscle)) muscles.push(muscle)
    }
  }
  return muscles
}

/** The plan's exercises that load a joint the student is working around. */
export function flaggedExercises(program: Program) {
  return program.days.flatMap((day) =>
    day.exercises.flatMap((planned, index) => {
      const joints = jointsStressed(planned.exerciseId).filter((joint) =>
        program.avoidJoints.includes(joint),
      )
      return joints.length === 0 ? [] : [{ day, index, planned, joints }]
    }),
  )
}

export type CoverageCheck = { id: string; label: string; tip: string; covered: boolean }

/**
 * Which parts of each muscle the plan trains directly. An exercise the student made
 * counts for the muscle they gave it, so their own plans get credit too.
 */
export function coverage(program: Program): CoverageCheck[] {
  const used = new Set(program.days.flatMap((day) => day.exercises.map((each) => each.exerciseId)))
  const ownMuscles = new Set(
    program.customExercises.filter((each) => used.has(each.id)).map((each) => each.muscle),
  )
  const ownCovers: Record<string, Muscle> = {
    chest: 'chest',
    lats: 'lats',
    'upper-back': 'upper-back',
    biceps: 'biceps',
    quads: 'quads',
    glutes: 'glutes',
    calves: 'calves',
    abs: 'abs',
    'hamstrings-knee': 'hamstrings',
  }
  return COVERAGE.map((slot) => ({
    id: slot.id,
    label: slot.label,
    tip: slot.tip,
    covered:
      slot.exerciseIds.some((id) => used.has(id)) ||
      (ownCovers[slot.id] !== undefined && ownMuscles.has(ownCovers[slot.id])),
  }))
}

const sameExercises = (a: PlannedExercise[], b: PlannedExercise[]) =>
  a.length === b.length &&
  a.every(
    (exercise, index) =>
      exercise.exerciseId === b[index].exerciseId &&
      exercise.sets === b[index].sets &&
      exercise.repMin === b[index].repMin &&
      exercise.repMax === b[index].repMax,
  )

/** The template this plan came from, when the app's version of it differs from the plan. */
export function newerTemplate(program: Program): ProgramTemplate | null {
  const template = findTemplate(program.templateId)
  if (!template || program.templateVersion >= TEMPLATES_VERSION) return null
  const same =
    template.days.length === program.days.length &&
    template.days.every(
      (day, index) =>
        day.name === program.days[index].name &&
        sameExercises(day.exercises, program.days[index].exercises),
    )
  return same ? null : template
}

/**
 * The plan rebuilt from the latest template, keeping the student's weekdays, unit, joints
 * to work around, and starting weights for exercises that are still in it.
 */
export function refreshFromTemplate(program: Program, template: ProgramTemplate): Program {
  const fresh = programFromTemplate(template, program.trainingWeekdays, program.weightUnit)
  const startWeights = new Map<string, number>()
  for (const day of program.days)
    for (const exercise of day.exercises)
      if (exercise.startWeight !== null) startWeights.set(exercise.exerciseId, exercise.startWeight)
  return {
    ...fresh,
    avoidJoints: program.avoidJoints,
    missingEquipment: program.missingEquipment,
    notAtGym: program.notAtGym,
    customExercises: program.customExercises,
    days: fresh.days.map((day) => ({
      ...day,
      exercises: day.exercises.map((exercise) => ({
        ...exercise,
        startWeight: startWeights.get(exercise.exerciseId) ?? null,
      })),
    })),
  }
}

/** Exercises in the plan that the latest template does not have, by name. */
export function droppedByRefresh(program: Program, template: ProgramTemplate): string[] {
  const kept = new Set(template.days.flatMap((day) => day.exercises.map((each) => each.exerciseId)))
  const names = new Set<string>()
  for (const day of program.days)
    for (const exercise of day.exercises)
      if (!kept.has(exercise.exerciseId))
        names.add(findExercise(exercise.exerciseId, program.customExercises)?.name ?? 'Exercise')
  return [...names]
}
