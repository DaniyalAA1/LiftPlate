import type { MoreInfo } from '../tracker/moreNutrients.ts'
import { mealNutrition } from '../tracker/nutrients.ts'
import type { PlatePart } from './plateBuilder.ts'

// Serving sizes that only say "one piece", so the count on the dish line says it all.
const ONE_PIECE = /^(1\s+)?(each|piece|serving)$/i
// Serving sizes that already say "each", such as "6 Each" or "460 EA".
const SAYS_EACH = /\b(each|ea)\b/i

/** A part's calories for all its servings, such as "240 cal", or a dash if unknown. */
export function partCalories(part: PlatePart): string {
  const calories = part.item.nutrition?.calories
  if (calories === null || calories === undefined) return '–'
  return `${Math.round(calories * part.servings).toLocaleString('en-US')} cal`
}

/**
 * Where to get a plate part and how big a serving is, such as "Fusion 48 · 1/2 Cup each".
 * The station comes first because it is where the student walks to.
 */
export function whereAndHowMuch(part: PlatePart): string {
  const size = part.item.servingSize.trim()
  if (size === '' || ONE_PIECE.test(size)) return part.stationName
  if (part.servings === 1) return `${part.stationName} · ${size}`
  if (SAYS_EACH.test(size)) return `${part.stationName} · ${size} per serving`
  return `${part.stationName} · ${size} each`
}

/** A plate's vitamins, minerals, and the rest, with estimates and gaps marked. */
export function plateMoreInfo(parts: PlatePart[]): MoreInfo {
  const {
    nutrients: _main,
    nutrientsIncomplete: _incomplete,
    ...more
  } = mealNutrition(
    parts.map((part) => ({ nutrition: part.item.nutrition!, servings: part.servings })),
  )
  return more
}
