// Asks the free AI for a food no database has, such as a food truck's burrito.

import type { FoodEstimate } from '../tracker/foodEstimate.ts'
import { CORE_KEYS } from './foodAmounts.ts'
import type { FoundFood } from './foundFood.ts'

export type EstimateProblem = 'not food' | 'resting' | 'busy' | 'unavailable' | 'offline'

export const PROBLEM_TEXT: Record<EstimateProblem, string> = {
  'not food':
    "That doesn't look like a food or drink. Try naming what you ate, like “chicken burrito”.",
  resting:
    'The free AI estimate is resting for about a minute (it never costs money). The foods above still work, or enter the numbers yourself.',
  busy: 'The free AI service is busy. Try again in a few seconds.',
  unavailable: "The AI estimate didn't work this time. Try again, or enter the numbers yourself.",
  offline: "Couldn't reach the internet. Check your signal, or enter the numbers yourself.",
}

export async function askEstimate(description: string): Promise<FoodEstimate | EstimateProblem> {
  try {
    const response = await fetch('/api/estimate-food', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ description }),
    })
    if (response.ok) return ((await response.json()) as { estimate: FoodEstimate }).estimate
    if (response.status === 422) return 'not food'
    if (response.status === 429) return 'resting'
    if (response.status === 503) return 'busy'
    return 'unavailable'
  } catch {
    return 'offline'
  }
}

export function estimatedFood(estimate: FoodEstimate): FoundFood {
  return {
    id: 'estimate',
    name: estimate.name,
    source: 'estimate',
    sourceNote:
      estimate.source === 'label'
        ? 'The AI’s memory of the label, which can be wrong'
        : `AI estimate (${estimate.confidence} confidence).${estimate.note ? ` ${estimate.note}` : ''}`,
    portions: [{ label: estimate.amount === '' ? '1 serving' : estimate.amount, factor: 1 }],
    amounts: {
      calories: estimate.calories,
      ...Object.fromEntries(CORE_KEYS.map((key) => [key, estimate[key]])),
    },
    ...(estimate.similarFood ? { like: estimate.similarFood } : {}),
  }
}
