/// <reference types="node" />
// (Vercel type-checks this file on its own; the line above gives it Node's "process".)

// Searches the USDA's database of US food labels for the app. The free USDA key is stored
// on Vercel, never in the browser. See src/foods/brandFoodsServer.ts.

import { answerBrandSearch } from '../src/foods/brandFoodsServer.js'

export async function POST(request: Request): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    body = null
  }
  const reply = await answerBrandSearch(body, process.env.USDA_API_KEY?.trim())
  return Response.json(reply.body, { status: reply.status })
}
