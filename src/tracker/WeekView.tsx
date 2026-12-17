import { Fragment, useState } from 'react'
import { useLikes } from '../likes/likesContext.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { calculateTargets } from '../profile/targets.ts'
import { formatAmount, leftText, nutrientLine, nutrientRows } from './nutrients.ts'
import { FoodRow } from './DaySplit.tsx'
import { FillMeal } from './FillMissing.tsx'
import { MoreNutrientList } from './FoodLabel.tsx'
import { useFoodLog } from './foodLogContext.ts'
import { useWorkoutLog } from './workoutLogContext.ts'
import {
  addDays,
  caloriesAsWeight,
  DAYS_PER_WEEK,
  dayNutrients,
  weekReport,
  weekNutrients,
  weekVerdict,
  type DayReport,
  type WeekReport,
} from './weekReport.ts'

const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')

/** "Mon, Nov 9" from a YYYY-MM-DD date. */
function dayLabel(date: string, style: 'short' | 'long' = 'short'): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', {
    weekday: style,
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

/** Monday to Sunday: what was logged each day, and the week's deficit against the goal. */
export function WeekView({ profile, today }: { profile: Profile | null; today: string }) {
  const likes = useLikes()
  const foodLog = useFoodLog()
  const workoutLog = useWorkoutLog()
  const [shownDate, setShownDate] = useState(today)
  const report = weekReport(profile, shownDate, today, {
    loggedMeals: likes.data.meals,
    foods: foodLog.entries,
    workouts: workoutLog.entries,
  })
  const monday = report.days[0].date
  const isThisWeek = report.days.some((day) => day.when === 'today')

  return (
    <>
      <section className="today-card" aria-labelledby="week-heading">
        <h2 id="week-heading">{isThisWeek ? 'This week' : `Week of ${dayLabel(monday)}`}</h2>
        <div className="week-nav">
          <button
            type="button"
            className="small-button"
            onClick={() => setShownDate(addDays(monday, -DAYS_PER_WEEK))}
          >
            ← Earlier week
          </button>
          {!isThisWeek && (
            <button
              type="button"
              className="small-button"
              onClick={() => setShownDate(addDays(monday, DAYS_PER_WEEK))}
            >
              Later week →
            </button>
          )}
        </div>
        <p className="hint">Tap a day to see what you logged.</p>
        <ul className="week-days">
          {report.days.map((day) => (
            <DayRow key={day.date} day={day} />
          ))}
        </ul>
      </section>
      {profile && <WeekNutrientsCard report={report} profile={profile} />}
      {profile ? (
        <WeekTotals report={report} units={profile.units} isThisWeek={isThisWeek} />
      ) : (
        <section className="today-card">
          <p className="hint">Set up your profile to see the week against your goal.</p>
        </section>
      )}
    </>
  )
}

function dayNumbers(day: DayReport): string {
  if (day.when === 'future') return ''
  if (!day.logged) return 'Nothing logged'
  const eaten = `${formatNumber(day.eaten)}${day.target === null ? ' cal' : ` of ${formatNumber(day.target)}`}`
  if (day.when === 'today') return `${eaten} so far`
  if (day.target === null) return eaten
  const difference = day.eaten - day.target
  if (Math.abs(difference) < 50) return `${eaten} · on target`
  return `${eaten} · ${formatNumber(Math.abs(difference))} ${difference > 0 ? 'over' : 'under'}`
}

function DayRow({ day }: { day: DayReport }) {
  const label = day.when === 'today' ? `Today, ${dayLabel(day.date)}` : dayLabel(day.date)
  if (!day.logged) {
    return (
      <li className={`week-day week-day-${day.when}`}>
        <span className="week-day-name">{label}</span>
        <span className="week-day-numbers">{dayNumbers(day)}</span>
      </li>
    )
  }
  const { nutrients, complete } = dayNutrients(day)
  const difference = day.target === null ? 0 : day.eaten - day.target
  const tone =
    day.when !== 'past' || Math.abs(difference) < 50 ? '' : difference > 0 ? 'over' : 'under'
  return (
    <li className={`week-day week-day-${day.when}`}>
      <details>
        <summary>
          <span className="week-day-name">{label}</span>
          <span className={`week-day-numbers ${tone}`}>{dayNumbers(day)}</span>
        </summary>
        <ul className="eaten-list">
          {day.meals.map((meal) => (
            <Fragment key={meal.id}>
              <li>
                <span className="eaten-name">
                  <strong>{meal.mealName}</strong>
                  <span className="split-dishes">
                    {meal.dishes.map((dish) => dish.name).join(', ')}
                  </span>
                </span>
                <span className="eaten-calories">
                  {meal.calories === undefined ? '—' : `${formatNumber(meal.calories)} cal`}
                </span>
              </li>
              {meal.nutrients === undefined && (
                <li className="fill-missing-row">
                  <FillMeal meal={meal} />
                </li>
              )}
            </Fragment>
          ))}
          {day.foods.map((food) => (
            <FoodRow key={food.id} food={food} />
          ))}
        </ul>
        <p className="split-total">
          Total: <strong>{formatNumber(day.eaten)}</strong> calories
          {day.target !== null && ` · target ${formatNumber(day.target)}`}
        </p>
        <p className="split-nutrients">{nutrientLine(nutrients)}</p>
        {!complete && (
          <p className="hint">
            Something was logged as calories only, so these may be a little low.
          </p>
        )}
      </details>
    </li>
  )
}

