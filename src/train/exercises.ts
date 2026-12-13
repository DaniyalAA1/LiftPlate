// The exercises a plan can use, with the muscles each one trains: the plans' own, each
// with a drawn figure, and a full library of about 300. A student can also add their
// own; it then needs a name and the muscle it trains most.

import { LIBRARY_COVERAGE } from './library/coverage.ts'
import { LIBRARY, libraryEntry } from './library/index.ts'

export type Muscle =
  | 'chest'
  | 'lats'
  | 'upper-back'
  | 'traps'
  | 'lower-back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'obliques'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'adductors'
  | 'abductors'
  | 'calves'
  | 'neck'

/**
 * Every muscle, head to toe. Small muscles get plenty of work from bigger lifts, so the
 * weekly sets list only shows them once a plan trains them.
 */
export const MUSCLES: { value: Muscle; label: string; small?: boolean }[] = [
  { value: 'chest', label: 'Chest' },
  { value: 'lats', label: 'Lats' },
  { value: 'upper-back', label: 'Upper back' },
  { value: 'traps', label: 'Traps', small: true },
  { value: 'lower-back', label: 'Lower back', small: true },
  { value: 'shoulders', label: 'Shoulders' },
  { value: 'biceps', label: 'Biceps' },
  { value: 'triceps', label: 'Triceps' },
  { value: 'forearms', label: 'Forearms', small: true },
  { value: 'abs', label: 'Abs' },
  { value: 'obliques', label: 'Obliques', small: true },
  { value: 'quads', label: 'Quads' },
  { value: 'hamstrings', label: 'Hamstrings' },
  { value: 'glutes', label: 'Glutes' },
  { value: 'adductors', label: 'Adductors (inner thigh)', small: true },
  { value: 'abductors', label: 'Abductors (outer hip)', small: true },
  { value: 'calves', label: 'Calves' },
  { value: 'neck', label: 'Neck', small: true },
]

export function muscleLabel(muscle: Muscle): string {
  return MUSCLES.find((option) => option.value === muscle)?.label ?? muscle
}

/**
 * A saved muscle, or null if the app does not know it. Before 2026-12-04 the back was one
 * muscle; exercises saved with it now train the lats, which most exercises students add
 * for the back (pulldowns, pull-overs) work.
 */
export function readMuscle(stored: unknown): Muscle | null {
  if (stored === 'back') return 'lats'
  return MUSCLES.find((option) => option.value === stored)?.value ?? null
}

/** What an exercise needs from the gym. */
export type Equipment =
  'barbell' | 'dumbbell' | 'kettlebell' | 'machine' | 'cable' | 'band' | 'bar' | 'bodyweight'

/** What a gym can have. Bodyweight exercises need nothing, so they are always possible. */
export const GYM_EQUIPMENT: { value: Exclude<Equipment, 'bodyweight'>; label: string }[] = [
  { value: 'barbell', label: 'Barbell and rack' },
  { value: 'dumbbell', label: 'Dumbbells and a bench' },
  { value: 'kettlebell', label: 'Kettlebells' },
  { value: 'cable', label: 'Cable machine' },
  { value: 'machine', label: 'Weight machines' },
  { value: 'band', label: 'Resistance bands' },
  { value: 'bar', label: 'Pull-up bar' },
]

export function equipmentLabel(equipment: Equipment): string {
  if (equipment === 'bodyweight') return 'No equipment'
  return GYM_EQUIPMENT.find((option) => option.value === equipment)?.label ?? equipment
}

/**
 * A more exact kind of equipment, for finding an exercise. For the gym, a Smith machine
 * counts as a weight machine, and an EZ bar, trap bar, or landmine as a barbell.
 */
export type Gear = 'smith' | 'ez-bar' | 'trap-bar' | 'landmine'

export type Exercise = {
  id: string
  name: string
  /** Each set counts fully toward these muscles. */
  primary: Muscle[]
  /** Each set counts half toward these, as the muscle helps but is not the main mover. */
  secondary: Muscle[]
  equipment: Equipment
  gear?: Gear
}

