// Turns a profile into a short code the student can save, and back again, so the
// profile can move to another device without an account.

import { readStoredProfile } from './profileStorage.ts'
import type { Profile } from './profileTypes.ts'

// Marks the text as one of this app's backup codes, with a version in case the
// format ever changes.
const CODE_PREFIX = 'MEALPLAN1-'

export function profileToBackupCode(profile: Profile): string {
  const bytes = new TextEncoder().encode(JSON.stringify(profile))
  return CODE_PREFIX + btoa(String.fromCharCode(...bytes))
}

/** Reads a backup code. Returns null if it is not a valid code. */
export function profileFromBackupCode(code: string): Profile | null {
  // Pasting can add spaces or line breaks; they are never part of a code.
  const cleaned = code.replace(/\s+/g, '')
  if (!cleaned.startsWith(CODE_PREFIX)) return null
  try {
    const binary = atob(cleaned.slice(CODE_PREFIX.length))
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
    return readStoredProfile(new TextDecoder().decode(bytes))
  } catch {
    return null
  }
}
