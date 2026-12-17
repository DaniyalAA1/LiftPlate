// Turns a profile, the usual hall, and the never-suggest list into a short code the student
// can save, and back again, so they can move to another device without an account.

import { findHall } from '../diningHalls.ts'
import { mergeBlocked } from '../likes/likesStorage.ts'
import { readStoredProfile } from './profileStorage.ts'
import type { Profile } from './profileTypes.ts'

// Marks the text as one of this app's backup codes, with a version in case the format
// changes. Version 1 held only the profile; codes saved then still restore.
const PROFILE_ONLY_PREFIX = 'MEALPLAN1-'
const CODE_PREFIX = 'MEALPLAN2-'

export type Backup = {
  profile: Profile
  /** The hall the student usually eats at, if they picked one. */
  usualHallId: string | null
  /** Dishes never to suggest. */
  blocked: string[]
}

function encode(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  return btoa(String.fromCharCode(...bytes))
}

function decode(text: string): unknown {
  const binary = atob(text)
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(bytes))
}

export function backupToCode(backup: Backup): string {
  return CODE_PREFIX + encode(backup)
}

/** Reads a backup code. Returns null if it is not a valid code. */
export function backupFromCode(code: string): Backup | null {
  // Pasting can add spaces or line breaks; they are never part of a code.
  const cleaned = code.replace(/\s+/g, '')
  try {
    if (cleaned.startsWith(PROFILE_ONLY_PREFIX)) {
      const profile = readStoredProfile(
        JSON.stringify(decode(cleaned.slice(PROFILE_ONLY_PREFIX.length))),
      )
      return profile && { profile, usualHallId: null, blocked: [] }
    }
    if (!cleaned.startsWith(CODE_PREFIX)) return null
    const saved = decode(cleaned.slice(CODE_PREFIX.length))
    if (typeof saved !== 'object' || saved === null) return null
    const { profile, usualHallId, blocked } = saved as Record<string, unknown>
    const readProfile = readStoredProfile(JSON.stringify(profile))
    if (!readProfile) return null
    return {
      profile: readProfile,
      usualHallId: typeof usualHallId === 'string' ? (findHall(usualHallId)?.id ?? null) : null,
      // Merging into nothing drops junk and repeats, as loading the list does.
      blocked: Array.isArray(blocked)
        ? mergeBlocked(
            [],
            blocked.filter((name): name is string => typeof name === 'string'),
          )
        : [],
    }
  } catch {
    return null
  }
}