/** The equipment choices for finding an exercise, from barbells to bodyweight. */
export const EQUIPMENT_FILTERS: { value: Equipment | Gear; label: string }[] = [
  { value: 'barbell', label: 'Barbell' },
  { value: 'dumbbell', label: 'Dumbbell' },
  { value: 'kettlebell', label: 'Kettlebell' },
  { value: 'cable', label: 'Cable' },
  { value: 'machine', label: 'Machine' },
  { value: 'smith', label: 'Smith machine' },
  { value: 'ez-bar', label: 'EZ bar' },
  { value: 'trap-bar', label: 'Trap bar' },
  { value: 'landmine', label: 'Landmine' },
  { value: 'band', label: 'Band' },
  { value: 'bar', label: 'Pull-up or dip bar' },
  { value: 'bodyweight', label: 'Bodyweight' },
]

/** What an exercise is done with, as a student would say it, such as "Smith machine". */
export function gearLabel(exercise: Exercise): string {
  const value = exercise.gear ?? exercise.equipment
  return EQUIPMENT_FILTERS.find((option) => option.value === value)?.label ?? value
}

const CUSTOM_PREFIX = 'custom-'

/** The exercises the training plans are built from, each with its own drawn figure. */
export const CORE_EXERCISES: Exercise[] = [
  // Chest
  {
    id: 'bench-press',
    name: 'Bench press',
    primary: ['chest'],
    secondary: ['triceps', 'shoulders'],
    equipment: 'barbell',
  },
  {
    id: 'incline-db-press',
    name: 'Incline dumbbell press',
    primary: ['chest'],
    secondary: ['shoulders', 'triceps'],
    equipment: 'dumbbell',
  },
  {
    id: 'db-bench-press',
    name: 'Dumbbell bench press',
    primary: ['chest'],
    secondary: ['triceps', 'shoulders'],
    equipment: 'dumbbell',
  },
  {
    id: 'machine-chest-press',
    name: 'Machine chest press',
    primary: ['chest'],
    secondary: ['triceps'],
    equipment: 'machine',
  },
  { id: 'cable-fly', name: 'Cable fly', primary: ['chest'], secondary: [], equipment: 'cable' },
  { id: 'db-fly', name: 'Dumbbell fly', primary: ['chest'], secondary: [], equipment: 'dumbbell' },
  {
    id: 'push-up',
    name: 'Push-up',
    primary: ['chest'],
    secondary: ['triceps', 'shoulders'],
    equipment: 'bodyweight',
  },
  {
    id: 'dip',
    name: 'Dip',
    primary: ['chest', 'triceps'],
    secondary: ['shoulders'],
    equipment: 'bar',
  },
  // Back
  {
    id: 'pull-up',
    name: 'Pull-up',
    primary: ['lats', 'upper-back'],
    secondary: ['biceps'],
    equipment: 'bar',
  },
  {
    id: 'db-pullover',
    name: 'Dumbbell pullover',
    primary: ['lats'],
    secondary: ['chest'],
    equipment: 'dumbbell',
  },
  {
    id: 'lat-pulldown',
    name: 'Lat pulldown',
    primary: ['lats', 'upper-back'],
    secondary: ['biceps'],
    equipment: 'cable',
  },
  {
    id: 'barbell-row',
    name: 'Barbell row',
    primary: ['upper-back', 'lats'],
    secondary: ['biceps'],
    equipment: 'barbell',
  },
  {
    id: 'db-row',
    name: 'One-arm dumbbell row',
    primary: ['upper-back', 'lats'],
    secondary: ['biceps'],
    equipment: 'dumbbell',
  },
  {
    id: 'seated-cable-row',
    name: 'Seated cable row',
    primary: ['upper-back', 'lats'],
    secondary: ['biceps'],
    equipment: 'cable',
  },
  {
    id: 'chest-supported-row',
    name: 'Chest-supported row',
    primary: ['upper-back', 'lats'],
    secondary: ['biceps'],
    equipment: 'machine',
  },
  {
    id: 'inverted-row',
    name: 'Inverted row',
    primary: ['upper-back', 'lats'],
    secondary: ['biceps'],
    equipment: 'bar',
  },
  {
    id: 'face-pull',
    name: 'Face pull',
    primary: ['shoulders'],
    secondary: ['upper-back', 'traps'],
    equipment: 'cable',
  },
  // Shoulders
  {
    id: 'overhead-press',
    name: 'Overhead press',
    primary: ['shoulders'],
    secondary: ['triceps'],
    equipment: 'barbell',
  },
  {
    id: 'db-shoulder-press',
    name: 'Dumbbell shoulder press',
    primary: ['shoulders'],
    secondary: ['triceps'],
    equipment: 'dumbbell',
  },
  {
    id: 'lateral-raise',
    name: 'Lateral raise',
    primary: ['shoulders'],
    secondary: [],
    equipment: 'dumbbell',
  },
  {
    id: 'cable-lateral-raise',
    name: 'Cable lateral raise',
    primary: ['shoulders'],
    secondary: [],
    equipment: 'cable',
  },
  {
    id: 'rear-delt-fly',
    name: 'Machine rear delt fly',
    primary: ['shoulders'],
    secondary: ['upper-back'],
    equipment: 'machine',
  },
  {
    id: 'db-rear-delt-fly',
    name: 'Dumbbell rear delt fly',
    primary: ['shoulders'],
    secondary: ['upper-back'],
    equipment: 'dumbbell',
  },
  // Arms
  {
    id: 'barbell-curl',
    name: 'Barbell curl',
    primary: ['biceps'],
    secondary: [],
    equipment: 'barbell',
  },
  {
    id: 'db-curl',
    name: 'Dumbbell curl',
    primary: ['biceps'],
    secondary: [],
    equipment: 'dumbbell',
  },
  {
    id: 'hammer-curl',
    name: 'Hammer curl',
    primary: ['biceps'],
    secondary: ['forearms'],
    equipment: 'dumbbell',
  },
  {
    id: 'incline-db-curl',
    name: 'Incline dumbbell curl',
    primary: ['biceps'],
    secondary: [],
    equipment: 'dumbbell',
  },
  {
    id: 'triceps-pushdown',
    name: 'Triceps pushdown',
    primary: ['triceps'],
    secondary: [],
    equipment: 'cable',
  },
  {
    id: 'overhead-triceps-extension',
    name: 'Cable overhead triceps extension',
    primary: ['triceps'],
    secondary: [],
    equipment: 'cable',
  },
  {
    id: 'db-overhead-triceps-extension',
    name: 'Dumbbell overhead triceps extension',
    primary: ['triceps'],
    secondary: [],
    equipment: 'dumbbell',
  },
  {
    id: 'skull-crusher',
    name: 'Skull crusher',
    primary: ['triceps'],
    secondary: [],
    equipment: 'barbell',
  },
  // Legs
  {
    id: 'back-squat',
    name: 'Back squat',
    primary: ['quads', 'glutes'],
    secondary: ['hamstrings'],
    equipment: 'barbell',
  },
  {
    id: 'front-squat',
    name: 'Front squat',
    primary: ['quads'],
    secondary: ['glutes'],
    equipment: 'barbell',
  },
  {
    id: 'leg-press',
    name: 'Leg press',
    primary: ['quads', 'glutes'],
    secondary: [],
    equipment: 'machine',
  },
  {
    id: 'hack-squat',
    name: 'Hack squat',
    primary: ['quads'],
    secondary: ['glutes'],
    equipment: 'machine',
  },
  {
    id: 'bulgarian-split-squat',
    name: 'Bulgarian split squat',
    primary: ['quads', 'glutes'],
    secondary: [],
    equipment: 'dumbbell',
  },
  {
    id: 'walking-lunge',
    name: 'Walking lunge',
    primary: ['quads', 'glutes'],
    secondary: ['hamstrings'],
    equipment: 'dumbbell',
  },
  {
    id: 'goblet-squat',
    name: 'Goblet squat',
    primary: ['quads'],
    secondary: ['glutes'],
    equipment: 'dumbbell',
  },
  {
    id: 'leg-extension',
    name: 'Leg extension',
    primary: ['quads'],
    secondary: [],
    equipment: 'machine',
  },
  {
    id: 'reverse-nordic',
    name: 'Reverse Nordic',
    primary: ['quads'],
    secondary: [],
    equipment: 'bodyweight',
  },
  {
    id: 'deadlift',
    name: 'Deadlift',
    primary: ['hamstrings', 'glutes', 'lower-back'],
    secondary: ['quads', 'traps', 'forearms'],
    equipment: 'barbell',
  },
  {
    id: 'romanian-deadlift',
    name: 'Romanian deadlift',
    primary: ['hamstrings', 'glutes'],
    secondary: ['lower-back'],
    equipment: 'barbell',
  },
  {
    id: 'db-romanian-deadlift',
    name: 'Dumbbell Romanian deadlift',
    primary: ['hamstrings', 'glutes'],
    secondary: ['lower-back'],
    equipment: 'dumbbell',
  },
  {
    id: 'seated-leg-curl',
    name: 'Seated leg curl',
    primary: ['hamstrings'],
    secondary: [],
    equipment: 'machine',
  },
  {
    id: 'lying-leg-curl',
    name: 'Lying leg curl',
    primary: ['hamstrings'],
    secondary: [],
    equipment: 'machine',
  },
  {
    id: 'nordic-curl',
    name: 'Nordic curl (feet held down)',
    primary: ['hamstrings'],
    secondary: [],
    equipment: 'bodyweight',
  },
  {
    id: 'hip-thrust',
    name: 'Hip thrust',
    primary: ['glutes'],
    secondary: ['hamstrings'],
    equipment: 'barbell',
  },
  {
    id: 'db-hip-thrust',
    name: 'Dumbbell hip thrust',
    primary: ['glutes'],
    secondary: ['hamstrings'],
    equipment: 'dumbbell',
  },
  {
    id: 'standing-calf-raise',
    name: 'Standing calf raise',
    primary: ['calves'],
    secondary: [],
    equipment: 'machine',
  },
  {
    id: 'seated-calf-raise',
    name: 'Seated calf raise',
    primary: ['calves'],
    secondary: [],
    equipment: 'machine',
  },
  {
    id: 'single-leg-calf-raise',
    name: 'Single-leg calf raise',
    primary: ['calves'],
    secondary: [],
    equipment: 'bodyweight',
  },
  // Abs
  { id: 'cable-crunch', name: 'Cable crunch', primary: ['abs'], secondary: [], equipment: 'cable' },
  {
    id: 'hanging-leg-raise',
    name: 'Hanging leg raise',
    primary: ['abs'],
    secondary: ['forearms'],
    equipment: 'bar',
  },
  {
    id: 'plank',
    name: 'Plank (seconds as reps)',
    primary: ['abs'],
    secondary: [],
    equipment: 'bodyweight',
  },
]

