// The top of the week plan: a calendar of the week's meals, and a scorecard of every number
// the plan adds up to against the week's goals, so the student can see the whole week on one
// screen before opening any day.

import type { CSSProperties } from 'react'
import { mainOf, type WeekPlanDay, type WeekPlanMeal } from './weekPlan.ts'
import {
  dayCardId,
  dayHits,
  shortDay,
  type ScoreDay,
  type ScoreRow,
  type Standing,
} from './weekScore.ts'

const count = (amount: number, one: string, many: string) =>
  `${amount} ${amount === 1 ? one : many}`

/** One meal in a calendar cell: the plate's main, what was eaten, or why there is nothing. */
function mealText(meal: WeekPlanMeal): string {
  switch (meal.status) {
    case 'planned':
      return mainOf(meal.plate)
    case 'eaten':
      return meal.meal.dishes[0]?.name ?? 'Eaten'
    case 'over':
      return 'Missed'
    case 'skipped':
      return 'Not at a hall'
    case 'noMenu':
      return 'No menu yet'
    case 'notServed':
      return 'Not served'
    case 'noPlate':
      return 'No plate fits'
  }
}

const STANDING_WORDS: Record<Standing, string> = { hit: 'hit', close: 'close', miss: 'missed' }

function openDay(date: string) {
  const card = document.getElementById(dayCardId(date))
  if (!(card instanceof HTMLDetailsElement)) return
  card.open = true
  card.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

/** Each day a row, each usual meal a column: what to get, and how many goals the day hits. */
export function WeekCalendar({
  days,
  rows,
  today,
}: {
  days: WeekPlanDay[]
  rows: ScoreRow[]
  today: string
}) {
  const mealNames = days[0]?.meals.map((meal) => meal.mealName) ?? []
  return (
    <div className="week-calendar" style={{ '--meals': mealNames.length } as CSSProperties}>
      <div className="week-calendar-row week-calendar-head" aria-hidden="true">
        <span>Day</span>
        {mealNames.map((name) => (
          <span key={name}>{name}</span>
        ))}
        <span>Goals</span>
      </div>
      <ul className="week-calendar-days" aria-label="Your week's meals. Tap a day for its plates.">
        {days.map((day) => {
          const hits = dayHits(rows, day.date)
          return (
            <li key={day.date}>
              <button type="button" className="week-calendar-row" onClick={() => openDay(day.date)}>
                <span className="week-calendar-day">
                  {day.date === today ? 'Today' : shortDay(day.date)}
                </span>
                {day.meals.map((meal) => (
                  <span
                    key={meal.mealName}
                    className={
                      meal.status === 'planned' || meal.status === 'eaten'
                        ? 'week-calendar-meal'
                        : 'week-calendar-meal week-calendar-empty'
                    }
                  >
                    <span className="visually-hidden">{meal.mealName}: </span>
                    {meal.status === 'eaten' && (
                      <span className="week-calendar-eaten" aria-label="eaten">
                        ✓{' '}
                      </span>
                    )}
                    {mealText(meal)}
                  </span>
                ))}
                <span className="week-calendar-goals">
                  {day.complete && hits.of > 0 ? (
                    <>
                      {hits.hit}/{hits.of}
                      <span className="visually-hidden"> goals hit</span>
                    </>
                  ) : (
                    <span aria-label="not every meal planned">–</span>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Dots({ days }: { days: ScoreDay[] }) {
  const known = days.filter((day) => day.standing !== null)
  const hit = known.filter((day) => day.standing === 'hit').length
  return (
    <span
      className="score-dots"
      role="img"
      aria-label={`Hit on ${hit} of ${count(known.length, 'day', 'days')}`}
    >
      {days.map((day) => (
        <span key={day.date} className={`score-dot score-${day.standing ?? 'unknown'}`} />
      ))}
    </span>
  )
}

function ScoreLine({ row }: { row: ScoreRow }) {
  return (
    <li className={`score-row score-${row.weekStanding ?? 'unknown'}`}>
      <details>
        <summary>
          <span className="score-label">
            <strong>{row.label}</strong>
            <span className="score-amount">
              {row.amountText} of {row.targetText}
            </span>
          </span>
          <span className="score-verdict">
            <span className="score-words">{row.words}</span>
            <Dots days={row.days} />
          </span>
        </summary>
        <ul className="score-days">
          {row.days.map((day) => (
            <li key={day.date} className={`score-${day.standing ?? 'unknown'}`}>
              <span>{shortDay(day.date)}</span>
              <span>
                {day.amount === null
                  ? 'not listed'
                  : `${row.format(day.amount)} of ${row.format(day.target)}`}
              </span>
              <span className="score-words">
                {day.standing === null ? '' : STANDING_WORDS[day.standing]}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </li>
  )
}

/** Every number the plan adds up to over its full days, main goals first. */
export function WeekScorecard({ rows }: { rows: ScoreRow[] }) {
  // A number no label that week lists has nothing to show.
  const main = rows.filter((row) => row.group === 'main' && row.weekStanding !== null)
  const vitamins = rows.filter((row) => row.group === 'vitamins' && row.weekStanding !== null)
  return (
    <>
      <ul className="score-list" aria-label="Your week's goals">
        {main.map((row) => (
          <ScoreLine key={row.key} row={row} />
        ))}
      </ul>
      {vitamins.length > 0 && (
        <details className="how-calculated">
          <summary>
            Vitamins and minerals: {vitamins.filter((row) => row.weekStanding === 'hit').length} of{' '}
            {vitamins.length} hit
          </summary>
          <ul className="score-list">
            {vitamins.map((row) => (
              <ScoreLine key={row.key} row={row} />
            ))}
          </ul>
          <p className="hint">
            ≈ estimated from similar foods, because labels leave most vitamins out. ≥ at least this
            much: something counted doesn’t list it.
          </p>
        </details>
      )}
    </>
  )
}
