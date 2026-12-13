// Keeps the student's training plan in this browser, like the profile; a signed-in
// student's copy also syncs to their account (see src/account/).

import { readProgram, type Program } from './programs.ts'

export const PROGRAM_STORAGE_KEY = 'training-plan-v1'

export function loadProgram(): Program | null {
  try {
    const saved = localStorage.getItem(PROGRAM_STORAGE_KEY)
    return saved === null ? null : readProgram(JSON.parse(saved))
  } catch {
    return null
  }
}

/** Saves the plan, or forgets it when null. Returns false if the browser refused. */
export function saveProgram(program: Program | null): boolean {
  try {
    if (program === null) localStorage.removeItem(PROGRAM_STORAGE_KEY)
    else localStorage.setItem(PROGRAM_STORAGE_KEY, JSON.stringify(program))
    return true
  } catch {
    return false
  }
}
