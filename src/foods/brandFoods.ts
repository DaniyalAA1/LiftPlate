// Packaged foods from every brand, searched online by name or barcode: the USDA's US food
// labels first, and Open Food Facts, which covers the rest of the world.

import { lookUpBarcode, searchFoods, type Nutrients, type ScannedFood } from '../tracker/barcode.ts'
import type { BrandFood } from './brandFoodsServer.ts'
import { unpackAmounts, type AmountKey, type FoodAmounts } from './foodAmounts.ts'
import type { FoundFood } from './foundFood.ts'

const RESULTS_SHOWN = 8

function fromUsda(food: BrandFood): FoundFood {
  return {
    id: food.id,
    name: food.name,
    source: 'brand',
    sourceNote: 'The brand’s US label (USDA)',
    portions: [
      ...(food.serving !== null && food.servingGrams !== null
        ? [{ label: food.serving, factor: food.servingGrams / 100 }]
        : [{ label: '100 grams', factor: 1 }]),
      { label: '1 gram', factor: 0.01 },
    ],
    amounts: unpackAmounts(food.amounts),
  }
}

function knownAmounts(nutrients: Nutrients): FoodAmounts {
  const { more, ...core } = nutrients
  const known = Object.entries(core).filter(
    (entry): entry is [AmountKey, number] => typeof entry[1] === 'number',
  )
  return { ...more, ...Object.fromEntries(known) } as FoodAmounts
}

/** An Open Food Facts product. Null when it has no calories. */
export function fromLabel(food: ScannedFood): FoundFood | null {
  const base = food.perServing ?? food.per100Grams
  if (base === null) return null
  return {
    id: `o${food.barcode}-${food.name}`,
    name: food.name,
    source: 'label',
    sourceNote: 'Open Food Facts, entered by volunteers',
    portions: food.perServing
      ? [{ label: food.servingLabel ?? '1 serving', factor: 1 }]
      : [
          { label: '100 grams', factor: 1 },
          { label: '1 gram', factor: 0.01 },
        ],
    amounts: knownAmounts(base),
  }
}

async function searchUsda(query: string): Promise<FoundFood[]> {
  try {
    const response = await fetch('/api/brand-foods', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query }),
    })
    if (!response.ok) return []
    const { foods } = (await response.json()) as { foods?: BrandFood[] }
    return Array.isArray(foods) ? foods.map(fromUsda) : []
  } catch {
    // Offline, or not set up: the other sources still answer.
    return []
  }
}

/** Packaged foods with this name. Empty when nothing matches or nothing can be reached. */
export async function searchBrands(query: string): Promise<FoundFood[]> {
  const [usda, labels] = await Promise.all([
    searchUsda(query),
    searchFoods(query).catch(() => [] as ScannedFood[]),
  ])
  const found = [...usda, ...labels.map(fromLabel).filter((food) => food !== null)]
  return found.slice(0, RESULTS_SHOWN)
}

/** The product with this barcode, or null if no database has it. Throws when offline. */
export async function findBarcode(barcode: string): Promise<FoundFood | null> {
  const [usda, label] = await Promise.all([
    searchUsda(barcode),
    lookUpBarcode(barcode).then(
      (result) => result,
      (error: unknown) => error as Error,
    ),
  ])
  if (usda.length > 0) return usda[0]
  if (label instanceof Error) throw label
  return label.status === 'found' ? fromLabel(label.food) : null
}
