/// <reference types="node" />
// (Vercel type-checks this file on its own; the line above gives it Node's "process".)

// Clark's server function: the app sends a question here, and this asks a free AI
// service with keys the browser never sees (GROQ_API_KEY and GEMINI_API_KEY, stored on
// Vercel). Neither account has a card on file, so it cannot cost money.

import { answerClark } from '../src/clark/clarkServer.js'

export async function POST(request: Request): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    body = null
  }
  const reply = await answerClark(body, {
    groq: process.env.GROQ_API_KEY?.trim(),
    gemini: process.env.GEMINI_API_KEY?.trim(),
  })
  return Response.json(reply.body, { status: reply.status })
}