/** Every exercise in the app: the plans' own first, then the full library. */
export const EXERCISES: Exercise[] = [...CORE_EXERCISES, ...LIBRARY.map((each) => each.exercise)]

/** An exercise the student made, kept in their plan so it travels with it. */
export type CustomExercise = { id: string; name: string; muscle: Muscle }

export function customExerciseId(name: string, existing: { id: string }[]): string {
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'exercise'
  let id = `${CUSTOM_PREFIX}${slug}`
  let count = 2
  while (existing.some((exercise) => exercise.id === id)) {
    id = `${CUSTOM_PREFIX}${slug}-${count}`
    count += 1
  }
  return id
}

/** The exercise with this id, from the library or the student's own. */
export function findExercise(id: string, custom: CustomExercise[]): Exercise | null {
  const fromLibrary = EXERCISES.find((exercise) => exercise.id === id)
  if (fromLibrary) return fromLibrary
  const own = custom.find((exercise) => exercise.id === id)
  if (!own) return null
  return { id: own.id, name: own.name, primary: [own.muscle], secondary: [], equipment: 'machine' }
}

/** Exercises whose name or muscle has every word typed, library first, then the student's. */
export function searchExercises(query: string, custom: CustomExercise[]): Exercise[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const all = [
    ...EXERCISES,
    ...custom
      .map((exercise) => findExercise(exercise.id, custom))
      .filter((exercise) => exercise !== null),
  ]
  if (words.length === 0) return all
  return all.filter((exercise) => {
    const muscles = [...exercise.primary, ...exercise.secondary]
    const text = `${exercise.name} ${muscles.join(' ')} ${muscles.map(muscleLabel).join(' ')} ${gearLabel(exercise)}`
    return words.every((word) => text.toLowerCase().includes(word))
  })
}

