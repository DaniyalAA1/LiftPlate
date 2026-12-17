// Downloads a hall's menu for a day, for the Menu tab and the week plan.

import { withAddedSugarEstimates } from './foods/addedSugar.ts'
import { menuFilePath } from './menuFiles.ts'
import type { HallDayMenu } from './menuTypes.ts'

// The hosted app reads each hall's menu straight from the Vercel Blob store that the
// scheduled jobs write to. Copies there expire after five minutes. Forwarding the request through the
// app's own address instead let Vercel's network keep serving an old day's menu.
const HOSTED_MENU_FOLDER = 'https://zqpejy4xfs0kjpky.public.blob.vercel-storage.com/'
// On this computer, the app reads the files that `npm run gather` writes first, then the
// hosted store, which the daily jobs keep a week ahead, so the laptop never runs out of menus.
const MENU_FOLDERS = import.meta.env.PROD
  ? [HOSTED_MENU_FOLDER]
  : [`${import.meta.env.BASE_URL}data/`, HOSTED_MENU_FOLDER]

/** A hall's menu for a day from the first folder that has it, or null when none does. */
export async function fetchMenu(hallId: string, date: string): Promise<HallDayMenu | null> {
  for (const folder of MENU_FOLDERS) {
    const menu = await fetchMenuFrom(folder, hallId, date)
    if (menu) return menu
  }
  return null
}

async function fetchMenuFrom(
  folder: string,
  hallId: string,
  date: string,
): Promise<HallDayMenu | null> {
  const response = await fetch(`${folder}${menuFilePath(hallId, date)}`)
  // The store answers a file it does not have with 404 (or 403 for some missing files).
  if (response.status === 404 || response.status === 403) return null
  // On this computer, the app's own page comes back in place of a missing file.
  if (response.headers?.get('content-type')?.includes('text/html')) return null
  if (!response.ok) throw new Error(`Menu request answered with status ${response.status}`)
  const menu = (await response.json()) as HallDayMenu
  return menu.date === date ? withAddedSugarEstimates(menu) : null
}
