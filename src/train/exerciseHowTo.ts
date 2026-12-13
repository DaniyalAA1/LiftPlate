// Where an exercise's how-to comes from: the plans' exercises have their own guide and
// figure; library exercises have their own guide and borrow the figure of the closest
// plan exercise, named so the student knows it is a similar movement.

import type { Demo } from './demoFigure.ts'
import { EXERCISE_DEMOS } from './exerciseDemos.ts'
import { EXERCISE_GUIDES, type ExerciseGuide } from './exerciseGuides.ts'
import { CORE_EXERCISES } from './exercises.ts'
import { libraryEntry } from './library/index.ts'

export type HowToInfo = {
  guide: ExerciseGuide
  demo: Demo
  /** The plan exercise whose figure is shown, when it is not this exercise's own. */
  similarTo: string | null
}

/** The how-to for an exercise in the app's list, or null for one the student added. */
export function howToFor(exerciseId: string): HowToInfo | null {
  const ownGuide = EXERCISE_GUIDES[exerciseId]
  const ownDemo = EXERCISE_DEMOS[exerciseId]
  if (ownGuide && ownDemo) return { guide: ownGuide, demo: ownDemo, similarTo: null }
  const fromLibrary = libraryEntry(exerciseId)
  const borrowed = fromLibrary && EXERCISE_DEMOS[fromLibrary.like]
  if (!fromLibrary || !borrowed) return null
  const similar = CORE_EXERCISES.find((exercise) => exercise.id === fromLibrary.like)
  return { guide: fromLibrary.guide, demo: borrowed, similarTo: similar?.name ?? null }
}