const PLAN_EXERCISE_IDS = new Set(CORE_EXERCISES.map((exercise) => exercise.id))

/** Whether the training plans use this exercise, which gives it its own figure. */
export function isPlanExercise(exercise: Exercise): boolean {
  return PLAN_EXERCISE_IDS.has(exercise.id)
}

export function isOwnExercise(exerciseId: string): boolean {
  return exerciseId.startsWith(CUSTOM_PREFIX)
}

export type ExerciseFilters = { muscle?: Muscle | null; equipment?: Equipment | Gear | null }

/**
 * Exercises for the student to choose from, A to Z: those matching every typed word, that
 * mainly train the chosen muscle and use the chosen equipment. The student's own
 * exercises have no equipment, so they only show when no equipment is chosen.
 */
export function browseExercises(
  query: string,
  custom: CustomExercise[],
  { muscle = null, equipment = null }: ExerciseFilters = {},
): Exercise[] {
  return searchExercises(query, custom)
    .filter((exercise) => muscle === null || exercise.primary.includes(muscle))
    .filter(
      (exercise) =>
        equipment === null ||
        (!isOwnExercise(exercise.id) && (exercise.gear ?? exercise.equipment) === equipment),
    )
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** Heavy barbell lifts get a longer rest, as strength work needs it; the rest get 90 s. */
export function restSeconds(exercise: Exercise | null): number {
  if (!exercise) return 90
  const big =
    exercise.equipment === 'barbell' && exercise.primary.length + exercise.secondary.length > 1
  return big ? 150 : 90
}

export type Joint = 'shoulders' | 'elbows' | 'wrists' | 'lowerBack' | 'knees'

export const JOINTS: { value: Joint; label: string }[] = [
  { value: 'shoulders', label: 'Shoulder' },
  { value: 'elbows', label: 'Elbow' },
  { value: 'wrists', label: 'Wrist' },
  { value: 'lowerBack', label: 'Lower back' },
  { value: 'knees', label: 'Knee' },
]

export function jointLabel(joint: Joint): string {
  return JOINTS.find((option) => option.value === joint)?.label ?? joint
}

/**
 * The joints an exercise loads heavily, so a student working around a sore one can steer
 * clear: pressing overhead or with a barbell for shoulders, deep loaded knee bends for
 * knees, heavy hinges and bent-over rows for the lower back, and so on. Exercises not
 * listed (machines, cables, supported rows, curls with dumbbells) are the usual gentler
 * swaps. A rough guide, not medical advice.
 */
const JOINT_STRESS: Record<string, Joint[]> = {
  'bench-press': ['shoulders'],
  'incline-db-press': ['shoulders'],
  'db-bench-press': ['shoulders'],
  'push-up': ['wrists'],
  dip: ['shoulders', 'elbows'],
  'pull-up': ['elbows'],
  'barbell-row': ['lowerBack'],
  'overhead-press': ['shoulders', 'lowerBack'],
  'db-shoulder-press': ['shoulders'],
  'barbell-curl': ['elbows', 'wrists'],
  'overhead-triceps-extension': ['elbows', 'shoulders'],
  'skull-crusher': ['elbows'],
  'back-squat': ['knees', 'lowerBack'],
  'front-squat': ['knees', 'wrists'],
  'leg-press': ['knees'],
  'hack-squat': ['knees'],
  'bulgarian-split-squat': ['knees'],
  'walking-lunge': ['knees'],
  'leg-extension': ['knees'],
  deadlift: ['lowerBack'],
  'romanian-deadlift': ['lowerBack'],
  'hanging-leg-raise': ['shoulders'],
  'db-fly': ['shoulders'],
  'db-pullover': ['shoulders'],
  'db-overhead-triceps-extension': ['elbows', 'shoulders'],
  'goblet-squat': ['knees'],
  'reverse-nordic': ['knees'],
  'db-romanian-deadlift': ['lowerBack'],
  'nordic-curl': ['knees'],
}

export function jointsStressed(exerciseId: string): Joint[] {
  return JOINT_STRESS[exerciseId] ?? libraryEntry(exerciseId)?.joints ?? []
}

/** What limits a student's choice of exercise: sore joints, and what their gym lacks. */
export type ExerciseLimits = {
  avoidJoints?: Joint[]
  /** Equipment the student's gym does not have. */
  missingEquipment?: Equipment[]
  /** Single exercises the student marked as not possible at their gym, such as one machine. */
  notAtGym?: string[]
}

/**
 * Why the student's gym cannot do this exercise, such as "needs weight machines", or
 * null when it can. Exercises the student added themselves are theirs to judge.
 */
export function gymProblem(exerciseId: string, limits: ExerciseLimits): string | null {
  if (limits.notAtGym?.includes(exerciseId)) return 'not at your gym'
  const exercise = EXERCISES.find((each) => each.id === exerciseId)
  if (!exercise || !(limits.missingEquipment ?? []).includes(exercise.equipment)) return null
  return `needs ${equipmentLabel(exercise.equipment).toLowerCase()}`
}

/** The parts of muscles (from COVERAGE) this exercise trains directly. */
function coverageSlots(exerciseId: string): string[] {
  return COVERAGE.filter((slot) => slot.exerciseIds.includes(exerciseId)).map((slot) => slot.id)
}

/** How many parts of muscles two exercises both train directly. */
export function sharedCoverage(exerciseId: string, otherId: string): number {
  const slots = coverageSlots(exerciseId)
  return coverageSlots(otherId).filter((slot) => slots.includes(slot)).length
}

/**
 * Exercises that can stand in for this one: they mainly train its first muscle, leaving
 * out any that load a joint to avoid or that the student's gym cannot do. Closest matches
 * come first: the same parts of the muscle (so a leg extension gives way to another
 * exercise for the front of the thigh, not a squat), then more muscles in common, then
 * fewer muscles it does not train.
 */
export function alternatives(
  exerciseId: string,
  custom: CustomExercise[],
  limits: ExerciseLimits = {},
): Exercise[] {
  const current = findExercise(exerciseId, custom)
  if (!current) return []
  const main = current.primary[0]
  const currentMuscles = [...current.primary, ...current.secondary]
  const muscles = (exercise: Exercise) => [...exercise.primary, ...exercise.secondary]
  const sharedSlots = (exercise: Exercise) => sharedCoverage(exerciseId, exercise.id)
  const shared = (exercise: Exercise) =>
    muscles(exercise).filter((muscle) => currentMuscles.includes(muscle)).length
  const extra = (exercise: Exercise) =>
    muscles(exercise).filter((muscle) => !currentMuscles.includes(muscle)).length
  const avoid = limits.avoidJoints ?? []
  return searchExercises('', custom)
    .filter((exercise) => exercise.id !== exerciseId && exercise.primary.includes(main))
    .filter((exercise) => !jointsStressed(exercise.id).some((joint) => avoid.includes(joint)))
    .filter((exercise) => gymProblem(exercise.id, limits) === null)
    .sort(
      (a, b) =>
        sharedSlots(b) - sharedSlots(a) ||
        Number(isPlanExercise(b)) - Number(isPlanExercise(a)) ||
        shared(b) - shared(a) ||
        extra(a) - extra(b),
    )
}

/**
 * The parts of each muscle a complete plan trains directly. Some need their own
 * exercise: pressing mostly works the front delts, so side and rear delts need raises
 * and flies; squats barely grow the rectus femoris, so it needs leg extensions; and the
 * hamstrings work at both the hip (hinges) and the knee (curls).
 */
const PLAN_COVERAGE: { id: string; label: string; exerciseIds: string[]; tip: string }[] = [
  {
    id: 'chest',
    label: 'Chest',
    exerciseIds: [
      'bench-press',
      'incline-db-press',
      'db-bench-press',
      'machine-chest-press',
      'push-up',
      'dip',
      'cable-fly',
      'db-fly',
    ],
    tip: 'a press or cable fly',
  },
  {
    id: 'lats',
    label: 'Lats',
    exerciseIds: ['pull-up', 'lat-pulldown', 'db-pullover'],
    tip: 'pull-ups or lat pulldowns',
  },
  {
    id: 'upper-back',
    label: 'Upper back',
    exerciseIds: [
      'barbell-row',
      'db-row',
      'seated-cable-row',
      'chest-supported-row',
      'inverted-row',
    ],
    tip: 'a row',
  },
  {
    id: 'side-delts',
    label: 'Side delts',
    exerciseIds: ['lateral-raise', 'cable-lateral-raise'],
    tip: 'lateral raises',
  },
  {
    id: 'rear-delts',
    label: 'Rear delts',
    exerciseIds: ['rear-delt-fly', 'face-pull', 'db-rear-delt-fly'],
    tip: 'rear delt flies or face pulls',
  },
  {
    id: 'biceps',
    label: 'Biceps',
    exerciseIds: ['barbell-curl', 'db-curl', 'hammer-curl', 'incline-db-curl'],
    tip: 'a curl',
  },
  {
    id: 'triceps-long',
    label: 'Triceps long head',
    exerciseIds: ['overhead-triceps-extension', 'db-overhead-triceps-extension', 'skull-crusher'],
    tip: 'overhead triceps extensions',
  },
  {
    id: 'quads',
    label: 'Quads',
    exerciseIds: [
      'back-squat',
      'front-squat',
      'leg-press',
      'hack-squat',
      'bulgarian-split-squat',
      'walking-lunge',
      'goblet-squat',
    ],
    tip: 'squats or leg presses',
  },
  {
    id: 'rectus-femoris',
    label: 'Front of the thigh (rectus femoris)',
    exerciseIds: ['leg-extension', 'reverse-nordic'],
    tip: 'leg extensions',
  },
  {
    id: 'hamstrings-hip',
    label: 'Hamstrings at the hip',
    exerciseIds: ['romanian-deadlift', 'deadlift', 'db-romanian-deadlift'],
    tip: 'Romanian deadlifts',
  },
  {
    id: 'hamstrings-knee',
    label: 'Hamstrings at the knee',
    exerciseIds: ['seated-leg-curl', 'lying-leg-curl', 'nordic-curl'],
    tip: 'leg curls (seated grows them more)',
  },
  {
    id: 'glutes',
    label: 'Glutes',
    exerciseIds: [
      'hip-thrust',
      'back-squat',
      'bulgarian-split-squat',
      'walking-lunge',
      'leg-press',
      'deadlift',
      'romanian-deadlift',
      'db-hip-thrust',
      'db-romanian-deadlift',
    ],
    tip: 'hip thrusts or squats',
  },
  {
    id: 'calves',
    label: 'Calves',
    exerciseIds: ['standing-calf-raise', 'seated-calf-raise', 'single-leg-calf-raise'],
    tip: 'calf raises',
  },
  {
    id: 'abs',
    label: 'Abs',
    exerciseIds: ['cable-crunch', 'hanging-leg-raise', 'plank'],
    tip: 'crunches or leg raises',
  },
]

/** Each part of a muscle with every exercise that trains it: the plans' own first. */
export const COVERAGE = PLAN_COVERAGE.map((slot) => ({
  ...slot,
  exerciseIds: [...slot.exerciseIds, ...(LIBRARY_COVERAGE[slot.id] ?? [])],
}))
