// Sends a conversation to one of the two free AI services Clark can use and returns the
// reply. Runs only on the server (and in the taste-test script), because it needs the
// secret keys; the app in the browser never imports it.
//
// Neither account has a card on file, so going over a free limit cannot cost money:
// the service answers "too many requests" (status 429) and Clark says he is resting.
// "Too busy right now" (status 503) gets its own message, since it passes in seconds.

export type ClarkProvider = 'gemini' | 'groq'
export type ChatTurn = { role: 'student' | 'clark'; text: string }

/** Limits on what one question may send, so the free keys cannot be used for anything big. */
export const MAX_TURNS = 20
export const MAX_TURN_LENGTH = 2000
// The student's profile and plan, plus one meal of today's menu (up to 7,000 characters).
export const MAX_STUDENT_LENGTH = 20000

export const DEFAULT_MODELS: Record<ClarkProvider, string> = {
  gemini: 'gemini-3.8-flash',
  groq: 'openai/gpt-oss-120b',
}

/**
 * Thrown when a service cannot answer for now: over its free limit (429), or busy (503),
 * so the caller can tell the student which, and how long to wait.
 */
export class ClarkResting extends Error {
  readonly reason: 'limit' | 'busy'

  constructor(reason: 'limit' | 'busy') {
    super(reason === 'limit' ? 'over the free limit' : 'busy')
    this.reason = reason
  }
}

function restingReason(status: number): 'limit' | 'busy' | null {
  if (status === 429) return 'limit'
  if (status === 503) return 'busy'
  return null
}

type ModelRequest = { instructions: string; turns: ChatTurn[]; apiKey: string; model: string }

// Google's Interactions API: new accounts can no longer use the older generateContent
// address. "store: false" sends the whole conversation each time instead of keeping it
// on Google's side, so the student's chat is not saved there.
async function askGemini({ instructions, turns, apiKey, model }: ModelRequest): Promise<string> {
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': apiKey,
      'api-revision': '2026-05-20',
    },
    body: JSON.stringify({
      model,
      store: false,
      system_instruction: instructions,
      input: turns.map((turn) => ({
        type: turn.role === 'student' ? 'user_input' : 'model_output',
        content: [{ type: 'text', text: turn.text }],
      })),
    }),
  })
  const geminiResting = restingReason(response.status)
  if (geminiResting) throw new ClarkResting(geminiResting)
  if (!response.ok) throw new Error(`Gemini answered ${response.status}: ${await response.text()}`)
  const data = (await response.json()) as {
    steps?: { type?: string; content?: { type?: string; text?: string }[] }[]
  }
  return (data.steps ?? [])
    .filter((step) => step.type === 'model_output')
    .flatMap((step) => step.content ?? [])
    .map((part) => (part.type === 'text' ? (part.text ?? '') : ''))
    .join('')
}

async function askGroq({ instructions, turns, apiKey, model }: ModelRequest): Promise<string> {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: instructions },
        ...turns.map((turn) => ({
          role: turn.role === 'student' ? 'user' : 'assistant',
          content: turn.text,
        })),
      ],
    }),
  })
  const groqResting = restingReason(response.status)
  if (groqResting) throw new ClarkResting(groqResting)
  if (!response.ok) throw new Error(`Groq answered ${response.status}: ${await response.text()}`)
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] }
  return data.choices?.[0]?.message?.content ?? ''
}

export function askModel(provider: ClarkProvider, request: ModelRequest): Promise<string> {
  return provider === 'gemini' ? askGemini(request) : askGroq(request)
}
