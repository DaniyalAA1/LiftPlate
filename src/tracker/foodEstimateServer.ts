// What the "describe it" server function does: check the description, then ask Groq first
// and Gemini as a backup, the same free services Clark uses. Kept apart from the Vercel
// file so tests can run it with a pretend AI service.

// Imports end in .js, not .ts, because Vercel's server function needs them that way.
import { askModel, ClarkResting, DEFAULT_MODELS, type ClarkProvider } from '../clark/askModel.js'
import {
  ESTIMATE_INSTRUCTIONS,
  readDescription,
  readEstimate,
  type FoodEstimate,
} from './foodEstimate.js'

export type EstimateReply =
  | { status: 200; body: { estimate: FoodEstimate; provider: ClarkProvider } }
  | { status: 400 | 422 | 429 | 502 | 503; body: { error: string } }

type Keys = Partial<Record<ClarkProvider, string>>

export async function answerEstimate(
  body: unknown,
  keys: Keys,
  ask: typeof askModel = askModel,
): Promise<EstimateReply> {
  const description = readDescription(body)
  if (description === null) return { status: 400, body: { error: 'unreadable' } }
  let tried = 0
  let resting = 0
  let busy = 0
  let notFood = 0
  for (const provider of ['groq', 'gemini'] as const) {
    const apiKey = keys[provider]
    if (!apiKey) continue
    tried += 1
    try {
      const reply = await ask(provider, {
        instructions: ESTIMATE_INSTRUCTIONS,
        turns: [{ role: 'student', text: description }],
        apiKey,
        model: DEFAULT_MODELS[provider],
      })
      const estimate = readEstimate(reply)
      if (estimate) return { status: 200, body: { estimate, provider } }
      notFood += 1
    } catch (error) {
      if (error instanceof ClarkResting && error.reason === 'limit') resting += 1
      if (error instanceof ClarkResting && error.reason === 'busy') busy += 1
      // Logged without the description, so what students eat stays out of the server logs.
      console.error(`Estimate: ${provider} failed:`, error instanceof Error ? error.message : error)
    }
  }
  if (tried > 0 && notFood > 0 && notFood + resting + busy === tried)
    return { status: 422, body: { error: 'not food' } }
  if (tried > 0 && resting + busy === tried)
    return resting > 0
      ? { status: 429, body: { error: 'resting' } }
      : { status: 503, body: { error: 'busy' } }
  return { status: 502, body: { error: 'unavailable' } }
}