function WeekTotals({
  report,
  units,
  isThisWeek,
}: {
  report: WeekReport
  units: Profile['units']
  isThisWeek: boolean
}) {
  const days = report.countedDays
  if (days === 0) {
    return (
      <section className="today-card" aria-labelledby="week-goal-heading">
        <h2 id="week-goal-heading">Your goal this week</h2>
        <p className="hint">
          {isThisWeek
            ? 'No finished days with food logged yet. Each day counts once it is over, so today joins the total tomorrow.'
            : 'Nothing was logged this week.'}
        </p>
      </section>
    )
  }
  const dayWord = `${days} ${days === 1 ? 'day' : 'days'}`
  const cutting = report.goalDeficit > 0
  const gaining = report.goalDeficit < 0
  const verdict = weekVerdict(report)
  const difference = Math.abs(report.eaten - report.target)
  const goalLine = cutting
    ? `Goal: a ${formatNumber(report.goalDeficit)} calorie deficit over ${dayWord} (about ${caloriesAsWeight(report.goalDeficit, units)} lost)`
    : gaining
      ? `Goal: a ${formatNumber(-report.goalDeficit)} calorie surplus over ${dayWord} (about ${caloriesAsWeight(report.goalDeficit, units)} gained)`
      : `Goal: eat about your maintenance over ${dayWord}`
  const actualLine =
    report.deficit >= 0
      ? `You ate ${formatNumber(report.deficit)} under maintenance: a deficit worth about ${caloriesAsWeight(report.deficit, units)}.`
      : `You ate ${formatNumber(-report.deficit)} over maintenance: a surplus worth about ${caloriesAsWeight(report.deficit, units)}.`
  const verdictLine =
    verdict === 'onTarget'
      ? 'Right on your goal.'
      : verdict === 'under'
        ? `You ate ${formatNumber(difference)} less than your targets${cutting ? ', a bigger deficit than planned' : ''}.`
        : `You ate ${formatNumber(difference)} more than your targets${cutting ? ', a smaller deficit than planned' : ''}.`
  const progress = cutting ? Math.max(0, report.deficit / report.goalDeficit) : null

  return (
    <section className="today-card" aria-labelledby="week-goal-heading">
      <h2 id="week-goal-heading">Your goal {isThisWeek ? 'this week' : 'that week'}</h2>
      <p className={`week-verdict week-verdict-${verdict}`}>{verdictLine}</p>
      <p>{goalLine}.</p>
      <p>{actualLine}</p>
      {progress !== null && (
        <div
          className="today-bar"
          role="progressbar"
          aria-label="Deficit reached"
          aria-valuemin={0}
          aria-valuemax={Math.round(report.goalDeficit)}
          aria-valuenow={Math.round(Math.max(0, report.deficit))}
        >
          <span style={{ width: `${Math.min(100, progress * 100)}%` }} />
        </div>
      )}
      <p className="split-total">
        Ate {formatNumber(report.eaten)} of {formatNumber(report.target)} target calories.
      </p>
      <p className="hint">
        Counts finished days with food logged{isThisWeek ? '; today joins tomorrow' : ''}. A day
        with a meal left unlogged looks like a bigger deficit than it was. These are estimates from
        your profile; the scale over a few weeks is the real check.
      </p>
    </section>
  )
}

/** Each nutrient's daily average this week against the daily target. */
function WeekNutrientsCard({ report, profile }: { report: WeekReport; profile: Profile }) {
  const week = weekNutrients(report)
  if (week.days === 0) return null
  const dayWord = `${week.days} finished ${week.days === 1 ? 'day' : 'days'}`
  return (
    <section className="today-card" aria-labelledby="week-nutrients-heading">
      <h2 id="week-nutrients-heading">Nutrients a day, on average</h2>
      <p className="hint">Over {dayWord} with food logged, against each day's target.</p>
      <ul className="day-after-list">
        {nutrientRows(calculateTargets(profile)).map((row) => {
          const amount = week.perDay[row.key]
          const missed =
            row.kind === 'goal' ? amount < row.target : row.kind === 'limit' && amount > row.target
          return (
            <li
              key={row.key}
              className={row.kind === 'limit' && missed ? 'nutrient-over' : undefined}
            >
              <span>
                <strong>{row.label}</strong> {formatAmount(row.key, amount)} of{' '}
                {formatAmount(row.key, row.target)}
              </span>
              <span className="nutrient-left">
                {row.kind === 'goal' && !missed
                  ? 'goal reached'
                  : row.kind === 'goal'
                    ? `${formatAmount(row.key, row.target - amount)} short`
                    : leftText(row, amount).replace(' left', ' under')}
              </span>
            </li>
          )
        })}
      </ul>
      {week.daysMissingDetails > 0 && (
        <p className="hint">
          {week.daysMissingDetails} of these days had something with numbers missing, so the
          averages are a little low.
        </p>
      )}
      {week.more.more && (
        <details className="full-label">
          <summary>Vitamins, minerals, and the rest</summary>
          <MoreNutrientList info={week.more} />
        </details>
      )}
    </section>
  )
}
