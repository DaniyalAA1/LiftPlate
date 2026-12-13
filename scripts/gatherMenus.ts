// Gathers one day of every dining hall's menu and writes one data file per hall and day,
// named as in src/menuFiles.ts, which the app reads when it runs on this computer. The
// hosted app gets its data from the scheduled refresh jobs instead.
//
// Run with: npm run gather                (today, every hall)
//       or: npm run gather 2026-10-07     (a specific day)
//       or: npm run gather 2026-10-07 isr (one hall)

import { mkdirSync, writeFileSync } from 'node:fs'
import { DINING_HALLS, findHall } from '../src/diningHalls.js'
import { menuFilePath } from '../src/menuFiles.js'
import { countItems, gatherHallDay, todayOnCampus } from './netNutrition/gatherHallDay.js'

const OUTPUT_FOLDER = new URL('../public/data/', import.meta.url)

function requestedDate(): string {
  const argument = process.argv[2]
  if (argument === undefined) return todayOnCampus()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(argument)) {
    throw new Error(`Expected a date like 2026-10-07, but got "${argument}"`)
  }
  return argument
}

function requestedHalls() {
  const argument = process.argv[3]
  if (argument === undefined) return DINING_HALLS
  const hall = findHall(argument)
  if (hall === undefined) {
    const known = DINING_HALLS.map((candidate) => candidate.id).join(', ')
    throw new Error(`Expected one of ${known}, but got "${argument}"`)
  }
  return [hall]
}

const date = requestedDate()
// Each hall has its own session with the site, so the halls are gathered side by side.
await Promise.all(
  requestedHalls().map(async (hall) => {
    const menu = await gatherHallDay(hall, date)
    const file = new URL(menuFilePath(hall.id, date), OUTPUT_FOLDER)
    mkdirSync(new URL('.', file), { recursive: true })
    writeFileSync(file, JSON.stringify(menu, null, 2) + '\n')
    console.log(
      `Wrote ${countItems(menu)} ${hall.shortName} items for ${menu.date}: ${menu.meals.length} meals and ${menu.selfServeBars.length} self-serve bars`,
    )
  }),
)
