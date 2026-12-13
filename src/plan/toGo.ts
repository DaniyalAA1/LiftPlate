// Taking a plate to go in ISR's box: one container with a big half and two quarters,
// filled in one trip. Liquids do not travel well in it, and the food may be eaten hours
// later. (Daniyal, 2026-11-02.)

import type { MenuItem } from '../menuTypes.ts'
import type { PlateRole } from './plateBuilder.ts'

export type BoxSection = 'half' | 'quarter' | 'otherQuarter' | 'outside'

/** Where each part of a plate goes in the box. The treat is carried apart from it. */
export const BOX_SECTION: Record<PlateRole, BoxSection> = {
  main: 'half',
  extraProtein: 'half',
  side: 'quarter',
  vegetable: 'quarter',
  starch: 'otherQuarter',
  treat: 'outside',
}

export const BOX_SECTION_LABELS: Record<BoxSection, string> = {
  half: 'Big half',
  quarter: 'Quarter',
  otherQuarter: 'Other quarter',
  outside: 'Carry on the side',
}

// Claude's estimates of how much food each section holds, by weight: about 3 servings
// of chicken in the half and about a cup of rice in a quarter. Adjust after packing a
// real box.
export const SECTION_GRAMS: Record<Exclude<BoxSection, 'outside'>, number> = {
  half: 450,
  quarter: 225,
  otherQuarter: 225,
}

/**
 * Inclusive Solutions has staff who serve the food, and they may not fill a to-go box, so
 * the student has to take a plate and scrape it in (Daniyal, 2026-12-05). To-go plates
 * leave these stations out.
 */
export function staffServedOnly(stationName: string): boolean {
  return /inclusive solutions/i.test(stationName)
}

export const STAFF_SERVED_NOTE =
  "Inclusive Solutions is left out: its staff can't fill a to-go box."

const LIQUID_NAME = /\b(soup|broth|bisque|pho)\b/i

/** Soups and broths spill in a box container, so they are left off to-go plates. */
export function isLiquid(item: MenuItem): boolean {
  return item.category === 'Soups' || LIQUID_NAME.test(item.name)
}

/**
 * Whether this many servings fit in their section of the box. A dish whose label does
 * not give a serving's weight is allowed one serving, to be safe.
 */
export function fitsSection(item: MenuItem, servings: number, section: BoxSection): boolean {
  if (section === 'outside') return true
  const grams = item.nutrition?.servingGrams
  if (grams === null || grams === undefined || grams <= 0) return servings === 1
  return servings * grams <= SECTION_GRAMS[section]
}

/** The USDA's two-hour rule for cooked food left out at room temperature. */
export const FRIDGE_NOTE =
  'Not eating within 2 hours? Put it in the fridge by then: cooked food should not sit out longer than 2 hours.'
