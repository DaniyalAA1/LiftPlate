/// <reference types="node" />
// (Vercel type-checks this file on its own; the line above gives it Node's "process".)

// "Describe it" on the Today tab: the app sends what the student ate, and this asks the
// same free AI services Clark uses (keys stored on Vercel, never in the browser) for its
// nutrition. Neither account has a card on file, so it cannot cost money.

import { answerEstimate } from '../src/tracker/foodEstimateServer.js'

export async function POST(request: Request): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    body = null
  }
  const reply = await answerEstimate(body, {
    groq: process.env.GROQ_API_KEY?.trim(),
    gemini: process.env.GEMINI_API_KEY?.trim(),
  })
  return Response.json(reply.body, { status: reply.status })
}
