// One exercise of the full library: what it trains, what it needs, how to do it, and which
// drawn figure shows the closest movement. General form cues, not medical advice.

import type { Equipment, Exercise, Gear, Joint, Muscle } from '../exercises.ts'
import type { ExerciseGuide } from '../exerciseGuides.ts'

export type LibraryEntry = {
  exercise: Exercise
  guide: ExerciseGuide
  /** The plan exercise whose figure shows the closest movement. */
  like: string
  /** Joints it loads heavily, so students working around one are steered away. */
  joints: Joint[]
}

const GEAR_NEEDS: Record<Gear, Equipment> = {
  smith: 'machine',
  'ez-bar': 'barbell',
  'trap-bar': 'barbell',
  landmine: 'barbell',
}

const isGear = (value: Equipment | Gear): value is Gear => value in GEAR_NEEDS

export function entry(
  id: string,
  name: string,
  done: Equipment | Gear,
  primary: Muscle[],
  secondary: Muscle[],
  like: string,
  about: string,
  steps: [string, string, string],
  avoid: string,
  joints: Joint[] = [],
): LibraryEntry {
  const exercise: Exercise = isGear(done)
    ? { id, name, primary, secondary, equipment: GEAR_NEEDS[done], gear: done }
    : { id, name, primary, secondary, equipment: done }
  return { exercise, guide: { about, steps, avoid }, like, joints }
}
