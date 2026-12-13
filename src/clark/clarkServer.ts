// What Clark's server function does with a question: check it, then ask Groq first and
// Gemini as a backup. Kept apart from the Vercel file so tests can run it with a pretend
// AI service instead of a real one.

// Imports end in .js, not .ts, because Vercel's server function needs them that way.
import {
  askModel,
  ClarkResting,
  DEFAULT_MODELS,
  MAX_STUDENT_LENGTH,
  MAX_TURN_LENGTH,
  MAX_TURNS,
  type ChatTurn,
  type ClarkProvider,
} from './askModel.js'
import { CLARK_INSTRUCTIONS } from './clarkInstructions.js'

export type ClarkRequest = { turns: ChatTurn[]; student: string }
export type ClarkReply =
  | { status: 200; body: { reply: string; provider: ClarkProvider } }
  | { status: 400 | 429 | 502 | 503; body: { error: string } }

type Ask = typeof askModel
type Keys = Partial<Record<ClarkProvider, string>>

/** The request if it is a sensible chat, or null. Keeps the free keys from being misused. */
export function readClarkRequest(body: unknown): ClarkRequest | null {
  if (typeof body !== 'object' || body === null) return null
  const { turns, student } = body as Record<string, unknown>
  if (typeof student !== 'string' || student.length > MAX_STUDENT_LENGTH) return null
  if (!Array.isArray(turns) || turns.length === 0 || turns.length > MAX_TURNS) return null
  const checked: ChatTurn[] = []
  for (const turn of turns) {
    if (typeof turn !== 'object' || turn === null) return null
    const { role, text } = turn as Record<string, unknown>
    if (role !== 'student' && role !== 'clark') return null
    if (typeof text !== 'string' || !text.trim() || text.length > MAX_TURN_LENGTH) return null
    checked.push({ role, text })
  }
  if (checked[checked.length - 1].role !== 'student') return null
  return { turns: checked, student }
}

export async function answerClark(
  body: unknown,
  keys: Keys,
  ask: Ask = askModel,
): Promise<ClarkReply> {
  const request = readClarkRequest(body)
  if (!request) return { status: 400, body: { error: 'That question could not be read.' } }
  const instructions = `${CLARK_INSTRUCTIONS}\n\n${request.student}`
  let tried = 0
  let overLimit = 0
  let busy = 0
  for (const provider of ['groq', 'gemini'] as const) {
    const apiKey = keys[provider]
    if (!apiKey) continue
    tried += 1
    try {
      const reply = await ask(provider, {
        instructions,
        turns: request.turns,
        apiKey,
        model: DEFAULT_MODELS[provider],
      })
      if (reply.trim()) return { status: 200, body: { reply: reply.trim(), provider } }
    } catch (error) {
      if (error instanceof ClarkResting && error.reason === 'limit') overLimit += 1
      if (error instanceof ClarkResting && error.reason === 'busy') busy += 1
      // Logged without the question, so students' messages stay out of the server logs.
      console.error(`Clark: ${provider} failed:`, error instanceof Error ? error.message : error)
    }
  }
  // Over the limit means waiting about a minute; busy usually passes in seconds.
  if (tried > 0 && overLimit + busy === tried) {
    return overLimit > 0
      ? { status: 429, body: { error: 'resting' } }
      : { status: 503, body: { error: 'busy' } }
  }
  return { status: 502, body: { error: 'unavailable' } }
}
