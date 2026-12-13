// The menu refresh job. Vercel calls it on a schedule (see "crons" in vercel.json), once
// for each day from today to six days ahead, since one day of every hall takes about a
// minute and a job may run at most five. Each call gathers one day's menu for every
// dining hall and saves it where the hosted app reads it.

import { del, list, put } from '@vercel/blob'
import { DINING_HALLS, type DiningHall } from '../src/diningHalls.js'
import { addDays, dateOfMenuFile, menuFilePath } from '../src/menuFiles.js'
import { countItems, gatherHallDay, todayOnCampus } from '../scripts/netNutrition/gatherHallDay.js'

// How long browsers and Vercel's network may reuse a copy before checking for a newer one.
const CACHE_SECONDS = 300
// The university posts menus about three weeks ahead; the app plans a week.
const MAX_DAYS_AHEAD = 6
// Menus older than this are deleted, so the store does not grow without end.
const KEEP_PAST_DAYS = 7

type HallResult = { hall: string; saved: boolean; itemCount: number; error?: string }

async function refreshHall(hall: DiningHall, date: string): Promise<HallResult> {
  try {
    const menu = await gatherHallDay(hall, date)
    const itemCount = countItems(menu)
    // An empty result may be a hiccup on the university's site, so it never replaces a
    // menu already saved. With nothing saved, the app says the menu is not available.
    if (itemCount === 0) return { hall: hall.id, saved: false, itemCount }
    await put(menuFilePath(hall.id, date), JSON.stringify(menu), {
      access: 'public',
      contentType: 'application/json',
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: CACHE_SECONDS,
    })
    return { hall: hall.id, saved: true, itemCount }
  } catch (error) {
    // One hall failing should not stop the others from being saved.
    return { hall: hall.id, saved: false, itemCount: 0, error: String(error) }
  }
}

/** Deletes saved menus for days more than a week ago. Returns how many were deleted. */
async function deleteOldMenus(today: string): Promise<number> {
  const oldest = addDays(today, -KEEP_PAST_DAYS)
  const old: string[] = []
  let cursor: string | undefined
  do {
    const page = await list({ prefix: 'menus/', cursor })
    for (const blob of page.blobs) {
      const date = dateOfMenuFile(blob.pathname)
      if (date !== null && date < oldest) old.push(blob.url)
    }
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor !== undefined)
  if (old.length > 0) await del(old)
  return old.length
}

/** The "daysAhead" number in the job's address, or null if it is missing or out of range. */
function readDaysAhead(url: string): number | null {
  const text = new URL(url).searchParams.get('daysAhead') ?? '0'
  const days = Number(text)
  return Number.isInteger(days) && days >= 0 && days <= MAX_DAYS_AHEAD ? days : null
}

export async function GET(request: Request): Promise<Response> {
  // Vercel sends this secret with its scheduled calls. Without the check, anyone who
  // found the address could make the job run and hammer the university's site.
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 })
  }
  const daysAhead = readDaysAhead(request.url)
  if (daysAhead === null) {
    return new Response(`daysAhead must be a whole number from 0 to ${MAX_DAYS_AHEAD}`, {
      status: 400,
    })
  }

  const today = todayOnCampus()
  const date = addDays(today, daysAhead)
  // Each hall takes about a minute, so they are gathered side by side to fit the time limit.
  const halls = await Promise.all(DINING_HALLS.map((hall) => refreshHall(hall, date)))
  const deleted = daysAhead === 0 ? await deleteOldMenus(today) : 0
  const allSaved = halls.every((result) => result.saved)
  return Response.json({ date, halls, deleted }, { status: allSaved ? 200 : 502 })
}
