// A stress test of the week plan on real menus: plans the week for Daniyal's targets, grades
// every day and the week against every goal, and on a day short of protein allows one small
// snack (a single Greek yogurt, under 20 g of protein) before calling the day a fail.
//
// Run with a folder of saved menus named like isr-2026-12-14.json, and optionally a file
// holding a student's backup code (Profile, "Copy backup code") to plan for their profile:
//   npx tsx scripts/weekStressTest.ts path/to/menus 2026-12-14 [backup-code.txt]

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { withAddedSugarEstimates } from '../src/foods/addedSugar.ts'
import { learnLikes } from '../src/likes/learning.ts'
import { NO_LIKES } from '../src/likes/likesStorage.ts'
import type { HallDayMenu } from '../src/menuTypes.ts'
import { mainOf, planWeek, type WeekPlanDay } from '../src/plan/weekPlan.ts'
import { judge, shortDay, weekScore, weekVerdict, type ScoreRow } from '../src/plan/weekScore.ts'
import { backupFromCode } from '../src/profile/profileBackup.ts'
import type { Profile } from '../src/profile/profileTypes.ts'
import type { FoodEntry } from '../src/tracker/foodLog.ts'
import { testProfile } from '../src/tracker/testFixtures.ts'

const [menuFolder, firstDay, backupFile] = process.argv.slice(2)
if (!menuFolder || !/^\d{4}-\d{2}-\d{2}$/.test(firstDay ?? '')) {
  console.error('Usage: npx tsx scripts/weekStressTest.ts <menu folder> <YYYY-MM-DD>')
  process.exit(1)
}

// Daniyal's targets (166 g protein, 2,000 mg sodium aim, 2,300 cap) and loved kinds
// (2026-12-15).
const backup = backupFile ? backupFromCode(readFileSync(backupFile, 'utf8').trim()) : null
if (backupFile && backup === null) {
  console.error('That file does not hold a backup code.')
  process.exit(1)
}
const profile: Profile = backup?.profile ?? {
  ...testProfile,
  foodKinds: {
    loved: ['grilled', 'chicken', 'turkey', 'mediterranean', 'fruit', 'vegetables', 'softServe'],
    skipped: ['plantBasedChicken'],
  },
}

// One 5.3 oz cup of plain non-fat Greek yogurt; its milk sugar is not added sugar.
const YOGURT_PROTEIN = 15
function yogurt(date: string): FoodEntry {
  return {
    id: `${date}-yogurt`,
    date,
    name: 'Plain non-fat Greek yogurt',
    calories: 80,
    proteinGrams: YOGURT_PROTEIN,
    carbGrams: 5,
    fatGrams: 0,
    fiberGrams: 0,
    sugarGrams: 0,
    saturatedFatGrams: 0,
    sodiumMilligrams: 55,
    more: { calciumMilligrams: 150, cholesterolMilligrams: 5, potassiumMilligrams: 200 },
    loggedAt: `${date}T15:00:00Z`,
  }
}

const menus = new Map<string, HallDayMenu>()
for (const name of readdirSync(menuFolder).filter((file) => file.endsWith('.json'))) {
  const menu = JSON.parse(readFileSync(join(menuFolder, name), 'utf8')) as HallDayMenu
  menus.set(name.replace(/\.json$/, ''), withAddedSugarEstimates(menu))
}

function plan(foods: FoodEntry[]): WeekPlanDay[] {
  return planWeek({
    menuFor: (hallId, date) => menus.get(`${hallId}-${date}`) ?? null,
    hallId: 'isr',
    today: firstDay,
    nowMinutes: 0,
    profile,
    likesData: NO_LIKES,
    likesModel: learnLikes([], [], profile.foodKinds),
    foods,
    workouts: [],
    choices: {},
  })
}

const started = performance.now()
const firstPlan = plan([])
const proteinShort = (day: WeekPlanDay) =>
  day.complete &&
  judge({ kind: 'goal' }, day.nutrients.proteinGrams, day.targets.proteinGrams) !== 'hit'
const toppedUp = firstPlan.filter(proteinShort).map((day) => day.date)
const days = toppedUp.length === 0 ? firstPlan : plan(toppedUp.map(yogurt))
const seconds = ((performance.now() - started) / 1000).toFixed(1)
const full = days.filter((day) => day.complete)
const rows = weekScore(full)

const pad = (text: string, width: number) => text.padEnd(width)
const row = (key: string) => rows.find((each) => each.key === key)!
const SHOWN = [
  'calories',
  'proteinGrams',
  'fiberGrams',
  'carbGrams',
  'fatGrams',
  'sodiumMilligrams',
  'sugarGrams',
  'saturatedFatGrams',
  'cholesterolMilligrams',
  'omega3Grams',
]
const mark = { hit: '✓', close: '~', miss: '✗' } as const

console.log(`Week plan stress test, ISR, from ${firstDay} (planned in ${seconds} s)\n`)
for (const day of days) {
  console.log(`${shortDay(day.date)}${day.complete ? '' : '  (not a full day)'}`)
  for (const meal of day.meals) {
    const what =
      meal.status === 'planned'
        ? `${mainOf(meal.plate)} + ${meal.plate.parts
            .filter((part) => part.role !== 'main')
            .map((part) => part.item.name)
            .join(', ')}`
        : meal.status
    console.log(`  ${pad(meal.mealName, 8)}${what}`)
  }
  if (toppedUp.includes(day.date))
    console.log(`  Snack   Greek yogurt (${YOGURT_PROTEIN} g protein)`)
  if (!day.complete) continue
  for (const key of SHOWN) {
    const score = row(key)
    const scored = score?.days.find((each) => each.date === day.date)
    if (!score || !scored || scored.amount === null || scored.standing === null) continue
    console.log(
      `    ${mark[scored.standing]} ${pad(score.label, 26)}${score.format(scored.amount)} of ${score.format(scored.target)}`,
    )
  }
  console.log('')
}

const failedDays = full.filter(
  (day) => judge({ kind: 'goal' }, day.nutrients.proteinGrams, day.targets.proteinGrams) === 'miss',
)
console.log(`The week (${full.length} full days): ${weekVerdict(rows)}`)
for (const score of rows.filter((each) => each.group === 'main' && each.weekStanding !== null)) {
  const missed = score.days
    .filter((day) => day.standing === 'miss')
    .map((day) => shortDay(day.date))
  console.log(
    `  ${mark[score.weekStanding!]} ${pad(score.label, 26)}${pad(`${score.amountText} of ${score.targetText}`, 26)}${score.words}${missed.length > 0 ? `; missed ${missed.join(', ')}` : ''}`,
  )
}
const vitamins: ScoreRow[] = rows.filter((each) => each.group === 'vitamins' && each.weekStanding)
console.log(
  `  Vitamins and minerals: ${vitamins.filter((each) => each.weekStanding === 'hit').length} of ${vitamins.length} hit; short: ${vitamins
    .filter((each) => each.weekStanding !== 'hit')
    .map((each) => each.label)
    .join(', ')}`,
)
console.log(
  `\nYogurt top-ups: ${toppedUp.length === 0 ? 'none needed' : toppedUp.map(shortDay).join(', ')}. ` +
    `Days still failing protein after one: ${failedDays.length === 0 ? 'none' : failedDays.map((day) => shortDay(day.date)).join(', ')}.`,
)
