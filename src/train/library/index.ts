// The full exercise library beyond the plans' own exercises, by body area.

import { ARMS } from './arms.ts'
import { BACK } from './back.ts'
import { CHEST } from './chest.ts'
import { CORE } from './core.ts'
import type { LibraryEntry } from './entry.ts'
import { FULL_BODY } from './fullBody.ts'
import { LEGS } from './legs.ts'
import { SHOULDERS } from './shoulders.ts'

export const LIBRARY: LibraryEntry[] = [
  ...CHEST,
  ...BACK,
  ...SHOULDERS,
  ...ARMS,
  ...LEGS,
  ...CORE,
  ...FULL_BODY,
]

export function libraryEntry(exerciseId: string): LibraryEntry | undefined {
  return LIBRARY.find((each) => each.exercise.id === exerciseId)
}
